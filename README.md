# Table for Peace — Backgammon

A real-time multiplayer backgammon game that matches players from different countries.

---

## Deploy in 4 steps

### 1. Create a Supabase project

1. Go to [supabase.com](https://supabase.com) and create a free account
2. Click **New project**, give it a name, choose a region, set a database password
3. Wait for the project to finish provisioning (~1 min)

### 2. Set up the database

1. In your Supabase dashboard go to **SQL Editor**
2. Paste the entire contents of `schema.sql` and click **Run**
3. Go to **Database → Replication** and enable Realtime for:
   - `game_state` — UPDATE events
   - `games` — INSERT and UPDATE events

### 3. Enable anonymous auth

1. In your Supabase dashboard go to **Authentication → Providers**
2. Find **Anonymous Sign-ins** and toggle it on

### 4. Add your Supabase credentials

Find these values in your Supabase dashboard under **Project Settings → API**:
- **Project URL** → `SUPABASE_URL`
- **anon / public** key → `SUPABASE_ANON`

Set them as environment variables in Vercel (see step below) — `src/config.js` is generated automatically at deploy time from those variables.

---

## Deploy to Vercel

### Option A — GitHub (recommended)

1. Push this repo to GitHub
2. Go to [vercel.com](https://vercel.com) and click **Add New Project**
3. Import your GitHub repository
4. Before deploying, go to **Environment Variables** and add:
   - `SUPABASE_URL` = your project URL (e.g. `https://xxxx.supabase.co`)
   - `SUPABASE_ANON_KEY` = your anon/public key
5. Click **Deploy**

Every `git push` to `main` will auto-deploy. To update credentials later: go to **Project Settings → Environment Variables** in Vercel and redeploy.

### Option B — Vercel CLI

```bash
npm i -g vercel
vercel
```

Follow the prompts. No framework preset needed.

---

## Local development

Serve the project with any static file server:

```bash
# Python
python3 -m http.server 8080

# Node
npx serve . 

# Or any other static server
```

Open `http://localhost:8080` in two browser tabs (or two different browsers) to test multiplayer locally. Both tabs will connect through Supabase.

---

## Project structure

```
├── index.html          # Single-page app shell
├── schema.sql          # Supabase database schema + RPC functions
├── src/
│   ├── config.js       # Supabase URL + anon key (edit before deploying)
│   ├── main.js         # App entry: screens, auth, matchmaking, game loop
│   ├── game/
│   │   └── backgammon.js   # Pure game logic (moves, rules, win detection)
│   ├── renderer/
│   │   └── boardLayer.js   # Canvas board rendering
│   └── ui/
│       └── reactions.js    # Emoji reactions + peace mechanic
└── styles/
    └── main.css
```
