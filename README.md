# Shilp Greens Resident Portal

The housing society portal, built as a real web application: HTML, CSS and
JavaScript on the front, Node.js and Express on the back, MongoDB through
Mongoose underneath.

Beyond the maintenance-request portal from the design phase it adds **visitor
passes, carpool, cab booking and resident-hosted events**, and the feature that
distinguishes it — the **community exchange**, which turns 312 flats into a
place where neighbours trade skills, tools and time.

---

**Hosting it:** see `DEPLOY.md` — MongoDB Atlas plus Render, both free, about
twenty minutes to a shareable URL.

## Run it

```bash
npm install
npm run seed      # a society that already looks lived in
npm start         # http://localhost:3000
```

**No database needed to start.** With `MONGODB_URI` unset the app runs on a JSON
file store in `./data`, so it works on any laptop with Node installed. Set the
variable and the identical API runs on MongoDB:

```bash
cp .env.example .env
# MONGODB_URI=mongodb://127.0.0.1:27017/shilp_greens
npm run seed -- --reset
npm start
```

`GET /api/health` reports which store is live.

### Sign in — password `Society@2026`

| Email | Role | Sees |
|---|---|---|
| `anjali@shilpgreens.test` | Resident, A-1204 | Only her own flat's requests |
| `manager@shilpgreens.test` | Society manager | The whole request queue, the gate desk, cab bookings |
| `meera@shilpgreens.test` | Committee | Dashboard, notices, event approvals, audit trail |
| `admin@shilpgreens.test` | Administrator | Registrations, roles, everything |

---

## Architecture

```
Browser ── HTML + CSS + vanilla JS ──┐
                                     │  fetch / JSON over HTTP
Express ── routes → middleware ──────┤
                                     │  Mongoose ODM  (or the file store)
MongoDB ── users, requests, notices, visitors, carpools, cabs, events,
           listings, audits
```

```
server.js            app wiring, session, static files, SPA fallback
config/db.js         the data layer, and the MongoDB / file-store switch
models/index.js      nine Mongoose schemas
middleware/auth.js   session, role gate, flat scoping, audit writer
middleware/helpers.js reference numbers, gate codes, validation
routes/*.js          one file per area of the portal
seed.js              synthetic society data
public/              the front end — no build step, no framework
  index.html         the shell
  css/app.css        the whole design system
  js/api.js          fetch wrapper
  js/ui.js           esc, pill, sheet, toast, form handling
  js/icons.js        inline SVG set
  js/views-*.js      the screens
  js/app.js          hash router, navigation, session
```

### Why no framework on the front end

The architecture note specifies HTML, CSS and JavaScript. There is no build
step, no bundler and nothing to install for the front end: open `public/` and
every file is the file that runs. For a six-person team where nobody is a
full-time engineer, that is the point.

---

## The API

Everything below `/api` returns JSON. Every route except `/auth/*` and
`/api/health` requires a session.

| Method | Path | Who |
|---|---|---|
| POST | `/auth/register` | anyone — creates a **Pending** account |
| POST | `/auth/login` · `/auth/logout` · GET `/auth/me` | anyone |
| PUT | `/auth/me` · `/auth/me/password` | signed in |
| GET | `/requests` | resident sees own flat; manager, committee, admin see all |
| POST | `/requests` | any resident |
| PATCH | `/requests/:id` | manager, admin |
| POST | `/requests/:id/rating` · `/reopen` | the resident who raised it |
| GET | `/notices` | everyone |
| POST · DELETE | `/notices` | committee, admin |
| GET · POST | `/visitors` | own passes; the gate sees all |
| GET | `/visitors/code/:code` | manager, admin — the gate lookup |
| PATCH | `/visitors/:id` | manager, admin — entry, exit, denial |
| GET · POST | `/carpool` | everyone |
| POST | `/carpool/:id/join` · `/leave` | everyone |
| GET · POST | `/cabs` | own bookings; the office sees all |
| PATCH | `/cabs/:id` | manager, admin |
| GET · POST | `/events` | everyone; a proposal is hidden until approved |
| POST | `/events/:id/decision` | committee, admin |
| POST | `/events/:id/rsvp` · `/cancel-rsvp` | everyone |
| GET · POST | `/community` | everyone |
| GET | `/community/skills` | everyone — find a neighbour by skill |
| POST | `/community/:id/interest` · `/respond` · `/rate` | everyone |
| GET | `/directory` | everyone |
| GET | `/dashboard` · `/users` | manager, committee, admin |
| GET | `/registrations`, POST `/registrations/:id` | admin |
| PATCH | `/users/:id` | admin |
| GET | `/audit` | committee, admin |

---

## The community exchange

A housing society is 1,180 people who already have what their neighbours need —
a drill, an hour of maths, a spare car seat, a tax return they could file in
twenty minutes. Today none of that is visible, so people buy, hire and throw
away instead.

One collection, `listings`, carries four kinds that share a lifecycle:

| Kind | What it is | Extra fields |
|---|---|---|
| `service` | Tutoring, repairs, professional help a resident offers | rate, per hour / session / month / job |
| `lend` | Equipment to borrow | deposit, maximum days |
| `exchange` | Things to sell on or give away | price, condition |
| `request` | A resident asking rather than offering | — |

The flow is the same for all four: somebody posts, neighbours express interest
with a message, the owner accepts one, and the accepted neighbour can rate them
afterwards. **Contact details stay hidden until the owner accepts** — a
neighbour sees your name and flat, never your phone number, until you agree.

Separately, `GET /community/skills` searches every resident who chose to publish
skills on their profile, which answers the question a WhatsApp group gets asked
every week: *who in this society can fix a geyser?*

---

## Mapping to the design phase

Each route implements a step of the to-be Signavio model `HSP-ToBe-PortalRequest`:

| To-be step | Route |
|---|---|
| Register with flat, role and proof | `POST /auth/register` |
| Review the pending registration | `GET /registrations` |
| Approve, or reject with a reason | `POST /registrations/:id` |
| Authenticate and apply the role | `POST /auth/login` + `requireRole` |
| Raise a request | `POST /requests` |
| Issue a reference number, status Open | `nextRef()` in `middleware/helpers.js` |
| Review the queue and triage | `GET /requests` — oldest first for the manager |
| Assign to vendor or in-house staff | `PATCH /requests/:id` |
| Record the assignment in the audit trail | `audit()` in `middleware/auth.js` |
| Status to In progress, then Closed with a note | `PATCH /requests/:id`, closure note enforced |
| Check the status without asking anyone | `GET /requests` for the resident |
| Rate the closed request | `POST /requests/:id/rating` |
| Reopen within seven days | `POST /requests/:id/reopen` |
| Monitor backlog, ageing and performance | `GET /dashboard` |

Story coverage from the backlog: **HSP-1 to HSP-20 are built**. HSP-17
(maintenance dues and payment gateway) and HSP-22 (document vault) remain out of
scope, as the MoSCoW sheet records.

---

## Non-functional requirements, and how they are met

| Requirement | How |
|---|---|
| Passwords hashed | bcrypt, cost 10. The hash never leaves the server — `publicUser()` strips it. |
| Access control server-side | `requireAuth` and `requireRole` on the route, plus a flat check inside the handler. A resident requesting another flat's record gets 403 with no data, which is story HSP-6. |
| Session safety | `httpOnly`, `sameSite=lax`, `secure` in production, and the session id is regenerated on sign-in so a captured cookie cannot carry into the next session. |
| Audit trail append-only | `audit()` only ever inserts. No route updates or deletes an audit row. |
| Privacy | Only name, flat, role and contact are held. Consent and its version are recorded at registration under the DPDP Act 2023. Contact details are not published in the directory. |
| No secrets in the repository | `.env` is git-ignored; `.env.example` carries placeholders. |
| Input handling | Every route validates required fields and whitelists what it writes, so a client cannot set its own `role` or `status`. |

### What is deliberately simplified

- **File uploads** record the file *name*, not the file. Adding real storage
  means an upload middleware and a bucket; nothing else changes.
- **Notifications** are shown on screen ("the resident has been notified").
  Nothing is emailed, because there is no mail server.
- **Reference numbers** come from a count. Two submissions in the same instant
  could collide; a production build uses a database sequence.
- **The gate desk** signs in as the manager role rather than having a role of
  its own.

---

## Testing

```bash
npm start                       # in one terminal
node tests/api.test.js          # 29 checks across every route and role
```

The suite covers authentication, the role matrix, flat scoping, the closure-note
and rejection-reason rules, and the full lifecycle of a request, a pass, a ride,
a cab, a listing and an event.

---

## Honest note on AI use

Built with Claude Code from the backlog, story by story, as the assignment's
prompt log records. Every design decision above traces to a story, an NFR or a
step in the Signavio to-be model, and any member of the group should be able to
open a file and defend what is in it.

All data is synthetic. No real resident data is used anywhere in this project.
