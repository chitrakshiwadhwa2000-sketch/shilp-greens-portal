/**
 * Mongoose schemas. These are the shape of the data whichever store is in use:
 * with MONGODB_URI set they are enforced by Mongo, and without it they are the
 * documented contract the file store follows.
 */
const { Schema, model, models: registered } = require('mongoose');

const opts = { timestamps: true };

/* ---------------------------------------------------------------- people */
const userSchema = new Schema({
  name:         { type: String, required: true, trim: true },
  email:        { type: String, required: true, lowercase: true, trim: true, index: true },
  passwordHash: { type: String, required: true },
  phone:        { type: String, trim: true },
  tower:        { type: String, trim: true },
  flat:         { type: String, trim: true, index: true },
  residentType: { type: String, enum: ['Owner', 'Tenant', 'Family member', 'Staff'], default: 'Owner' },
  role:         { type: String, enum: ['resident', 'manager', 'committee', 'admin'], default: 'resident', index: true },
  status:       { type: String, enum: ['Pending', 'Active', 'Rejected', 'Suspended'], default: 'Pending', index: true },
  skills:       { type: [String], default: [] },
  bio:          { type: String, default: '' },
  proofName:    { type: String, default: '' },
  consent:      { type: Boolean, default: false },
  consentVersion: { type: String, default: 'DPDP-2023-v1' },
  decidedBy:    String,
  decidedAt:    String,
  reason:       String,
}, opts);

/* ------------------------------------------------------- work requests */
const historySchema = new Schema({
  status: String, by: String, at: String, note: String,
}, { _id: false });

const requestSchema = new Schema({
  ref:          { type: String, required: true, unique: true, index: true },
  category:     { type: String, required: true,
                  enum: ['Plumbing', 'Electrical', 'Lift', 'Common area', 'Security', 'Housekeeping', 'Other'] },
  description:  { type: String, required: true },
  flat:         { type: String, index: true },
  tower:        String,
  status:       { type: String, default: 'Open', index: true,
                  enum: ['Open', 'Assigned', 'In progress', 'Closed'] },
  priority:     { type: String, enum: ['Low', 'Normal', 'High'], default: 'Normal' },
  assignee:     { type: String, default: '' },
  raisedById:   { type: String, index: true },
  raisedByName: String,
  raisedAt:     String,
  closedAt:     String,
  closureNote:  String,
  rating:       Number,
  ratingComment: String,
  reopenReason: String,
  photoName:    String,
  history:      { type: [historySchema], default: [] },
}, opts);

/* ------------------------------------------------------------- notices */
const noticeSchema = new Schema({
  title:       { type: String, required: true },
  body:        { type: String, required: true },
  category:    { type: String, enum: ['General', 'Maintenance', 'Billing', 'Event', 'Security'], default: 'General' },
  publishedBy: String,
  publishedAt: String,
  expiresOn:   String,
}, opts);

/* ------------------------------------------------------- visitor passes */
const visitorSchema = new Schema({
  code:        { type: String, required: true, unique: true, index: true },
  visitorName: { type: String, required: true },
  phone:       String,
  purpose:     { type: String, enum: ['Guest', 'Delivery', 'Cab', 'Daily help', 'Service', 'Other'], default: 'Guest' },
  vehicleNo:   String,
  flat:        { type: String, index: true },
  hostId:      { type: String, index: true },
  hostName:    String,
  validOn:     String,
  validUntil:  String,
  guests:      { type: Number, default: 1 },
  status:      { type: String, enum: ['Expected', 'Entered', 'Exited', 'Denied', 'Expired'], default: 'Expected', index: true },
  enteredAt:   String,
  exitedAt:    String,
  gateNote:    String,
}, opts);

/* -------------------------------------------------------------- carpool */
const carpoolSchema = new Schema({
  driverId:    { type: String, index: true },
  driverName:  String,
  driverFlat:  String,
  origin:      { type: String, required: true },
  destination: { type: String, required: true },
  departOn:    { type: String, required: true, index: true },
  departAt:    { type: String, required: true },
  seatsTotal:  { type: Number, default: 3 },
  vehicle:     String,
  notes:       String,
  costShare:   { type: Number, default: 0 },
  riders:      { type: [{ userId: String, name: String, flat: String, joinedAt: String }], default: [] },
  status:      { type: String, enum: ['Open', 'Full', 'Cancelled', 'Completed'], default: 'Open', index: true },
}, opts);

/* ------------------------------------------------------- cab / transport */
const cabSchema = new Schema({
  ref:        { type: String, required: true, unique: true, index: true },
  requesterId: { type: String, index: true },
  requesterName: String,
  flat:       String,
  pickupAt:   { type: String, required: true },
  pickupPoint:{ type: String, default: 'Main gate' },
  dropAt:     { type: String, required: true },
  passengers: { type: Number, default: 1 },
  cabType:    { type: String, enum: ['Hatchback', 'Sedan', 'SUV', 'Tempo traveller'], default: 'Sedan' },
  notes:      String,
  status:     { type: String, enum: ['Requested', 'Confirmed', 'Driver assigned', 'Completed', 'Cancelled'],
                default: 'Requested', index: true },
  vendor:     String,
  driverName: String,
  driverPhone: String,
  vehicleNo:  String,
  fareEstimateInr: Number,
}, opts);

/* --------------------------------------------------------------- events */
const eventSchema = new Schema({
  title:      { type: String, required: true },
  description: String,
  category:   { type: String, enum: ['Festival', 'Sports', 'Workshop', 'Meeting', 'Kids', 'Social'], default: 'Social' },
  venue:      { type: String, default: 'Clubhouse' },
  onDate:     { type: String, required: true, index: true },
  startAt:    String,
  endAt:      String,
  hostId:     { type: String, index: true },
  hostName:   String,
  hostFlat:   String,
  capacity:   { type: Number, default: 50 },
  contributionInr: { type: Number, default: 0 },
  status:     { type: String, enum: ['Proposed', 'Approved', 'Rejected', 'Cancelled', 'Done'],
                default: 'Proposed', index: true },
  decidedBy:  String,
  decisionNote: String,
  attendees:  { type: [{ userId: String, name: String, flat: String, guests: Number, joinedAt: String }], default: [] },
}, opts);

/* ------------------------------- the community exchange (the USP) ------ */
const listingSchema = new Schema({
  kind:       { type: String, required: true, index: true,
                enum: ['service', 'lend', 'exchange', 'request'] },
  title:      { type: String, required: true },
  description: String,
  category:   { type: String, index: true },
  ownerId:    { type: String, index: true },
  ownerName:  String,
  ownerFlat:  String,
  // service
  rateInr:    Number,
  rateUnit:   { type: String, enum: ['hour', 'session', 'month', 'job', ''], default: '' },
  // lend
  depositInr: Number,
  lendTermDays: Number,
  // exchange
  priceInr:   Number,
  condition:  { type: String, enum: ['New', 'Like new', 'Good', 'Used', 'Free to take', ''], default: '' },
  availability: { type: String, default: '' },
  status:     { type: String, enum: ['Available', 'Reserved', 'On loan', 'Closed'], default: 'Available', index: true },
  photoName:  String,
  interests:  { type: [{ userId: String, name: String, flat: String, message: String, at: String,
                         state: { type: String, default: 'Open' },
                         rated: { type: Boolean, default: false } }], default: [] },
  ratingSum:  { type: Number, default: 0 },
  ratingCount:{ type: Number, default: 0 },
}, opts);

/* ----------------------------------------------------------- audit trail */
const auditSchema = new Schema({
  actor:     String,
  actorRole: String,
  action:    { type: String, index: true },
  target:    String,
  at:        { type: String, index: true },
  detail:    String,
}, opts);

const defs = {
  users:     userSchema,
  requests:  requestSchema,
  notices:   noticeSchema,
  visitors:  visitorSchema,
  carpools:  carpoolSchema,
  cabs:      cabSchema,
  events:    eventSchema,
  listings:  listingSchema,
  audits:    auditSchema,
};

const out = {};
for (const [name, schema] of Object.entries(defs)) {
  out[name] = registered[name] || model(name, schema, name);
}
module.exports = out;
