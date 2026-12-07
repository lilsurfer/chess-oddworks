# Teacher Chess Championship (`chess.oddworks.fun`)

A Chess.com-themed 8-player Double Elimination simulated teacher chess tournament built with **React + TypeScript + Vite + Tailwind CSS**, **Stockfish 18 WASM** (client-side Web Worker), **Cloudflare Pages Functions**, and **Cloudflare D1 (SQLite)**.

---

## Architecture Highlights

- **Frontend:** React 18, TypeScript, Tailwind CSS v4, `chess.js`, Neo-style SVG chess pieces, Chess.com dark-mode palette (`#302E2B`, `#262421`, `#21201D`, `#81B64C`), vertical eval bar, move classification badges (`!!`, `!`, `★`, `✓`, `●`, Book, `?!`, `?`, `??`, Miss), evaluation graph, and Web Audio API chess sound effects.
- **Bot Simulation & ELO Calibration Engine:** Runs inside a client-side Web Worker using single-threaded `stockfish-18-lite-single` WASM (`public/engine/stockfish.js` + `stockfish.wasm`), avoiding Cloudflare Worker CPU limits and requiring no COOP/COEP headers.
  - **Sub-1320 ELO Layer:** `MultiPV 10` shallow-depth probabilistic selector for realistic 700 / 1150 ELO mistakes and tactical oversights.
  - **1320–2850 ELO Layer:** `UCI_LimitStrength` + `UCI_Elo` (with full Super-GM strength at 2850).
  - **Auto-Tiebreaks:** Drawn games automatically generate color-swapped tiebreak games until a decisive winner emerges.
  - **Post-Game Analysis:** Centipawn/mate evaluation per ply, Chess.com-style Win% & Accuracy %, move classification, ECO opening detection, and simulated 10+0 Rapid clock times.
- **Globally Synced Spoiler-Free Live Broadcast:** Cloudflare Pages Functions track `broadcast_started_at` and `move_interval_ms`, strictly redacting future plies, results, accuracy, and bracket winners until the final move has aired.
- **Fan Voting & Predictor Leaderboard:** Server-side voter lock once a match starts, salted SHA-256 voter deduplication (`UNIQUE(match_id, voter_hash)`), and global Best Predictors standings.

---

## Local Development

### 1. Install Dependencies
```bash
npm install
```
*(The `postinstall` script automatically copies `stockfish-18-lite-single.js` and `.wasm` into `public/engine/`.)*

### 2. Configure Local Secrets
Copy `.dev.vars.example` to `.dev.vars`:
```bash
cp .dev.vars.example .dev.vars
```
Set a strong random `ADMIN_SESSION_SECRET` in `.dev.vars`.

### 3. Initialize Local D1 Database
```bash
npm run db:init:local
```

### 4. Build & Run Full-Stack Locally (Frontend + Pages Functions + D1)
```bash
npm run build
npx wrangler pages dev dist --port=8788
```
Open `http://127.0.0.1:8788` in your browser.

For fast frontend HMR during UI edits (while `wrangler pages dev` runs on port `8788` for `/api/*`):
```bash
npm run dev
```

---

## Production Deployment (`lilsurfer` -> Cloudflare Pages -> `chess.oddworks.fun`)

### Step 1: Create the Cloudflare D1 Database & Apply Schema
Log in to Wrangler:
```bash
npx wrangler login
```

Create the production D1 database:
```bash
npx wrangler d1 create chess-oddworks-db
```

Copy the returned `database_id` into `wrangler.toml`:
```toml
[[d1_databases]]
binding = "DB"
database_name = "chess-oddworks-db"
database_id = "<YOUR_D1_DATABASE_ID>"
```

Apply `schema.sql` to the remote D1 database:
```bash
npm run db:init:remote
```

### Step 2: Push Repository to GitHub (`lilsurfer`)
Create an empty repository named `chess-oddworks` under `https://github.com/lilsurfer`, then run:
```bash
git init
git add .
git commit -m "Initial commit: Teacher Chess Championship"
git branch -M main
git remote add origin https://github.com/lilsurfer/chess-oddworks.git
git push -u origin main
```

### Step 3: Connect to Cloudflare Pages
1. Open the **Cloudflare Dashboard** -> **Workers & Pages** -> **Create** -> **Pages** -> **Connect to Git**.
2. Select `lilsurfer/chess-oddworks`.
3. Configure build settings:
   - **Framework preset:** `Vite` (or `None`)
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
4. Deploy the initial build.

### Step 4: Bind D1 & Set Environment Secret
In your Cloudflare Pages project (**Settings**):
1. **Functions -> D1 database bindings (Production & Preview):**
   - Variable name: `DB`
   - D1 database: `chess-oddworks-db`
2. **Environment variables (Production):**
   - Add **encrypted secret** `ADMIN_SESSION_SECRET` (generate with `openssl rand -hex 32`).
3. Trigger a **Retry deployment** (or push a commit) so the bindings and secret take effect.

### Step 5: Bind Custom Domain (`chess.oddworks.fun`)
1. In your Cloudflare Pages project, open **Custom domains** -> **Set up a custom domain**.
2. Enter `chess.oddworks.fun` and follow the prompt to automatically create the `CNAME` record in the `oddworks.fun` Cloudflare DNS zone.
3. Wait for SSL/TLS certificate issuance (usually under 2 minutes), then visit `https://chess.oddworks.fun`.

---

## Verification Commands
```bash
npm run typecheck
npm run build
```
