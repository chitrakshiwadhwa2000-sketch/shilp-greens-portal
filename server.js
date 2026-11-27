require('dotenv').config();
const path = require('path');
const express = require('express');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const db = require('./config/db');

const app = express();
const PORT = process.env.PORT || 3000;
const PROD = process.env.NODE_ENV === 'production';

/* A hosted app sits behind the platform's proxy. Without this Express sees
   http, and a `secure` cookie is then never sent — you get an app that
   silently refuses to keep anyone signed in. */
if (PROD) app.set('trust proxy', 1);

app.disable('x-powered-by');
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

/* Small hardening headers. Helmet would do more, but these are the ones that
   matter for a single-origin app with no third-party embeds. */
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'same-origin');
  next();
});

(async () => {
  await db.init();

  /* Sessions live in Mongo when Mongo is configured. The in-process default
     store loses every session when the dyno restarts — and a free tier
     restarts often — so everyone would be signed out at random. */
  const store = process.env.MONGODB_URI
    ? MongoStore.create({ mongoUrl: process.env.MONGODB_URI, collectionName: 'sessions', ttl: 8 * 3600 })
    : undefined;

  if (PROD && !process.env.MONGODB_URI) {
    console.warn('  WARNING  running in production without MONGODB_URI — data is in ./data\n' +
                 '           and will be lost whenever the container is replaced.');
  }
  if (PROD && (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.includes('change-this'))) {
    console.error('  SESSION_SECRET is unset or still the placeholder. Refusing to start.');
    process.exit(1);
  }

  app.use(session({
    name: 'sg.sid',
    secret: process.env.SESSION_SECRET || 'dev-only-secret',
    resave: false,
    saveUninitialized: false,
    store,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: PROD,
      maxAge: 1000 * 60 * 60 * 8,
    },
  }));

  app.use('/api/auth',      require('./routes/auth'));
  app.use('/api/requests',  require('./routes/requests'));
  app.use('/api/notices',   require('./routes/notices'));
  app.use('/api/visitors',  require('./routes/visitors'));
  app.use('/api/carpool',   require('./routes/carpool'));
  app.use('/api/cabs',      require('./routes/cabs'));
  app.use('/api/events',    require('./routes/events'));
  app.use('/api/community', require('./routes/community'));

  // Health first: the admin router below is mounted on the whole /api prefix.
  app.get('/api/health', async (req, res) => {
    let users = null;
    try { users = await db.col('users').count({}); } catch { /* store not ready */ }
    res.json({ ok: true, store: db.mode, users, time: new Date().toISOString() });
  });

  app.use('/api',           require('./routes/admin'));

  app.use(express.static(path.join(__dirname, 'public'), {
    maxAge: PROD ? '1h' : 0,
    setHeaders: (res, p) => { if (p.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache'); },
  }));

  // Anything that is not an API call is the single-page app.
  app.get(/^(?!\/api\/).*/, (req, res) =>
    res.sendFile(path.join(__dirname, 'public', 'index.html')));

  app.use((req, res) => res.status(404).json({ error: 'Not found' }));

  app.use((err, req, res, next) => {        // eslint-disable-line no-unused-vars
    console.error(err);
    res.status(500).json({ error: 'Something went wrong on the server' });
  });

  /* A freshly deployed database is empty, and an empty portal demos badly.
     With SEED_ON_START=true the sample society is written once, on the first
     boot that finds no users. It never overwrites real data. */
  if (String(process.env.SEED_ON_START).toLowerCase() === 'true') {
    try {
      const existing = await db.col('users').count({});
      if (existing === 0) {
        console.log('  seeding   : empty database, writing the sample society');
        await require('./seed').run({ quiet: true });
      } else {
        console.log('  seeding   : skipped, ' + existing + ' users already present');
      }
    } catch (e) { console.error('  seed failed:', e.message); }
  }

  app.listen(PORT, () => {
    console.log('\n  Shilp Greens Resident Portal');
    console.log('  listening on port ' + PORT + (PROD ? '' : '  → http://localhost:' + PORT));
    console.log('');
  });
})();
