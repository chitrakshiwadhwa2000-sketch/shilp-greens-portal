const db = require('../config/db');

/**
 * Sequential reference numbers, per collection and per year.
 * The count is only a starting point: if that reference is already taken —
 * which happens as soon as anything has ever been deleted — walk forward
 * until a free one is found, because `ref` is a unique index in MongoDB.
 */
async function nextRef(collection, prefix) {
  const year = new Date().getFullYear();
  let n = (await db.col(collection).count({})) + 1;
  for (let tries = 0; tries < 1000; tries++, n++) {
    const ref = `${prefix}-${year}-${String(n).padStart(4, '0')}`;
    if (!(await db.col(collection).findOne({ ref }))) return ref;
  }
  throw new Error('Could not allocate a reference number');
}

/** Short human-readable gate code for a visitor pass. */
function gateCode() {
  const alphabet = 'ACDEFGHJKLMNPQRTUVWXY349';
  let out = '';
  for (let i = 0; i < 6; i++) out += alphabet[Math.floor(Math.random() * alphabet.length)];
  return out;
}

const nowISO = () => new Date().toISOString();
const today = () => new Date().toISOString().slice(0, 10);

/** Keep only the fields a route expects, so a client cannot set role or status. */
function pick(body, fields) {
  const out = {};
  for (const f of fields) if (body[f] !== undefined) out[f] = body[f];
  return out;
}

function need(body, fields) {
  const missing = fields.filter((f) => body[f] === undefined || body[f] === '' || body[f] === null);
  return missing.length ? `Missing: ${missing.join(', ')}` : null;
}

/** Wrap an async route so a thrown error becomes a 500 instead of a hang. */
const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

module.exports = { nextRef, gateCode, nowISO, today, pick, need, wrap };
