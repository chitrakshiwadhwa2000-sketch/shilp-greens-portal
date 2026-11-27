const router = require('express').Router();
const db = require('../config/db');
const { requireAuth, requireRole, audit } = require('../middleware/auth');
const { gateCode, need, wrap, nowISO, today } = require('../middleware/helpers');

const GATE = ['manager', 'admin'];           // the guard desk signs in as the manager role
const SEE_ALL = ['manager', 'committee', 'admin'];

router.use(requireAuth);

/** A resident sees their own passes; the gate sees everything expected today. */
router.get('/', wrap(async (req, res) => {
  const query = {};
  if (!SEE_ALL.includes(req.user.role)) query.hostId = req.user._id;
  if (req.query.status) query.status = req.query.status;
  if (req.query.date) query.validOn = req.query.date;
  const passes = await db.col('visitors').find(query, { sort: { validOn: -1 } });
  res.json({ passes });
}));

/** Pre-approve a visitor — the resident issues the pass themselves. */
router.post('/', wrap(async (req, res) => {
  const miss = need(req.body, ['visitorName', 'validOn']);
  if (miss) return res.status(400).json({ error: miss });
  if (req.body.validOn < today())
    return res.status(400).json({ error: 'A pass cannot be issued for a date in the past' });

  let code = gateCode();
  while (await db.col('visitors').findOne({ code })) code = gateCode();

  const pass = await db.col('visitors').insert({
    code,
    visitorName: String(req.body.visitorName).trim(),
    phone: (req.body.phone || '').trim(),
    purpose: req.body.purpose || 'Guest',
    vehicleNo: (req.body.vehicleNo || '').trim().toUpperCase(),
    guests: Math.max(1, Number(req.body.guests) || 1),
    flat: req.user.flat,
    hostId: req.user._id,
    hostName: req.user.name,
    validOn: req.body.validOn,
    validUntil: req.body.validUntil || req.body.validOn,
    status: 'Expected',
  });
  await audit(req, 'Issued visitor pass', pass.code, `${pass.visitorName} for ${pass.flat}`);
  res.status(201).json({ pass });
}));

/** The gate looks a code up. Deliberately minimal: name, flat, validity. */
router.get('/code/:code', requireRole(...GATE), wrap(async (req, res) => {
  const pass = await db.col('visitors').findOne({ code: String(req.params.code).toUpperCase() });
  if (!pass) return res.status(404).json({ error: 'No pass with that code' });
  const expired = pass.validUntil < today();
  res.json({ pass: { ...pass, expired } });
}));

/** Gate records entry, exit or a refusal. */
router.patch('/:id', requireRole(...GATE), wrap(async (req, res) => {
  const pass = await db.col('visitors').findById(req.params.id);
  if (!pass) return res.status(404).json({ error: 'Pass not found' });
  const status = req.body.status;
  if (!['Entered', 'Exited', 'Denied', 'Expired'].includes(status))
    return res.status(400).json({ error: 'Status must be Entered, Exited, Denied or Expired' });
  if (status === 'Denied' && !(req.body.gateNote || '').trim())
    return res.status(400).json({ error: 'A reason is required to deny entry' });

  const patch = { status, gateNote: (req.body.gateNote || '').trim() };
  if (status === 'Entered') patch.enteredAt = nowISO();
  if (status === 'Exited') patch.exitedAt = nowISO();

  const updated = await db.col('visitors').update(req.params.id, patch);
  await audit(req, 'Gate: ' + status.toLowerCase(), pass.code, pass.visitorName);
  res.json({ pass: updated });
}));

router.delete('/:id', wrap(async (req, res) => {
  const pass = await db.col('visitors').findById(req.params.id);
  if (!pass) return res.status(404).json({ error: 'Pass not found' });
  if (pass.hostId !== req.user._id && !GATE.includes(req.user.role))
    return res.status(403).json({ error: 'Not authorised' });
  if (pass.status !== 'Expected')
    return res.status(400).json({ error: 'The visitor has already arrived' });
  await db.col('visitors').remove(req.params.id);
  await audit(req, 'Cancelled visitor pass', pass.code);
  res.json({ ok: true });
}));

module.exports = router;
