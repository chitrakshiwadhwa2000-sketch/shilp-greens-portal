/**
 * Seed the portal with a society that already looks lived in.
 * Every resident, flat, request and listing here is invented. No real
 * resident data is used anywhere in this project.
 *
 *   npm run seed            add the sample data
 *   npm run seed -- --reset wipe first, then add
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const db = require('./config/db');

const day = (n) => new Date(Date.now() + n * 86400000).toISOString();
const date = (n) => day(n).slice(0, 10);

const PEOPLE = [
  ['Anjali Rao',      'anjali@shilpgreens.test',  'A', 'A-1204', 'Owner',  'resident',
   ['Maths tutoring', 'CBSE class 9-12', 'Spoken English']],
  ['Imran Sheikh',    'imran@shilpgreens.test',   'C', 'C-0703', 'Tenant', 'resident',
   ['Laptop repair', 'Home networking']],
  ['Vikram Nair',     'vikram@shilpgreens.test',  'D', 'D-0206', 'Owner',  'resident',
   ['Chartered accountant', 'Tax filing']],
  ['Shalini Gokhale', 'shalini@shilpgreens.test', 'B', 'B-0808', 'Owner',  'resident',
   ['Yoga instruction', 'Classical vocal']],
  ['Farah Qureshi',   'farah@shilpgreens.test',   'A', 'A-0506', 'Tenant', 'resident',
   ['Graphic design', 'Resume writing']],
  ['Suresh Patil',    'manager@shilpgreens.test', '',  '',       'Staff',  'manager',    []],
  ['Meera Joshi',     'meera@shilpgreens.test',   'B', 'B-0401', 'Owner',  'committee',  ['Legal advice']],
  ['Kavita Deshmukh', 'admin@shilpgreens.test',   '',  '',       'Staff',  'admin',      []],
];

const PENDING = [
  ['Sneha Kulkarni', 'sneha@shilpgreens.test', 'B', 'B-1102', 'Tenant', 'tenancy-agreement.pdf'],
  ['Rohit Bhosale',  'rohit@shilpgreens.test', 'A', 'A-0309', 'Owner',  ''],
];

async function run({ quiet = false, reset = false } = {}) {
  const log = quiet ? () => {} : console.log;
  if (!db.ready) await db.init();

  if (reset) {
    for (const c of ['users', 'requests', 'notices', 'visitors', 'carpools', 'cabs',
                     'events', 'listings', 'audits']) await db.col(c).clear();
    log('  cleared existing data');
  }

  if (await db.col('users').count({})) {
    log('  data already present — run with --reset to replace it');
    return { skipped: true };
  }

  const hash = await bcrypt.hash('Society@2026', 10);
  const by = {};
  for (const [name, email, tower, flat, residentType, role, skills] of PEOPLE) {
    const u = await db.col('users').insert({
      name, email, passwordHash: hash, phone: '+91 98200 ' + Math.floor(10000 + Math.random() * 89999),
      tower, flat, residentType, role, status: 'Active', skills,
      bio: skills.length ? 'Happy to help neighbours.' : '',
      consent: true, consentVersion: 'DPDP-2023-v1',
      decidedBy: 'Kavita Deshmukh', decidedAt: day(-120),
    });
    by[name] = u;
  }
  for (const [name, email, tower, flat, residentType, proofName] of PENDING) {
    await db.col('users').insert({
      name, email, passwordHash: hash, phone: '+91 98200 ' + Math.floor(10000 + Math.random() * 89999),
      tower, flat, residentType, role: 'resident', status: 'Pending', skills: [],
      proofName, consent: true, consentVersion: 'DPDP-2023-v1',
    });
  }

  /* ----------------------------------------------------------- requests */
  const R = [
    ['REQ-2026-0001', 'Lift', 'Tower C lift stops between the 6th and 7th floor and the doors take a few seconds to open.',
     'Imran Sheikh', 'In progress', 'OtisCare (lift AMC)', -9],
    ['REQ-2026-0002', 'Plumbing', 'Leak under the kitchen sink since Tuesday. Water collecting in the cabinet.',
     'Anjali Rao', 'Closed', 'Ravi Kadam (plumbing)', -14],
    ['REQ-2026-0003', 'Security', 'Visitor gate unmanned between 2pm and 3pm yesterday. Two riders walked in unlogged.',
     'Vikram Nair', 'Closed', 'In-house security', -6],
    ['REQ-2026-0004', 'Common area', 'Paver blocks near the Tower B entrance have sunk; water pools there after rain.',
     'Shalini Gokhale', 'Assigned', 'In-house housekeeping', -12],
    ['REQ-2026-0005', 'Electrical', 'Corridor light outside C-0703 flickers all night. The panel switch feels warm.',
     'Imran Sheikh', 'Open', '', -4],
    ['REQ-2026-0006', 'Housekeeping', 'Wet-waste bin on the A wing ground floor not emptied for three days.',
     'Anjali Rao', 'Closed', 'In-house housekeeping', -8],
    ['REQ-2026-0007', 'Plumbing', 'Overhead tank overflow pipe runs ten minutes every morning down the D wing wall.',
     'Vikram Nair', 'Open', '', -5],
    ['REQ-2026-0008', 'Electrical', 'Pump room MCB tripped twice last night; no water pressure until 7am.',
     'Shalini Gokhale', 'In progress', 'Firoz Shaikh (electrical)', -2],
    ['REQ-2026-0009', 'Common area', 'Play area swing chain has a broken link. Needs taking out of use.',
     'Anjali Rao', 'Open', '', -1],
    ['REQ-2026-0010', 'Lift', 'Tower A lift emergency phone does not connect to anyone.',
     'Farah Qureshi', 'Assigned', 'OtisCare (lift AMC)', -3],
  ];
  for (const [ref, category, description, who, status, assignee, ago] of R) {
    const u = by[who];
    const history = [{ status: 'Open', by: who, at: day(ago), note: 'Raised by resident' }];
    if (assignee) history.push({ status: 'Assigned', by: 'Suresh Patil', at: day(ago + 0.4),
      note: 'Assigned to ' + assignee });
    if (status === 'In progress') history.push({ status: 'In progress', by: 'Suresh Patil',
      at: day(ago + 1), note: 'Work started' });
    const extra = {};
    if (status === 'Closed') {
      extra.closureNote = 'Attended, repaired and tested.';
      extra.closedAt = day(ago + 1);
      extra.rating = 4 + (ref.endsWith('2') ? 1 : 0);
      history.push({ status: 'Closed', by: 'Suresh Patil', at: day(ago + 1),
        note: extra.closureNote });
    }
    await db.col('requests').insert({
      ref, category, description, flat: u.flat, tower: u.tower, status, assignee,
      raisedById: u._id, raisedByName: who, raisedAt: day(ago), history, ...extra,
    });
  }

  /* ------------------------------------------------------------ notices */
  for (const [title, body, category, ago, exp] of [
    ['Water tank cleaning — Sunday 8 December',
     'All four overhead tanks will be cleaned between 10am and 2pm. Supply will be off for that window. Please store water for the morning.',
     'Maintenance', -2, date(11)],
    ['Annual general meeting — Saturday 20 December, 6pm',
     'The AGM will be held in the clubhouse. The audited accounts and the maintenance revision proposal are on the agenda. Owners may send proxies in writing to the secretary.',
     'General', -6, date(24)],
    ['Common area maintenance charges raised',
     'The invoice for Common Area Maintenance Charges has been raised. Everyone is requested to pay their dues before the 10th to avoid the late fee.',
     'Billing', -9, date(6)],
  ]) {
    await db.col('notices').insert({ title, body, category,
      publishedBy: 'Meera Joshi', publishedAt: day(ago), expiresOn: exp });
  }

  /* ----------------------------------------------------------- visitors */
  for (const [visitorName, purpose, who, when, status, vehicle] of [
    ['Deepak Sharma', 'Guest', 'Anjali Rao', 0, 'Expected', ''],
    ['Amazon Now', 'Delivery', 'Vikram Nair', 0, 'Entered', 'MH-12-DL-7781'],
    ['Ola — Swift Dzire', 'Cab', 'Shalini Gokhale', 0, 'Expected', 'MH-12-KA-3390'],
    ['Lata (house help)', 'Daily help', 'Farah Qureshi', 0, 'Entered', ''],
    ['Mehta family', 'Guest', 'Imran Sheikh', 1, 'Expected', 'MH-14-BJ-2056'],
  ]) {
    const u = by[who];
    const code = Math.random().toString(36).slice(2, 8).toUpperCase();
    await db.col('visitors').insert({
      code, visitorName, purpose, vehicleNo: vehicle, guests: 1,
      flat: u.flat, hostId: u._id, hostName: who,
      validOn: date(when), validUntil: date(when), status,
      enteredAt: status === 'Entered' ? day(-0.2) : '',
    });
  }

  /* ------------------------------------------------------------ carpool */
  await db.col('carpools').insert({
    driverId: by['Vikram Nair']._id, driverName: 'Vikram Nair', driverFlat: 'D-0206',
    origin: 'Shilp Greens main gate', destination: 'Hinjewadi Phase 2',
    departOn: date(1), departAt: '08:45', seatsTotal: 3, vehicle: 'Honda City, white',
    costShare: 120, notes: 'Leaving sharp. Drop at Phase 2 circle.', riders: [], status: 'Open',
  });
  await db.col('carpools').insert({
    driverId: by['Shalini Gokhale']._id, driverName: 'Shalini Gokhale', driverFlat: 'B-0808',
    origin: 'Shilp Greens main gate', destination: 'Pune airport',
    departOn: date(3), departAt: '05:30', seatsTotal: 2, vehicle: 'Ertiga',
    costShare: 300, notes: 'Boot space for two cabin bags only.',
    riders: [{ userId: by['Farah Qureshi']._id, name: 'Farah Qureshi', flat: 'A-0506', joinedAt: day(-1) }],
    status: 'Open',
  });

  /* ---------------------------------------------------------------- cab */
  await db.col('cabs').insert({
    ref: 'CAB-2026-0001', requesterId: by['Anjali Rao']._id, requesterName: 'Anjali Rao',
    flat: 'A-1204', pickupAt: day(0.5).slice(0, 16), pickupPoint: 'Tower A lobby',
    dropAt: 'Pune Junction railway station', passengers: 2, cabType: 'Sedan',
    status: 'Confirmed', vendor: 'Sahyadri Cabs', fareEstimateInr: 480,
  });

  /* ------------------------------------------------------------- events */
  await db.col('events').insert({
    title: 'Society Diwali get-together', description: 'Potluck, rangoli and music in the clubhouse lawn. Bring one dish per family.',
    category: 'Festival', venue: 'Clubhouse lawn', onDate: date(9), startAt: '18:30', endAt: '22:00',
    hostId: by['Meera Joshi']._id, hostName: 'Meera Joshi', hostFlat: 'B-0401',
    capacity: 120, contributionInr: 200, status: 'Approved', decidedBy: 'Kavita Deshmukh',
    attendees: [
      { userId: by['Anjali Rao']._id, name: 'Anjali Rao', flat: 'A-1204', guests: 3, joinedAt: day(-3) },
      { userId: by['Vikram Nair']._id, name: 'Vikram Nair', flat: 'D-0206', guests: 1, joinedAt: day(-2) },
    ],
  });
  await db.col('events').insert({
    title: 'Saturday morning cricket — kids 8 to 14', description: 'Soft ball, two teams, parents welcome to umpire.',
    category: 'Sports', venue: 'Basement parking, D wing', onDate: date(2), startAt: '07:00', endAt: '09:00',
    hostId: by['Imran Sheikh']._id, hostName: 'Imran Sheikh', hostFlat: 'C-0703',
    capacity: 24, contributionInr: 0, status: 'Proposed', attendees: [],
  });

  /* ------------------------------------------- the community exchange */
  const L = [
    ['service', 'Maths tuition, CBSE class 9 to 12', 'Tutoring',
     'Fifteen years teaching. Small groups of three at most, at my flat, weekday evenings.',
     'Anjali Rao', { rateInr: 600, rateUnit: 'hour', availability: 'Mon-Thu, 6-8pm' }],
    ['service', 'Laptop and Wi-Fi troubleshooting', 'Repairs',
     'Slow laptop, dead router, printer that will not connect. I work in IT and do this for neighbours at cost.',
     'Imran Sheikh', { rateInr: 0, rateUnit: 'job', availability: 'Weekends' }],
    ['service', 'Income tax return filing', 'Professional',
     'Practising CA. Salaried returns and capital gains. Society residents at a concessional fee.',
     'Vikram Nair', { rateInr: 1500, rateUnit: 'job', availability: 'By appointment' }],
    ['service', 'Morning yoga, clubhouse terrace', 'Wellness',
     'Hatha yoga, beginners welcome. Bring your own mat.',
     'Shalini Gokhale', { rateInr: 800, rateUnit: 'month', availability: 'Mon, Wed, Fri 6:30am' }],
    ['lend', 'Bosch power drill with bit set', 'Tools',
     'Corded, good for concrete walls. Please return charged and clean.',
     'Vikram Nair', { depositInr: 500, lendTermDays: 3, availability: 'Any evening' }],
    ['lend', 'Folding camping tent, 4 person', 'Outdoors',
     'Used twice. Comes with pegs and carry bag.',
     'Imran Sheikh', { depositInr: 1000, lendTermDays: 7 }],
    ['lend', 'Projector and 100 inch screen', 'Electronics',
     'For birthday parties and match nights. HDMI only.',
     'Farah Qureshi', { depositInr: 2000, lendTermDays: 2 }],
    ['exchange', 'Infant car seat, 0 to 15 months', 'Baby and kids',
     'Our daughter outgrew it. Straps and cover washed.',
     'Shalini Gokhale', { priceInr: 0, condition: 'Free to take' }],
    ['exchange', 'Treadmill, foldable', 'Fitness',
     'Works perfectly, we are moving to a smaller flat. Buyer arranges carrying it down.',
     'Anjali Rao', { priceInr: 9000, condition: 'Good' }],
    ['exchange', 'Set of 40 children’s books, ages 6 to 10', 'Books',
     'Roald Dahl, Geronimo Stilton and some Amar Chitra Katha.',
     'Farah Qureshi', { priceInr: 1200, condition: 'Like new' }],
    ['request', 'Looking for a Hindi tutor for class 6', 'Tutoring',
     'Twice a week, evenings. Happy to host at our flat.',
     'Vikram Nair', {}],
    ['request', 'Borrow a pressure washer for one afternoon', 'Tools',
     'Cleaning the balcony tiles before the in-laws visit.',
     'Imran Sheikh', {}],
  ];
  for (const [kind, title, category, description, who, extra] of L) {
    const u = by[who];
    await db.col('listings').insert({
      kind, title, category, description,
      ownerId: u._id, ownerName: who, ownerFlat: u.flat,
      status: 'Available', interests: [], ratingSum: 0, ratingCount: 0, ...extra,
    });
  }
  // One match already made, so the exchange does not look untouched.
  const drill = await db.col('listings').findOne({ title: 'Bosch power drill with bit set' });
  await db.col('listings').update(drill._id, {
    status: 'On loan',
    interests: [{ userId: by['Anjali Rao']._id, name: 'Anjali Rao', flat: 'A-1204',
      message: 'Need it for two shelves. Can collect this evening.', at: day(-2), state: 'Accepted' }],
    ratingSum: 5, ratingCount: 1,
  });

  /* -------------------------------------------------------------- audit */
  for (const [actor, actorRole, action, target, ago] of [
    ['Suresh Patil', 'manager', 'Changed request status', 'REQ-2026-0008', -1],
    ['Anjali Rao', 'resident', 'Raised request', 'REQ-2026-0009', -1],
    ['Meera Joshi', 'committee', 'Published notice', 'Water tank cleaning — Sunday 8 December', -2],
    ['Anjali Rao', 'resident', 'Accepted a neighbour on a listing', 'Bosch power drill with bit set', -2],
    ['Suresh Patil', 'manager', 'Closed request', 'REQ-2026-0003', -5],
    ['Kavita Deshmukh', 'admin', 'Approved registration', 'Farah Qureshi · A-0506', -40],
  ]) {
    await db.col('audits').insert({ actor, actorRole, action, target, at: day(ago) });
  }

  const counts = {};
  for (const c of ['users', 'requests', 'notices', 'visitors', 'carpools', 'cabs',
                   'events', 'listings', 'audits']) counts[c] = await db.col(c).count({});
  log('  seeded:', Object.entries(counts).map(([k, v]) => `${k} ${v}`).join(', '));
  log('\n  Sign in with any of these — password  Society@2026');
  log('    anjali@shilpgreens.test    resident');
  log('    manager@shilpgreens.test   society manager');
  log('    meera@shilpgreens.test     committee');
  log('    admin@shilpgreens.test     administrator\n');
  return counts;
}

module.exports = { run };

// Run directly: node seed.js [--reset]
if (require.main === module) {
  (async () => {
    await db.init();
    await run({ reset: process.argv.includes('--reset') });
    process.exit(0);
  })().catch((e) => { console.error(e); process.exit(1); });
}
