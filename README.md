# Delivery Management Console

[![CI](https://github.com/HarshalWaindeshkar/delivery-management-console/actions/workflows/ci.yml/badge.svg)](https://github.com/HarshalWaindeshkar/delivery-management-console/actions/workflows/ci.yml)

Admin panel for a food / grocery delivery operation (think the ops team at Swiggy or Zomato).
Admins create and accept orders → the **server** auto-assigns the nearest free rider → riders **move on the server** (store, then customer) → status changes to `picked_up` and `delivered` by itself. Everything is shown live on a dashboard and a map.

> Built for the BeRAM Full-Stack Developer assignment (Round 2).

| | |
|---|---|
| **Live app (frontend)** | [delivery-management-console-seven.vercel.app](https://delivery-management-console-seven.vercel.app) |
| **Backend API** | [delivery-console-api-2j2h.onrender.com](https://delivery-console-api-2j2h.onrender.com) |
| **API health check** | [delivery-console-api-2j2h.onrender.com/health](https://delivery-console-api-2j2h.onrender.com/health) |
| **Demo video** | Not published |

## Demo logins

These credentials are public and shared by anyone using the demo. Do not enter personal, customer, or otherwise sensitive information. For a real deployment, replace or remove the seeded demo accounts and disable `SEED_IF_EMPTY` after initial setup.

| Role | Email | Password |
|---|---|---|
| Admin | `admin@beram.com` | `Admin@123` |
| Rider | `rider1@beram.com` (… up to `rider10@beram.com`) | `Rider@123` |

## Features

- **Auth & roles** – JWT + bcrypt. Admin and Rider roles, enforced by middleware on every API (not just hidden in the UI).
- **Orders** – create (validated), list, search, filter, paginate, details with map and timeline.
- **Status lifecycle** – `placed → accepted → rider_assigned → picked_up → delivered`; no skipping; `cancelled` only from `placed`/`accepted`.
- **Auto-assign** – on accept, nearest rider (Haversine) with fewer than 2 active orders.
- **Rider limit** – max 2 active orders, guarded in 3 layers (see below).
- **Auto-cancel** – a backend job cancels orders left `placed` for 120 s.
- **Server-side movement** – a backend simulation engine moves riders every second and flips status on arrival.
- **Live admin dashboard** – stats, status chart, 7-day activity, rider availability, status board (kanban) + table, accept / cancel buttons, live map; **Rider page** for riders' own orders.
- **Realtime** – Socket.IO (JWT-authenticated). If the socket is down the UI falls back to polling automatically (the header shows *Live* / *Polling*).
- **Bonus** – analytics (avg delivery time, orders per rider, cancel rate), mobile-friendly layout, Docker Compose, GitHub Actions running the tests.

## Tech stack

React 18 + Vite + Tailwind · React Router · Axios · Recharts · React-Leaflet / OpenStreetMap (no API key) · Node 22 + Express · PostgreSQL + Prisma · Socket.IO · zod validation · bcryptjs · JWT.

```
delivery-management-console/
├─ backend/
│  ├─ prisma/            schema.prisma, migrations/, seed.js
│  ├─ src/
│  │  ├─ config/         env + Prisma client
│  │  ├─ routes/ controllers/ middleware/   (auth, role checks, validation, errors)
│  │  ├─ services/       orderTransitions · assignmentService · orderService · movementService · riderService · dashboardService
│  │  ├─ jobs/           background loops (auto-cancel, dispatcher, movement)
│  │  └─ realtime/       Socket.IO
│  └─ tests/             28 tests (node:test + supertest)
├─ frontend/src/         pages · components · layouts · context · hooks · services
├─ docker-compose.yml · render.yaml · .github/workflows/ci.yml
```

## How the business rules work (read this before an interview)

**1. Status machine** – `backend/src/utils/orderStatus.js` holds the *only* transition table. Every status change in the whole backend goes through `transitionOrder()` (`services/orderTransitions.js`), which (a) checks the table and (b) runs `UPDATE … WHERE id = ? AND status = <status I read>`. If two requests race (accept vs cancel vs auto-cancel), exactly one wins; the other gets `409`. The frontend only *mirrors* these rules to grey out buttons.

**2. Auto-assignment** – `acceptOrder()` runs one DB transaction:
take a Postgres **advisory lock** → `placed → accepted` → load riders + their active-order counts → drop riders with ≥ 2 → sort the rest by Haversine distance rider→store → `accepted → rider_assigned` with that rider. The lock serialises assignments across requests *and* server instances.
*No rider free?* The order stays `accepted` (a valid state), the API returns `409 NO_RIDER_AVAILABLE` with a clear message, and a **dispatcher job** assigns it as soon as a rider frees up.

**3. The 2-order limit has three layers:** (a) the assignment query excludes riders at 2, (b) the advisory lock stops concurrent accepts from both seeing "1 order", (c) a **database trigger** rejects a 3rd active order even if some other code path forgets. There is a test firing 6 simultaneous accepts at one rider → exactly 2 succeed.

**4. Auto-cancel** – `jobs/index.js` runs `autoCancelStaleOrders()` every 2 s: `placed` orders older than `AUTO_CANCEL_SECONDS` (120) → `cancelled` (`cancelReason = auto_timeout`) through the same compare-and-swap, so a manually cancelled/accepted order is never touched again. It runs inside the server process; no browser needed. (The countdown you see in the UI is display only.)

**5. Rider movement** – `services/movementService.js`, one tick per `MOVEMENT_INTERVAL_MS`. For each rider with active orders it picks the *current* order — an already picked-up order first, otherwise the oldest assigned one (**sequential strategy**: finish order A completely before starting order B, so a rider never has two competing destinations). Target = store while `rider_assigned`, customer while `picked_up`. The rider steps `RIDER_SPEED_MPS × interval` metres toward the target; the new coordinates are saved to `RiderLocation`; on arrival the status flips (`picked_up` / `delivered`) **in the same transaction**. Positions are pushed over Socket.IO; the browser only draws what it receives.
Loops are self-scheduling (`setTimeout` after the previous run ends) so ticks never overlap.

## Database

`User(id, name, email, password[bcrypt], role, createdAt)` · `Store(id, name, address, latitude, longitude)` · `Order(id, customerName, storeId, riderId?, customerLatitude/Longitude, amount, status, cancelReason?, createdAt, acceptedAt, assignedAt, pickedUpAt, deliveredAt, cancelledAt)` · `RiderLocation(id, riderId unique, latitude, longitude, updatedAt)`.
Extras beyond the brief: `assignedAt`, `cancelReason`. Indexes on `(status, createdAt)`, `(riderId, status)`, `createdAt`; `CHECK` constraints on amount > 0 and coordinate ranges; foreign keys; the rider-limit trigger. See `backend/prisma/migrations/0001_init/migration.sql`.

## API

All responses: `{ "success": true, "data": … }` or `{ "success": false, "error": { "code", "message", "details?" } }`. Everything except login needs `Authorization: Bearer <token>`.

| Method & path | Who | Purpose |
|---|---|---|
| `POST /api/auth/login` | public | email + password → `{ token, user }` |
| `GET /api/auth/me` | any | current user |
| `GET /api/orders?status=&search=&page=&limit=` | admin | list / search / filter |
| `GET /api/orders/board` | admin | orders grouped by status (kanban) |
| `POST /api/orders` | admin | create `{customerName, storeId, customerLatitude, customerLongitude, amount}` |
| `GET /api/orders/:id` | admin; rider only if it is theirs | order details |
| `PATCH /api/orders/:id/accept` | admin | accept + auto-assign (`409 NO_RIDER_AVAILABLE` if nobody free) |
| `PATCH /api/orders/:id/cancel` | admin | cancel (`409` unless placed/accepted) |
| `GET /api/riders` · `GET /api/riders/locations` | admin | riders with availability / live positions |
| `GET /api/riders/:id` · `GET /api/riders/:id/orders?active=true` | admin | rider details / their orders |
| `GET /api/rider/my-profile` · `GET /api/rider/my-orders` | rider | own data only |
| `GET /api/dashboard/stats` · `/analytics` · `/config` | admin | dashboard data |
| `GET /api/stores` | admin | stores for the order form |
| `GET /health` | public | health check |

Socket.IO events (JWT in the handshake): `order:updated` (admins + the order's rider), `riders:locations` (admins; riders get only their own).

## Run locally

Prerequisites: Node 20+ and PostgreSQL 14+ (or Docker, see below).

```bash
# 1. database
createdb delivery_console          # and createdb delivery_console_test for the tests

# 2. backend
cd backend
cp .env.example .env               # edit DATABASE_URL / TEST_DATABASE_URL / JWT_SECRET
npm install
npx prisma migrate deploy          # create tables (+ rider-limit trigger)
npm run seed                       # 1 admin, 10 riders, 5 stores, 200 orders (safe to re-run: it resets the data)
npm run dev                        # http://localhost:4000

# 3. frontend (new terminal)
cd frontend
cp .env.example .env               # VITE_API_URL=http://localhost:4000
npm install
npm run dev                        # http://localhost:5173
```

Seed note: the 18 seeded `placed` orders are created "now", so — by the 120 s rule — they auto-cancel two minutes after the server starts. Create fresh orders for a demo, or re-run `npm run seed`.
Active seeded orders start moving as soon as the backend runs.

**Docker:** `docker compose up --build` → UI on http://localhost:5173, API on http://localhost:4000 (database is migrated and seeded automatically).

### Configuration (`backend/.env`)

| Variable | Default | Meaning |
|---|---|---|
| `DATABASE_URL` | – | PostgreSQL connection string |
| `JWT_SECRET` | – (required in production) | signing secret |
| `FRONTEND_URL` | `http://localhost:5173` | allowed CORS origin(s), comma separated |
| `AUTO_CANCEL_SECONDS` | `120` | unaccepted-order timeout |
| `MOVEMENT_INTERVAL_MS` | `1000` | movement tick |
| `RIDER_SPEED_MPS` | `150` | simulated speed (metres/second) – lower it for slower, more realistic riders |
| `SEED_IF_EMPTY` | `false` | seed demo data on boot when there are no users |

## Tests

```bash
cd backend
npm test        # rebuilds the TEST database from the migrations, then runs 28 tests
```
Covers: admin/rider login, bad credentials, bcrypt hashing, protected routes (missing/invalid/expired token), role checks, rider data isolation, order validation, valid & invalid status transitions, cancellation limits, nearest-rider choice, 2-order limit (sequential, concurrent and DB-trigger level), no-rider handling + later dispatch, auto-cancel after 120 s, movement in steps, automatic pickup & delivery, sequential handling of 2 orders. The same suite runs in GitHub Actions (`.github/workflows/ci.yml`).
`npm test` refuses to run unless `TEST_DATABASE_URL` is set, so it can never wipe your real database.

## Deploy (free tier)

**1. Database + API on Render**
1. Push the repo to GitHub.
2. Render → *New → Blueprint* → pick the repo (uses `render.yaml`: Postgres + web service, build = `npm install && npx prisma migrate deploy`, start = `node src/server.js`). Or create them by hand with root directory `backend`.
3. Set env vars on the web service: `FRONTEND_URL` = your Vercel URL (no trailing slash), `NODE_ENV=production`, `JWT_SECRET` (auto-generated by the blueprint), `SEED_IF_EMPTY=true` (seeds the demo data on first boot — Render's free tier has no shell).
4. Open [https://delivery-console-api-2j2h.onrender.com/health](https://delivery-console-api-2j2h.onrender.com/health) → `{"status":"ok"}`.

**2. Frontend on Vercel**
1. *Add New Project* → import the repo → **Root Directory: `frontend`**, framework Vite.
2. Env var `VITE_API_URL` = `https://delivery-console-api-2j2h.onrender.com` (no trailing slash, no `/api`). Deploy. (`vercel.json` already handles SPA routing.)
3. Go back to Render and make sure `FRONTEND_URL` matches the final Vercel URL (`https://delivery-management-console-seven.vercel.app`).

**Free-tier caveat – important for the demo:** Render free services sleep after ~15 min idle. The rider movement and auto-cancel jobs live in the server process, so they only run while it is awake. Open the live URL a minute before presenting, and/or ping `/health` every 5 min with a free monitor (UptimeRobot). Run a single instance only (the jobs are not leader-elected).

If you seed an external database from your laptop: `DATABASE_URL="<external url>?sslmode=require" npm run seed`.

## Screenshots

Add screenshots here after deploying (`docs/overview.png`, `docs/orders.png`, `docs/map.png`, `docs/rider.png`).

## Design decisions & limitations

- `bcryptjs` (pure JS, same bcrypt algorithm) instead of native `bcrypt`, so installs never need a compiler on the host.
- Prisma uses the Rust-free client with the `pg` driver adapter (`engineType = "client"`).
- Rider speed is deliberately fast (150 m/s) so a demo delivery takes ~1–2 minutes; set `RIDER_SPEED_MPS` lower for realism. Movement is straight-line interpolation, not road routing.
- Riders with 2 orders are served sequentially (one complete delivery, then the next).
- JWT is kept in `localStorage` for simplicity; a production system would prefer httpOnly cookies.
