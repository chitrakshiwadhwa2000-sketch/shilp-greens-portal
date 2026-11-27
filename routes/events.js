const router = require('express').Router();
const db = require('../config/db');
const { requireAuth, requireRole, audit } = require('../middleware/auth');
const { need, wrap, nowISO, today } = require('../middleware/helpers');

const APPROVER = ['committee', 'admin'];

router.use(requireAuth);

const seatsLeft = (e) =>
  Math.max(0, (e.capacity || 0) - (e.attendees || []).reduce((n, a) => n + 1 + (a.guests || 0), 0));

router.get('/', wrap(async (req, res) => {
  const query = {};
  if (req.query.mine === '1') query.hostId = req.user._id;
  else if (req.query.all !== '1') query.onDate = { $gte: today() };
  if (req.query.status) query.status = req.query.status;

  let rows = await db.col('events').find(query, { sort: { onDate: 1 } });
  // A proposal only its host and the committee can see until it is approved.
  if (!APPROVER.includes(req.user.role)) {
    rows = rows.filter((e) => e.status === 'Approved' || e.hostId === req.user._id);
  }
  res.json({ events: rows.map((e) => ({ ...e,
    seatsLeft: seatsLeft(e),
    isHost: e.hostId === req.user._id,
    joined: (e.attendees || []).some((a) => a.userId === req.user._id) })) });
}));

/** Any resident may propose. The committee approves before it is visible. */
router.post('/', wrap(async (req, res) => {
  const miss = need(req.body, ['title', 'onDate', 'startAt']);
  if (miss) return res.status(400).json({ error: miss });
  if (req.body.onDate < today()) return res.status(400).json({ error: 'That date has passed' });

  const clash = (await db.col('events').find({ onDate: req.body.onDate, status: 'Approved' }))
    .find((e) => e.venue === (req.body.venue || 'Clubhouse'));
  const ev = await db.col('events').insert({
    title: String(req.body.title).trim(),
    description: (req.body.description || '').trim(),
    category: req.body.category || 'Social',
    venue: req.body.venue || 'Clubhouse',
    onDate: req.body.onDate,
    startAt: req.body.startAt,
    endAt: req.body.endAt || '',
    hostId: req.user._id, hostName: req.user.name, hostFlat: req.user.flat,
    capacity: Math.max(1, Number(req.body.capacity) || 50),
    contributionInr: Math.max(0, Number(req.body.contributionInr) || 0),
    status: 'Proposed',
    attendees: [],
  });
  await audit(req, 'Proposed an event', ev.title, ev.onDate);
  res.status(201).json({ event: { ...ev, seatsLeft: seatsLeft(ev), isHost: true },
    warning: clash ? `Note: ${clash.title} is already approved for ${clash.venue} that day.` : null });
}));

router.post('/:id/decision', requireRole(...APPROVER), wrap(async (req, res) => {
  const ev = await db.col('events').findById(req.params.id);
  if (!ev) return res.status(404).json({ error: 'Event not found' });
  const decision = req.body.decision;
  if (!['Approved', 'Rejected'].includes(decision))
    return res.status(400).json({ error: 'Decision must be Approved or Rejected' });
  const note = (req.body.note || '').trim();
  if (decision === 'Rejected' && !note)
    return res.status(400).json({ error: 'A reason is required to reject' });

  const updated = await db.col('events').update(req.params.id,
    { status: decision, decidedBy: req.user.name, decisionNote: note });
  await audit(req, decision === 'Approved' ? 'Approved event' : 'Rejected event', ev.title, note);
  res.json({ event: updated });
}));

router.post('/:id/rsvp', wrap(async (req, res) => {
  const ev = await db.col('events').findById(req.params.id);
  if (!ev) return res.status(404).json({ error: 'Event not found' });
  if (ev.status !== 'Approved') return res.status(400).json({ error: 'This event is not approved yet' });
  if ((ev.attendees || []).some((a) => a.userId === req.user._id))
    return res.status(409).json({ error: 'You have already signed up' });

  const guests = Math.max(0, Number(req.body.guests) || 0);
  if (seatsLeft(ev) < 1 + guests) return res.status(409).json({ error: 'Not enough places left' });

  const attendees = [...(ev.attendees || []),
    { userId: req.user._id, name: req.user.name, flat: req.user.flat, guests, joinedAt: nowISO() }];
  const updated = await db.col('events').update(req.params.id, { attendees });
  res.json({ event: { ...updated, seatsLeft: seatsLeft(updated) } });
}));

router.post('/:id/cancel-rsvp', wrap(async (req, res) => {
  const ev = await db.col('events').findById(req.params.id);
  if (!ev) return res.status(404).json({ error: 'Event not found' });
  const attendees = (ev.attendees || []).filter((a) => a.userId !== req.user._id);
  const updated = await db.col('events').update(req.params.id, { attendees });
  res.json({ event: { ...updated, seatsLeft: seatsLeft(updated) } });
}));

module.exports = router;
