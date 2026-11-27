/**
 * Data layer.
 *
 * The architecture note specifies MongoDB with Mongoose, and that is what runs
 * when MONGODB_URI is set. Without it the same API is served from a JSON file
 * store, so the portal starts on a machine with no database installed — which
 * matters for a demo on somebody else's laptop. Routes never know which is
 * behind them.
 */
const fs = require('fs');
const path = require('path');
const mongoose = require('mongoose');

const DATA_DIR = path.join(__dirname, '..', 'data');

let mode = null;          // null until init() has run
let models = {};
const files = {};

/* ------------------------------------------------------------------ *
 * Query matching for the file store — the subset of Mongo's query
 * language the routes actually use.
 * ------------------------------------------------------------------ */
function matches(doc, query = {}) {
  return Object.entries(query).every(([key, cond]) => {
    const value = key.split('.').reduce((o, k) => (o == null ? o : o[k]), doc);
    if (cond === null || typeof cond !== 'object' || Array.isArray(cond)) {
      if (Array.isArray(value)) return value.includes(cond);
      return String(value) === String(cond);
    }
    return Object.entries(cond).every(([op, operand]) => {
      switch (op) {
        case '$eq':  return String(value) === String(operand);
        case '$ne':  return String(value) !== String(operand);
        case '$in':  return operand.map(String).includes(String(value));
        case '$nin': return !operand.map(String).includes(String(value));
        case '$gt':  return value > operand;
        case '$gte': return value >= operand;
        case '$lt':  return value < operand;
        case '$lte': return value <= operand;
        case '$regex': return new RegExp(operand, cond.$options || 'i').test(String(value ?? ''));
        case '$options': return true;
        case '$exists': return (value !== undefined) === Boolean(operand);
        default: return false;
      }
    });
  });
}

function sortDocs(docs, sort) {
  if (!sort) return docs;
  const entries = Object.entries(sort);
  return docs.slice().sort((a, b) => {
    for (const [field, dir] of entries) {
      const av = a[field], bv = b[field];
      if (av === bv) continue;
      const cmp = av > bv ? 1 : -1;
      return dir === -1 || dir === 'desc' ? -cmp : cmp;
    }
    return 0;
  });
}

function oid() {
  return Date.now().toString(16) + Math.random().toString(16).slice(2, 10);
}

/* ------------------------------------------------------------------ *
 * File-backed collection
 * ------------------------------------------------------------------ */
function fileCollection(name) {
  const file = path.join(DATA_DIR, name + '.json');
  if (!files[name]) {
    try {
      files[name] = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch {
      files[name] = [];
    }
  }
  const save = () => {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(files[name], null, 2));
  };
  const clone = (d) => (d ? JSON.parse(JSON.stringify(d)) : d);

  return {
    async find(query = {}, { sort, limit } = {}) {
      let out = files[name].filter((d) => matches(d, query));
      out = sortDocs(out, sort);
      if (limit) out = out.slice(0, limit);
      return clone(out);
    },
    async findOne(query = {}) {
      return clone(files[name].find((d) => matches(d, query)) || null);
    },
    async findById(id) {
      return clone(files[name].find((d) => d._id === id) || null);
    },
    async count(query = {}) {
      return files[name].filter((d) => matches(d, query)).length;
    },
    async insert(doc) {
      const now = new Date().toISOString();
      const row = { _id: oid(), createdAt: now, updatedAt: now, ...doc };
      files[name].push(row);
      save();
      return clone(row);
    },
    async update(id, patch) {
      const row = files[name].find((d) => d._id === id);
      if (!row) return null;
      Object.assign(row, patch, { updatedAt: new Date().toISOString() });
      save();
      return clone(row);
    },
    async remove(id) {
      const i = files[name].findIndex((d) => d._id === id);
      if (i === -1) return false;
      files[name].splice(i, 1);
      save();
      return true;
    },
    async clear() { files[name] = []; save(); },
  };
}

/* ------------------------------------------------------------------ *
 * Mongoose-backed collection
 * ------------------------------------------------------------------ */
function mongoCollection(name) {
  const Model = models[name];
  const plain = (d) => (d ? { ...d.toObject(), _id: String(d._id) } : null);
  return {
    async find(query = {}, { sort, limit } = {}) {
      let q = Model.find(query);
      if (sort) q = q.sort(sort);
      if (limit) q = q.limit(limit);
      return (await q.exec()).map(plain);
    },
    async findOne(query = {}) { return plain(await Model.findOne(query).exec()); },
    async findById(id) {
      try { return plain(await Model.findById(id).exec()); } catch { return null; }
    },
    async count(query = {}) { return Model.countDocuments(query).exec(); },
    async insert(doc) { return plain(await Model.create(doc)); },
    async update(id, patch) {
      try {
        return plain(await Model.findByIdAndUpdate(id, patch, { new: true }).exec());
      } catch { return null; }
    },
    async remove(id) {
      try { return Boolean(await Model.findByIdAndDelete(id).exec()); } catch { return false; }
    },
    async clear() { await Model.deleteMany({}).exec(); },
  };
}

const cache = {};

module.exports = {
  async init() {
    if (mode) return mode;              // init is idempotent
    const uri = process.env.MONGODB_URI;
    if (uri) {
      await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
      models = require('../models');
      mode = 'mongo';
      console.log('  data store  : MongoDB (' + uri.replace(/\/\/.*@/, '//***@') + ')');
    } else {
      mode = 'file';
      fs.mkdirSync(DATA_DIR, { recursive: true });
      console.log('  data store  : file store at ./data  (set MONGODB_URI to use MongoDB)');
    }
    return mode;
  },
  get mode() { return mode || 'file'; },
  get ready() { return mode !== null; },
  col(name) {
    const key = mode + ':' + name;
    if (!cache[key]) cache[key] = mode === 'mongo' ? mongoCollection(name) : fileCollection(name);
    return cache[key];
  },
};
