const db = require('../config/db');

/** Everything a route is allowed to know about the signed-in person. */
function sessionUser(req) {
  return req.session && req.session.user ? req.session.user : null;
}

function publicUser(u) {
  if (!u) return null;
  const { passwordHash, ...rest } = u;
  return rest;
}

function requireAuth(req, res, next) {
  const u = sessionUser(req);
  if (!u) return res.status(401).json({ error: 'Sign in to continue' });
  if (u.status !== 'Active') {
    return res.status(403).json({ error: 'Your account is ' + u.status.toLowerCase() });
  }
  req.user = u;
  next();
}

/**
 * Role gate. Enforced here on the server, not only hidden in the interface —
 * NFR "Access control" in the requirements document, and story HSP-6.
 */
function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Sign in to continue' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Your role may not do that' });
    }
    next();
  };
}

/** A resident may only reach their own flat's records. */
function ownFlatOnly(req, doc, field = 'flat') {
  if (!req.user) return false;
  if (req.user.role !== 'resident') return true;
  return doc && doc[field] === req.user.flat;
}

async function audit(req, action, target, detail = '') {
  try {
    await db.col('audits').insert({
      actor: req.user ? req.user.name : 'system',
      actorRole: req.user ? req.user.role : 'system',
      action, target, detail,
      at: new Date().toISOString(),
    });
  } catch (e) {
    // The audit trail is best effort; the action it describes already happened.
  }
}

module.exports = { sessionUser, publicUser, requireAuth, requireRole, ownFlatOnly, audit };
