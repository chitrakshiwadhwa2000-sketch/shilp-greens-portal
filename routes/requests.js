const router = require('express').Router();
const db = require('../config/db');
const { requireAuth, requireRole, audit } = require('../middleware/auth');
const { nextRef, need, wrap, nowISO } = require('../middleware/helpers');

const CAN_MANAGE = ['manager', 'admin'];
const CAN_SEE_ALL = ['manager', 'committee', 'admin'];
/** Days each category is expected to close within; past this a request ages. */
const TARGET_DAYS = { Plumbing: 3, Electrical: 3, Lift: 2, 'Common area': 7, Security: 1, Housekeeping: 5, Other: 5 };
const REOPEN_WINDOW_DAYS = 7;

const ageDays = (iso) => Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000));
const decorate = (r) => ({
  ...r,
  targetDays: TARGET_DAYS[r.category] ?? 5,
  ageDays: ageDays(r.raisedAt || r.createdAt),
  ageing: r.status !== 'Closed' && ageDays(r.raisedAt || r.createdAt) > (TARGET_DAYS[r.category] ?? 5),
});

router.use(requireAuth);

/** A resident sees only their own flat. Everyone else sees the queue. */
router.get('/', wrap(async (req, res) => {
  const query = {};
  if (!CAN_SEE_ALL.includes(req.user.role)) query.flat = req.user.flat;
  else if (req.query.mine === '1') query.raisedById = req.user._id;
  if (req.query.status) query.status = req.query.status;
  if (req.query.category) query.category = req.query.category;

  let rows = (await db.col('requests').find(query, { sort: { raisedAt: -1 } })).map(decorate);
  if (req.query.ageing === '1') rows = rows.filter((r) => r.ageing);
  res.json({ requests: rows });
}));

router.get('/:id', wrap(async (req, res) => {
  const r = await db.col('requests').findById(req.params.id);
  if (!r) return res.status(404).json({ error: 'Request not found' });
  if (!CAN_SEE_ALL.includes(req.user.role) && r.flat !== req.user.flat)
    return res.status(403).json({ error: 'Not authorised' });   // HSP-6
  res.json({ request: decorate(r) });
}));

router.post('/', wrap(async (req, res) => {
  const miss = need(req.body, ['category', 'description']);
  if (miss) return res.status(400).json({ error: miss });

  const at = nowISO();
  const created = await db.col('requests').insert({
    ref: await nextRef('requests', 'REQ'),
    category: req.body.category,
    description: String(req.body.description).trim(),
    priority: req.body.priority || 'Normal',
    flat: req.user.flat,
    tower: req.user.tower,
    status: 'Open',
    assignee: '',
    raisedById: req.user._id,
    raisedByName: req.user.name,
    raisedAt: at,
    photoName: req.body.photoName || '',
    history: [{ status: 'Open', by: req.user.name, at, note: 'Raised by resident' }],
  });
  await audit(req, 'Raised request', created.ref, created.category);
  res.status(201).json({ request: decorate(created) });
}));

/** Assign, move status, or close. Manager and admin only. */
router.patch('/:id', requireRole(...CAN_MANAGE), wrap(async (req, res) => {
  const r = await db.col('requests').findById(req.params.id);
  if (!r) return res.status(404).json({ error: 'Request not found' });

  const status = req.body.status || r.status;
  const assignee = req.body.assignee !== undefined ? req.body.assignee : r.assignee;
  const note = (req.body.note || '').trim();

  if (status === 'Closed' && !note)
    return res.status(400).json({ error: 'A closure note is required' });   // HSP-10
  if (status === 'Assigned' && !assignee)
    return res.status(400).json({ error: 'Choose who the request is assigned to' });

  const patch = { status, assignee,
    history: [...(r.history || []), { status, by: req.user.name, at: nowISO(), note }] };
  if (status === 'Closed') { patch.closureNote = note; patch.closedAt = nowISO(); }

  const updated = await db.col('requests').update(req.params.id, patch);
  const action = status === 'Closed' ? 'Closed request'
    : assignee && assignee !== r.assignee ? 'Assigned request' : 'Changed request status';
  await audit(req, action, r.ref, note);
  res.json({ request: decorate(updated) });
}));

/** The resident who raised it rates a closed request. */
router.post('/:id/rating', wrap(async (req, res) => {
  const r = await db.col('requests').findById(req.params.id);
  if (!r) return res.status(404).json({ error: 'Request not found' });
  if (r.raisedById !== req.user._id) return res.status(403).json({ error: 'Only the resident who raised it may rate it' });
  if (r.status !== 'Closed') return res.status(400).json({ error: 'Only a closed request can be rated' });
  if (r.rating) return res.status(409).json({ error: 'Already rated' });

  const rating = Number(req.body.rating);
  if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'Rating must be 1 to 5' });

  const updated = await db.col('requests').update(req.params.id, {
    rating, ratingComment: (req.body.comment || '').trim(),
    history: [...(r.history || []), { status: r.status, by: req.user.name, at: nowISO(),
      note: `Rated ${rating} of 5` }],
  });
  await audit(req, 'Rated request', r.ref, String(rating));
  res.json({ request: decorate(updated) });
}));

/** Reopen within the window, against the same reference. */
router.post('/:id/reopen', wrap(async (req, res) => {
  const r = await db.col('requests').findById(req.params.id);
  if (!r) return res.status(404).json({ error: 'Request not found' });
  if (r.raisedById !== req.user._id) return res.status(403).json({ error: 'Only the resident who raised it may reopen it' });
  if (r.status !== 'Closed') return res.status(400).json({ error: 'Only a closed request can be reopened' });
  if (ageDays(r.closedAt || r.raisedAt) > REOPEN_WINDOW_DAYS)
    return res.status(400).json({ error: `Requests can be reopened within ${REOPEN_WINDOW_DAYS} days of closure` });

  const reason = (req.body.reason || '').trim();
  if (!reason) return res.status(400).json({ error: 'Give a reason for reopening' });

  const updated = await db.col('requests').update(req.params.id, {
    status: 'Open', reopenReason: reason, closureNote: '', closedAt: '',
    history: [...(r.history || []), { status: 'Open', by: req.user.name, at: nowISO(),
      note: 'Reopened: ' + reason }],
  });
  await audit(req, 'Reopened request', r.ref, reason);
  res.json({ request: decorate(updated) });
}));

module.exports = router;
