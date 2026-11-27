const router = require('express').Router();
const db = require('../config/db');
const { requireAuth, requireRole, audit } = require('../middleware/auth');
const { need, wrap, nowISO, today } = require('../middleware/helpers');

router.use(requireAuth);

router.get('/', wrap(async (req, res) => {
  const all = await db.col('notices').find({}, { sort: { publishedAt: -1 } });
  const live = req.query.all === '1'
    ? all : all.filter((n) => !n.expiresOn || n.expiresOn >= today());
  res.json({ notices: live });
}));

router.post('/', requireRole('committee', 'admin'), wrap(async (req, res) => {
  const miss = need(req.body, ['title', 'body']);
  if (miss) return res.status(400).json({ error: miss });
  const created = await db.col('notices').insert({
    title: String(req.body.title).trim(),
    body: String(req.body.body).trim(),
    category: req.body.category || 'General',
    publishedBy: req.user.name,
    publishedAt: nowISO(),
    expiresOn: req.body.expiresOn || '',
  });
  await audit(req, 'Published notice', created.title);
  res.status(201).json({ notice: created });
}));

router.delete('/:id', requireRole('committee', 'admin'), wrap(async (req, res) => {
  const n = await db.col('notices').findById(req.params.id);
  if (!n) return res.status(404).json({ error: 'Notice not found' });
  await db.col('notices').remove(req.params.id);
  await audit(req, 'Withdrew notice', n.title);
  res.json({ ok: true });
}));

module.exports = router;
