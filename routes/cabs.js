const router = require('express').Router();
const db = require('../config/db');
const { requireAuth, requireRole, audit } = require('../middleware/auth');
const { nextRef, need, wrap } = require('../middleware/helpers');

const DESK = ['manager', 'admin'];
const SEE_ALL = ['manager', 'committee', 'admin'];

router.use(requireAuth);

router.get('/', wrap(async (req, res) => {
  const query = SEE_ALL.includes(req.user.role) ? {} : { requesterId: req.user._id };
  if (req.query.status) query.status = req.query.status;
  const bookings = await db.col('cabs').find(query, { sort: { pickupAt: -1 } });
  res.json({ bookings });
}));

router.post('/', wrap(async (req, res) => {
  const miss = need(req.body, ['pickupAt', 'dropAt']);
  if (miss) return res.status(400).json({ error: miss });
  const pickup = new Date(req.body.pickupAt);
  if (isNaN(pickup)) return res.status(400).json({ error: 'Pickup time is not a valid date' });
  if (pickup.getTime() < Date.now() - 3600000)
    return res.status(400).json({ error: 'Pickup time is in the past' });

  const booking = await db.col('cabs').insert({
    ref: await nextRef('cabs', 'CAB'),
    requesterId: req.user._id, requesterName: req.user.name, flat: req.user.flat,
    pickupAt: req.body.pickupAt,
    pickupPoint: req.body.pickupPoint || 'Main gate',
    dropAt: String(req.body.dropAt).trim(),
    passengers: Math.max(1, Number(req.body.passengers) || 1),
    cabType: req.body.cabType || 'Sedan',
    notes: (req.body.notes || '').trim(),
    status: 'Requested',
  });
  await audit(req, 'Requested a cab', booking.ref, booking.dropAt);
  res.status(201).json({ booking });
}));

/** The society office confirms with the empanelled vendor and fills the driver in. */
router.patch('/:id', requireRole(...DESK), wrap(async (req, res) => {
  const b = await db.col('cabs').findById(req.params.id);
  if (!b) return res.status(404).json({ error: 'Booking not found' });
  const status = req.body.status || b.status;
  if (!['Requested', 'Confirmed', 'Driver assigned', 'Completed', 'Cancelled'].includes(status))
    return res.status(400).json({ error: 'Unknown status' });
  if (status === 'Driver assigned' && !(req.body.driverName || b.driverName))
    return res.status(400).json({ error: 'Driver name is required to assign' });

  const patch = { status };
  for (const f of ['vendor', 'driverName', 'driverPhone', 'vehicleNo', 'fareEstimateInr'])
    if (req.body[f] !== undefined) patch[f] = req.body[f];

  const updated = await db.col('cabs').update(req.params.id, patch);
  await audit(req, 'Cab ' + status.toLowerCase(), b.ref);
  res.json({ booking: updated });
}));

router.post('/:id/cancel', wrap(async (req, res) => {
  const b = await db.col('cabs').findById(req.params.id);
  if (!b) return res.status(404).json({ error: 'Booking not found' });
  if (b.requesterId !== req.user._id && !DESK.includes(req.user.role))
    return res.status(403).json({ error: 'Not authorised' });
  const updated = await db.col('cabs').update(req.params.id, { status: 'Cancelled' });
  await audit(req, 'Cancelled cab', b.ref);
  res.json({ booking: updated });
}));

module.exports = router;
