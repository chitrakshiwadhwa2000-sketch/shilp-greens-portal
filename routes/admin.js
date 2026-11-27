const router = require('express').Router();
const db = require('../config/db');
const { requireAuth, requireRole, audit } = require('../middleware/auth');
const { wrap, nowISO, today } = require('../middleware/helpers');

router.use(requireAuth);

/* ------------------------------------------------- registrations (admin) */
router.get('/registrations', requireRole('admin'), wrap(async (req, res) => {
  const pending = await db.col('users').find({ status: 'Pending' }, { sort: { createdAt: 1 } });
  res.json({ pending: pending.map(({ passwordHash, ...u }) => u) });
}));

router.post('/registrations/:id', requireRole('admin'), wrap(async (req, res) => {
  const u = await db.col('users').findById(req.params.id);
  if (!u) return res.status(404).json({ error: 'Registration not found' });
  const decision = req.body.decision;
  if (!['Active', 'Rejected'].includes(decision))
    return res.status(400).json({ error: 'Decision must be Active or Rejected' });
  const reason = (req.body.reason || '').trim();
  if (decision === 'Rejected' && !reason)
    return res.status(400).json({ error: 'A reason is required to reject' });   // HSP-3

  await db.col('users').update(req.params.id,
    { status: decision, decidedBy: req.user.name, decidedAt: nowISO(), reason });
  await audit(req, decision === 'Active' ? 'Approved registration' : 'Rejected registration',
    `${u.name} · ${u.flat}`, reason);
  res.json({ ok: true });
}));

/* -------------------------------------------------------------- people */
router.get('/users', requireRole('manager', 'committee', 'admin'), wrap(async (req, res) => {
  const users = await db.col('users').find({}, { sort: { flat: 1 } });
  res.json({ users: users.map(({ passwordHash, ...u }) => u) });
}));

router.patch('/users/:id', requireRole('admin'), wrap(async (req, res) => {
  const u = await db.col('users').findById(req.params.id);
  if (!u) return res.status(404).json({ error: 'User not found' });
  if (u._id === req.user._id && req.body.role && req.body.role !== 'admin')
    return res.status(400).json({ error: 'You cannot remove your own administrator role' });
  const patch = {};
  if (['resident', 'manager', 'committee', 'admin'].includes(req.body.role)) patch.role = req.body.role;
  if (['Active', 'Suspended'].includes(req.body.status)) patch.status = req.body.status;
  const updated = await db.col('users').update(req.params.id, patch);
  await audit(req, 'Changed account', `${u.name} · ${u.flat}`, JSON.stringify(patch));
  const { passwordHash, ...safe } = updated;
  res.json({ user: safe });
}));

/* ----------------------------------------------------------- directory */
/** Every active resident can look the directory up; it carries no contact
 *  details unless the resident chose to publish skills. */
router.get('/directory', wrap(async (req, res) => {
  const users = await db.col('users').find({ status: 'Active' }, { sort: { flat: 1 } });
  res.json({ residents: users.map((u) => ({
    _id: u._id, name: u.name, flat: u.flat, tower: u.tower,
    role: u.role, residentType: u.residentType, skills: u.skills || [],
  })) });
}));

/* ----------------------------------------------------------- dashboard */
router.get('/dashboard', requireRole('manager', 'committee', 'admin'), wrap(async (req, res) => {
  const TARGET = { Plumbing: 3, Electrical: 3, Lift: 2, 'Common area': 7, Security: 1, Housekeeping: 5, Other: 5 };
  const age = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));

  const [requests, users, visitors, rides, events, listings, cabs] = await Promise.all([
    db.col('requests').find({}), db.col('users').find({}), db.col('visitors').find({}),
    db.col('carpools').find({}), db.col('events').find({}), db.col('listings').find({}),
    db.col('cabs').find({}),
  ]);

  const open = requests.filter((r) => r.status !== 'Closed');
  const closed = requests.filter((r) => r.status === 'Closed');
  const rated = closed.filter((r) => r.rating);
  const ageing = open.filter((r) => age(r.raisedAt || r.createdAt) > (TARGET[r.category] ?? 5));

  const byCategory = {};
  for (const r of open) byCategory[r.category] = (byCategory[r.category] || 0) + 1;

  const byTower = {};
  for (const r of requests) { const t = r.tower || '—'; byTower[t] = (byTower[t] || 0) + 1; }

  const avgClose = closed.length
    ? Math.round(closed.reduce((s, r) =>
        s + Math.max(0, (new Date(r.closedAt || r.raisedAt) - new Date(r.raisedAt)) / 86400000), 0)
        / closed.length * 10) / 10
    : null;

  res.json({ dashboard: {
    requests: {
      open: open.length, closed: closed.length, ageing: ageing.length,
      avgDaysToClose: avgClose,
      avgRating: rated.length
        ? Math.round(rated.reduce((s, r) => s + Number(r.rating), 0) / rated.length * 10) / 10 : null,
      byCategory, byTower,
      oldestOpen: open.slice().sort((a, b) =>
        (a.raisedAt || '').localeCompare(b.raisedAt || '')).slice(0, 5),
    },
    people: {
      active: users.filter((u) => u.status === 'Active').length,
      pending: users.filter((u) => u.status === 'Pending').length,
      withSkills: users.filter((u) => (u.skills || []).length).length,
    },
    today: {
      expectedVisitors: visitors.filter((v) => v.validOn === today() && v.status === 'Expected').length,
      insideNow: visitors.filter((v) => v.status === 'Entered').length,
      ridesOffered: rides.filter((r) => r.departOn >= today() && r.status === 'Open').length,
      cabsPending: cabs.filter((c) => ['Requested', 'Confirmed'].includes(c.status)).length,
    },
    community: {
      listings: listings.filter((l) => l.status !== 'Closed').length,
      services: listings.filter((l) => l.kind === 'service' && l.status !== 'Closed').length,
      lend: listings.filter((l) => l.kind === 'lend' && l.status !== 'Closed').length,
      exchange: listings.filter((l) => l.kind === 'exchange' && l.status !== 'Closed').length,
      matchesMade: listings.reduce((n, l) =>
        n + (l.interests || []).filter((i) => i.state === 'Accepted').length, 0),
    },
    events: {
      upcoming: events.filter((e) => e.onDate >= today() && e.status === 'Approved').length,
      awaitingApproval: events.filter((e) => e.status === 'Proposed').length,
    },
  }});
}));

/* --------------------------------------------------------- audit trail */
router.get('/audit', requireRole('committee', 'admin'), wrap(async (req, res) => {
  const rows = await db.col('audits').find({}, { sort: { at: -1 }, limit: 200 });
  res.json({ audit: rows });
}));

module.exports = router;
