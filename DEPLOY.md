# Hosting the portal

Two free accounts, about twenty minutes, and you get a URL anyone can open.

- **MongoDB Atlas** — the database. Free tier, 512 MB, no card.
- **Render** — runs the Node server. Free tier, no card.

Both have free plans that are enough for this. Railway, Fly.io or Cyclic work
the same way; the `Dockerfile` and `Procfile` in this repository cover those.

---

## 1 · The database — MongoDB Atlas

1. Sign up at **mongodb.com/cloud/atlas** → *Create* a cluster → choose **M0
   Free** → any region near India (Mumbai `ap-south-1` is fastest).
2. **Security → Database Access → Add New Database User.**
   Username `portal`, press *Autogenerate Secure Password* and **copy it now** —
   you cannot read it again. Built-in Role: *Read and write to any database*.
3. **Security → Network Access → Add IP Address → Allow access from anywhere**
   (`0.0.0.0/0`). Render's outbound IP is not fixed on the free plan, so an
   allow-list of one address will not work.
4. **Database → Connect → Drivers → Node.js.** Copy the string. It looks like:

   ```
   mongodb+srv://portal:<db_password>@cluster0.ab1cd.mongodb.net/?retryWrites=true&w=majority
   ```

5. Edit two things: replace `<db_password>` with the real password, and insert
   the database name **before** the `?`:

   ```
   mongodb+srv://portal:YOURPASSWORD@cluster0.ab1cd.mongodb.net/shilp_greens?retryWrites=true&w=majority
   ```

   Without `/shilp_greens` everything lands in a database called `test`.
   If the password contains `@ : / ? # [ ] %`, percent-encode it — `@` becomes
   `%40` — or the string will not parse.

### Check it before going further

```bash
MONGODB_URI="mongodb+srv://…/shilp_greens?retryWrites=true&w=majority" npm run seed -- --reset
```

It should print `data store : MongoDB (…)` and then the seeded counts. Open
Atlas → Browse Collections and you will see the nine collections. If this step
fails, deploying will not fix it — fix it here.

Then run it locally against Atlas to be sure:

```bash
MONGODB_URI="…" npm start
```

---

## 2 · Put the code on GitHub

```bash
cd shilp-greens-portal
git init
git add .
git commit -m "Shilp Greens resident portal"
git branch -M main
git remote add origin https://github.com/<your-username>/shilp-greens-portal.git
git push -u origin main
```

`.gitignore` already keeps `node_modules`, `data/` and `.env` out, so the
connection string never reaches the repository. Check that before you push.

---

## 3 · The server — Render

1. **render.com** → sign in with GitHub → **New → Web Service** → pick the repo.
2. Render reads `render.yaml` and fills most of it in. Confirm:
   - Runtime **Node**, Build `npm ci`, Start `node server.js`
   - Health check path `/api/health`
   - Instance type **Free**
3. **Environment** — add the one secret the blueprint cannot hold:

   | Key | Value |
   |---|---|
   | `MONGODB_URI` | the Atlas string from step 1 |
   | `SESSION_SECRET` | Render generates this; leave it |
   | `SEED_ON_START` | `true` for the first deploy |
   | `NODE_ENV` | `production` |

4. **Create Web Service.** The first build takes two or three minutes. Watch the
   log for:

   ```
   data store  : MongoDB (mongodb+srv://***@cluster0…)
   seeding     : empty database, writing the sample society
   listening on port 10000
   ```

5. Open `https://your-service.onrender.com/api/health`. It should return
   `{"ok":true,"store":"mongo","users":10,…}`. If `store` says `file`, the
   `MONGODB_URI` did not reach the app — check the environment tab for a typo
   or a stray space.

6. Open the root URL and sign in with `anjali@shilpgreens.test` / `Society@2026`.

7. **Set `SEED_ON_START` to `false`** once you are happy, so a future restart
   can never re-seed over real data.

---

## What to expect from the free tier

**It sleeps.** Render's free plan stops the service after about 15 minutes of
no traffic, and the next visitor waits roughly 50 seconds for it to wake.
Before you demo, open the URL yourself a minute beforehand. If that is not
acceptable, Render's cheapest paid instance removes it, or a free uptime pinger
hitting `/api/health` every 10 minutes keeps it awake.

**Sessions survive restarts.** They are stored in Mongo, not in the server's
memory, so a sleep does not sign everybody out. That is what `connect-mongo`
is doing in `server.js`.

**Atlas free tier pauses** after 60 days of no connections. One visit resumes it.

---

## Sharing it

The URL is public — anyone with the link can reach the sign-in page. They
cannot get past it without an account, and new registrations sit as *Pending*
until an administrator approves them.

For a presentation, give people the URL and one demo account. To let somebody
explore as an administrator, give them `admin@shilpgreens.test`.

**Change the demo passwords before you share the link widely.** They are in
`seed.js` and in this repository, so anyone who finds the code can sign in as
an administrator. Sign in as admin, go to Profile → Change password, and do the
same for the other three.

---

## Running it with Docker instead

```bash
docker build -t shilp-greens .
docker run -p 3000:3000 \
  -e MONGODB_URI="mongodb+srv://…/shilp_greens" \
  -e SESSION_SECRET="$(node -e "console.log(require('crypto').randomBytes(32).toString('hex'))")" \
  -e SEED_ON_START=true \
  shilp-greens
```

---

## If something goes wrong

| What you see | What it means |
|---|---|
| `store` is `file` in `/api/health` | `MONGODB_URI` never reached the app. Check the environment variable name and that there is no trailing space. |
| `SESSION_SECRET is unset or still the placeholder. Refusing to start.` | Working as intended. Set a real one. |
| `MongoServerError: bad auth` | Wrong password, or an unencoded special character in it. |
| Connection times out at startup | Network Access in Atlas does not include `0.0.0.0/0`. |
| Signs you out on every page | `trust proxy` or the secure cookie. Confirm `NODE_ENV=production` is set — the app needs it to trust the platform's proxy. |
| Everything is empty after deploy | `SEED_ON_START` was not `true` on the first boot. Set it, restart once, set it back to `false`. |
| Build fails on `npm ci` | `package-lock.json` is missing from the repository. Commit it. |
