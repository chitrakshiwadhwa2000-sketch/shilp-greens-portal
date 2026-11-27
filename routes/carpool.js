const router = require('express').Router();
const db = require('../config/db');
const { requireAuth, audit } = require('../middleware/auth');
const { need, wrap, nowISO, today } = require('../middleware/helpers');

router.use(requireAuth);

const seatsLeft = (r) => Math.max(0, (r.seatsTotal || 0) - (r.riders || []).length);
const decorate = (r) => ({ ...r, seatsLeft: seatsLeft(r), isDriver: false });

router.get('/', wrap(async (req, res) => {
  const query = {};
  if (req.query.date) query.departOn = req.query.date;
  else query.departOn = { $gte: today() };          // upcoming only, by default
  if (req.query.mine === '1') query.driverId = req.user._id;

  const rides = (await db.col('carpools').find(query, { sort: { departOn: 1, departAt: 1 } }))
    .map((r) => ({ ...decorate(r),
      isDriver: r.driverId === req.user._id,
      joined: (r.riders || []).some((x) => x.userId === req.user._id) }));
  res.json({ rides });
}));

router.post('/', wrap(async (req, res) => {
  const miss = need(req.body, ['origin', 'destination', 'departOn', 'departAt']);
  if (miss) return res.status(400).json({ error: miss });
  if (req.body.departOn < today())
    return res.status(400).json({ error: 'That date has passed' });

  const ride = await db.col('carpools').insert({
    driverId: req.user._id, driverName: req.user.name, driverFlat: req.user.flat,
    origin: String(req.body.origin).trim(),
    destination: String(req.body.destination).trim(),
    departOn: req.body.departOn,
    departAt: req.body.departAt,
    seatsTotal: Math.min(7, Math.max(1, Number(req.body.seatsTotal) || 3)),
    vehicle: (req.body.vehicle || '').trim(),
    notes: (req.body.notes || '').trim(),
    costShare: Math.max(0, Number(req.body.costShare) || 0),
    riders: [], status: 'Open',
  });
  await audit(req, 'Offered a ride', `${ride.origin} to ${ride.destination}`, ride.departOn);
  res.status(201).json({ ride: decorate(ride) });
}));

router.post('/:id/join', wrap(async (req, res) => {
  const ride = await db.col('carpools').findById(req.params.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });
  if (ride.status !== 'Open') return res.status(400).json({ error: 'This ride is ' + ride.status.toLowerCase() });
  if (ride.driverId === req.user._id) return res.status(400).json({ error: 'You are the driver' });
  if ((ride.riders || []).some((r) => r.userId === req.user._id))
    return res.status(409).json({ error: 'You have already joined' });
  if (seatsLeft(ride) < 1) return res.status(409).json({ error: 'No seats left' });

  const riders = [...(ride.riders || []),
    { userId: req.user._id, name: req.user.name, flat: req.user.flat, joinedAt: nowISO() }];
  const patch = { riders };
  if (riders.length >= ride.seatsTotal) patch.status = 'Full';
  const updated = await db.col('carpools').update(req.params.id, patch);
  await audit(req, 'Joined a ride', `${ride.origin} to ${ride.destination}`);
  res.json({ ride: decorate(updated) });
}));

router.post('/:id/leave', wrap(async (req, res) => {
  const ride = await db.col('carpools').findById(req.params.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });
  const riders = (ride.riders || []).filter((r) => r.userId !== req.user._id);
  const updated = await db.col('carpools').update(req.params.id,
    { riders, status: ride.status === 'Full' ? 'Open' : ride.status });
  res.json({ ride: decorate(updated) });
}));

router.patch('/:id', wrap(async (req, res) => {
  const ride = await db.col('carpools').findById(req.params.id);
  if (!ride) return res.status(404).json({ error: 'Ride not found' });
  if (ride.driverId !== req.user._id && req.user.role !== 'admin')
    return res.status(403).json({ error: 'Only the driver may change this ride' });
  const status = req.body.status;
  if (!['Open', 'Full', 'Cancelled', 'Completed'].includes(status))
    return res.status(400).json({ error: 'Unknown status' });
  const updated = await db.col('carpools').update(req.params.id, { status });
  await audit(req, 'Ride ' + status.toLowerCase(), `${ride.origin} to ${ride.destination}`);
  res.json({ ride: decorate(updated) });
}));

module.exports = router;
