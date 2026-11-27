/**
 * The community exchange — the portal's distinguishing feature.
 *
 * Four kinds of listing share one collection, because they share a lifecycle:
 * somebody offers something, a neighbour expresses interest, the two agree, the
 * listing closes.
 *   service  — tutoring, repairs, professional help a resident offers
 *   lend     — equipment to borrow
 *   exchange — items to give away or sell on
 *   request  — a resident asking for something rather than offering it
 */
const router = require('express').Router();
const db = require('../config/db');
const { requireAuth, audit } = require('../middleware/auth');
const { need, wrap, nowISO } = require('../middleware/helpers');

const KINDS = ['service', 'lend', 'exchange', 'request'];

router.use(requireAuth);

const decorate = (l, me) => ({
  ...l,
  mine: l.ownerId === me._id,
  interested: (l.interests || []).some((i) => i.userId === me._id),
  interestCount: (l.interests || []).length,
  rating: l.ratingCount ? Math.round((l.ratingSum / l.ratingCount) * 10) / 10 : null,
  // Contact details are shown to the owner, and to anyone the owner accepted.
  contactVisible: l.ownerId === me._id
    || (l.interests || []).some((i) => i.userId === me._id && i.state === 'Accepted'),
});

router.get('/', wrap(async (req, res) => {
  const query = {};
  if (req.query.kind && KINDS.includes(req.query.kind)) query.kind = req.query.kind;
  if (req.query.category) query.category = req.query.category;
  if (req.query.mine === '1') query.ownerId = req.user._id;
  else if (req.query.all !== '1') query.status = { $ne: 'Closed' };

  let rows = await db.col('listings').find(query, { sort: { createdAt: -1 } });

  const q = (req.query.q || '').trim().toLowerCase();
  if (q) rows = rows.filter((l) =>
    [l.title, l.description, l.category, l.ownerName].join(' ').toLowerCase().includes(q));

  res.json({ listings: rows.map((l) => decorate(l, req.user)) });
}));

/** Find a neighbour by skill — "who in this society can fix a geyser?" */
router.get('/skills', wrap(async (req, res) => {
  const q = (req.query.q || '').trim().toLowerCase();
  const people = (await db.col('users').find({ status: 'Active' }))
    .filter((u) => (u.skills || []).length)
    .filter((u) => !q || (u.skills || []).join(' ').toLowerCase().includes(q)
                      || (u.name || '').toLowerCase().includes(q))
    .map((u) => ({ _id: u._id, name: u.name, flat: u.flat, skills: u.skills, bio: u.bio }));
  res.json({ people });
}));

router.get('/:id', wrap(async (req, res) => {
  const l = await db.col('listings').findById(req.params.id);
  if (!l) return res.status(404).json({ error: 'Listing not found' });
  const out = decorate(l, req.user);
  // Only the owner sees who else expressed interest.
  if (!out.mine) out.interests = (l.interests || []).filter((i) => i.userId === req.user._id);
  res.json({ listing: out });
}));

router.post('/', wrap(async (req, res) => {
  const miss = need(req.body, ['kind', 'title']);
  if (miss) return res.status(400).json({ error: miss });
  if (!KINDS.includes(req.body.kind)) return res.status(400).json({ error: 'Unknown listing kind' });

  const body = {
    kind: req.body.kind,
    title: String(req.body.title).trim(),
    description: (req.body.description || '').trim(),
    category: (req.body.category || 'General').trim(),
    ownerId: req.user._id, ownerName: req.user.name, ownerFlat: req.user.flat,
    availability: (req.body.availability || '').trim(),
    photoName: req.body.photoName || '',
    status: 'Available', interests: [], ratingSum: 0, ratingCount: 0,
  };
  if (req.body.kind === 'service') {
    body.rateInr = Math.max(0, Number(req.body.rateInr) || 0);
    body.rateUnit = req.body.rateUnit || 'hour';
  }
  if (req.body.kind === 'lend') {
    body.depositInr = Math.max(0, Number(req.body.depositInr) || 0);
    body.lendTermDays = Math.max(1, Number(req.body.lendTermDays) || 3);
  }
  if (req.body.kind === 'exchange') {
    body.priceInr = Math.max(0, Number(req.body.priceInr) || 0);
    body.condition = req.body.condition || 'Good';
  }

  const created = await db.col('listings').insert(body);
  await audit(req, 'Posted a ' + created.kind + ' listing', created.title);
  res.status(201).json({ listing: decorate(created, req.user) });
}));

/** Express interest. The owner then accepts one. */
router.post('/:id/interest', wrap(async (req, res) => {
  const l = await db.col('listings').findById(req.params.id);
  if (!l) return res.status(404).json({ error: 'Listing not found' });
  if (l.ownerId === req.user._id) return res.status(400).json({ error: 'This is your own listing' });
  if (l.status === 'Closed') return res.status(400).json({ error: 'This listing is closed' });
  if ((l.interests || []).some((i) => i.userId === req.user._id))
    return res.status(409).json({ error: 'You have already responded' });

  const interests = [...(l.interests || []), {
    userId: req.user._id, name: req.user.name, flat: req.user.flat,
    message: (req.body.message || '').trim(), at: nowISO(), state: 'Open',
  }];
  const updated = await db.col('listings').update(req.params.id, { interests });
  res.json({ listing: decorate(updated, req.user) });
}));

/** Owner accepts or declines one of the responses. */
router.post('/:id/respond', wrap(async (req, res) => {
  const l = await db.col('listings').findById(req.params.id);
  if (!l) return res.status(404).json({ error: 'Listing not found' });
  if (l.ownerId !== req.user._id) return res.status(403).json({ error: 'Only the owner may respond' });
  const { userId, state } = req.body;
  if (!['Accepted', 'Declined'].includes(state))
    return res.status(400).json({ error: 'State must be Accepted or Declined' });

  const interests = (l.interests || []).map((i) => i.userId === userId ? { ...i, state } : i);
  const patch = { interests };
  if (state === 'Accepted') patch.status = l.kind === 'lend' ? 'On loan' : 'Reserved';
  const updated = await db.col('listings').update(req.params.id, patch);
  await audit(req, 'Accepted a neighbour on a listing', l.title);
  res.json({ listing: decorate(updated, req.user) });
}));

router.patch('/:id', wrap(async (req, res) => {
  const l = await db.col('listings').findById(req.params.id);
  if (!l) return res.status(404).json({ error: 'Listing not found' });
  if (l.ownerId !== req.user._id && req.user.role !== 'admin')
    return res.status(403).json({ error: 'Not authorised' });
  const patch = {};
  for (const f of ['title', 'description', 'category', 'availability', 'status',
                   'rateInr', 'depositInr', 'priceInr', 'condition'])
    if (req.body[f] !== undefined) patch[f] = req.body[f];
  const updated = await db.col('listings').update(req.params.id, patch);
  res.json({ listing: decorate(updated, req.user) });
}));

/** Rate a neighbour you actually dealt with. */
router.post('/:id/rate', wrap(async (req, res) => {
  const l = await db.col('listings').findById(req.params.id);
  if (!l) return res.status(404).json({ error: 'Listing not found' });
  const mine = (l.interests || []).find((i) => i.userId === req.user._id);
  if (!mine || mine.state !== 'Accepted')
    return res.status(403).json({ error: 'Only someone the owner accepted may rate this' });
  const rating = Number(req.body.rating);
  if (!(rating >= 1 && rating <= 5)) return res.status(400).json({ error: 'Rating must be 1 to 5' });
  if (mine.rated) return res.status(409).json({ error: 'You have already rated this' });

  const interests = (l.interests || []).map((i) => i.userId === req.user._id ? { ...i, rated: true } : i);
  const updated = await db.col('listings').update(req.params.id, {
    interests,
    ratingSum: (l.ratingSum || 0) + rating,
    ratingCount: (l.ratingCount || 0) + 1,
  });
  res.json({ listing: decorate(updated, req.user) });
}));

router.delete('/:id', wrap(async (req, res) => {
  const l = await db.col('listings').findById(req.params.id);
  if (!l) return res.status(404).json({ error: 'Listing not found' });
  if (l.ownerId !== req.user._id && req.user.role !== 'admin')
    return res.status(403).json({ error: 'Not authorised' });
  await db.col('listings').remove(req.params.id);
  await audit(req, 'Removed a listing', l.title);
  res.json({ ok: true });
}));

module.exports = router;
