const router = require('express').Router();
const bcrypt = require('bcryptjs');
const db = require('../config/db');
const { requireAuth, publicUser, audit } = require('../middleware/auth');
const { need, wrap, nowISO } = require('../middleware/helpers');

/** Register. The account exists but cannot be used until an admin approves it. */
router.post('/register', wrap(async (req, res) => {
  const miss = need(req.body, ['name', 'email', 'password', 'tower', 'flatNumber', 'phone']);
  if (miss) return res.status(400).json({ error: miss });
  if (!req.body.consent) return res.status(400).json({ error: 'Consent is required to hold your details' });
  if (String(req.body.password).length < 8)
    return res.status(400).json({ error: 'Password must be at least 8 characters' });

  const email = String(req.body.email).toLowerCase().trim();
  if (await db.col('users').findOne({ email }))
    return res.status(409).json({ error: 'An account already exists for that email' });

  const flat = `${req.body.tower}-${String(req.body.flatNumber).trim()}`;
  const clash = await db.col('users').findOne({ flat, residentType: req.body.residentType, status: 'Active' });
  if (clash) return res.status(409).json({ error: `An active ${req.body.residentType} account already exists for ${flat}` });

  const user = await db.col('users').insert({
    name: String(req.body.name).trim(),
    email,
    passwordHash: await bcrypt.hash(String(req.body.password), 10),
    phone: String(req.body.phone).trim(),
    tower: req.body.tower,
    flat,
    residentType: req.body.residentType || 'Owner',
    role: 'resident',
    status: 'Pending',
    skills: Array.isArray(req.body.skills) ? req.body.skills : [],
    bio: req.body.bio || '',
    proofName: req.body.proofName || '',
    consent: true,
    consentVersion: 'DPDP-2023-v1',
  });

  await db.col('audits').insert({
    actor: user.name, actorRole: 'resident', action: 'Submitted registration',
    target: `${user.name} · ${user.flat}`, at: nowISO(),
  });

  res.status(201).json({ ok: true, status: 'Pending',
    message: 'Registration submitted. An administrator will verify your proof of residence.' });
}));

router.post('/login', wrap(async (req, res) => {
  const miss = need(req.body, ['email', 'password']);
  if (miss) return res.status(400).json({ error: miss });

  const user = await db.col('users').findOne({ email: String(req.body.email).toLowerCase().trim() });
  const ok = user && await bcrypt.compare(String(req.body.password), user.passwordHash);
  // One message for both cases, so the form cannot be used to discover emails.
  if (!ok) return res.status(401).json({ error: 'Email or password is incorrect' });

  if (user.status === 'Pending')
    return res.status(403).json({ error: 'Your registration is still awaiting approval' });
  if (user.status === 'Rejected')
    return res.status(403).json({ error: 'Your registration was not approved. ' + (user.reason || '') });
  if (user.status === 'Suspended')
    return res.status(403).json({ error: 'This account is suspended. Contact the society office.' });

  // A new session id on every sign-in, so a cookie captured before login
  // cannot carry over into the new session.
  await new Promise((resolve, reject) =>
    req.session.regenerate((e) => (e ? reject(e) : resolve())));
  req.session.user = publicUser(user);
  await new Promise((resolve, reject) =>
    req.session.save((e) => (e ? reject(e) : resolve())));
  res.json({ ok: true, user: req.session.user });
}));

router.post('/logout', (req, res) => {
  req.session.destroy(() => res.json({ ok: true }));
});

router.get('/me', (req, res) => {
  res.json({ user: req.session && req.session.user ? req.session.user : null });
});

/** Update your own profile. Role, status and flat are not yours to change. */
router.put('/me', requireAuth, wrap(async (req, res) => {
  const patch = {};
  for (const f of ['name', 'phone', 'bio']) if (req.body[f] !== undefined) patch[f] = req.body[f];
  if (Array.isArray(req.body.skills)) patch.skills = req.body.skills.filter(Boolean).slice(0, 12);
  const updated = await db.col('users').update(req.user._id, patch);
  req.session.user = publicUser(updated);
  await audit(req, 'Updated profile', req.user.flat || req.user.name);
  res.json({ ok: true, user: req.session.user });
}));

router.put('/me/password', requireAuth, wrap(async (req, res) => {
  const miss = need(req.body, ['current', 'next']);
  if (miss) return res.status(400).json({ error: miss });
  if (String(req.body.next).length < 8)
    return res.status(400).json({ error: 'New password must be at least 8 characters' });
  const full = await db.col('users').findById(req.user._id);
  if (!await bcrypt.compare(String(req.body.current), full.passwordHash))
    return res.status(403).json({ error: 'Current password is incorrect' });
  await db.col('users').update(req.user._id, { passwordHash: await bcrypt.hash(String(req.body.next), 10) });
  await audit(req, 'Changed password', req.user.name);
  res.json({ ok: true });
}));

module.exports = router;
