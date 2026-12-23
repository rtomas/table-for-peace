# Table for Peace — Backgammon

A real-time multiplayer backgammon game that matches players from different countries.

---

## Architecture

- **Static frontend** (`index.html`, `src/`, `styles/`, `assets/`) — copied to `public/` by `build.js`.
- **API** (`api/*.js`) — Vercel Functions that talk to **Neon** Postgres via `@neondatabase/serverless`.
  - `POST /api/auth` — anonymous sign-in; returns a signed `{ id, token }` kept in localStorage.
  - `POST /api/lobby` — matchmaking; the waiting client re-calls it every ~1.5s. `DELETE` leaves.
  - `GET /api/game?id=` — game snapshot + presence heartbeat, polled ~1/s. `POST` for move / complete / abandon / react.
- **Realtime** is done by polling (turn-based, so ~1s latency is fine). Presence = "opponent polled within 6s".

---

## Deploy

### 1. Create the Neon database

Easiest: in your Vercel project go to **Storage → Create Database → Neon** (Marketplace).
This creates the database and sets `DATABASE_URL` in the project's environment variables.

(Or create a project at [neon.tech](https://neon.tech) and add its pooled connection string as `DATABASE_URL` yourself.)

### 2. Create the schema

In the Neon Console go to **SQL Editor**, paste `schema.sql` and run it — or:

```bash
psql "$DATABASE_URL" -f schema.sql
```

The script is idempotent; re-run it after schema changes.

### 3. Set environment variables in Vercel

| Variable | Value |
|---|---|
| `DATABASE_URL` | Neon connection string (set automatically by the integration) |
| `AUTH_SECRET` | random string, 32+ chars — e.g. `openssl rand -base64 32` |

Changing `AUTH_SECRET` invalidates existing anonymous identities (clients get a new one automatically).

### 4. Deploy

Push to GitHub and import the repo in Vercel (no framework preset needed — `vercel.json` sets everything), or run `npx vercel`.

---

## Local development

```bash
pnpm install
npx vercel link          # once
npx vercel env pull      # writes DATABASE_URL + AUTH_SECRET to .env.local
pnpm dev                 # vercel dev: static site + /api functions
```

Open the printed URL in two browser tabs (or two browsers) to test multiplayer locally.

---

## Project structure

```
├── index.html          # Single-page app shell
├── schema.sql          # Neon/Postgres schema + matchmaking function
├── build.js            # Copies static files to public/ for Vercel
├── api/                # Vercel Functions (Neon access, auth)
│   ├── auth.js
│   ├── lobby.js
│   ├── game.js
│   └── _lib/           # db + token helpers (not routes)
├── src/
│   ├── main.js         # App entry: screens, auth, matchmaking, game loop
│   ├── net/            # Client API layer: auth, matchmaking, game polling, presence
│   ├── game/
│   │   └── backgammon.js   # Pure game logic (moves, rules, win detection)
│   ├── renderer/       # Canvas rendering
│   └── ui/
│       └── reactions.js    # Emoji reactions + peace mechanic
└── styles/
    └── main.css
```
