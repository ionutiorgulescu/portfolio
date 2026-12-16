# Portfolio Tracker

A personal investment portfolio tracker for **stocks, ETFs, Bucharest Stock Exchange (BVB) shares and crypto**, across multiple portfolios and currencies (USD, EUR, RON). I use it every day to track my own investments. It's installable as a PWA on phone and desktop.

## Features

- **Multiple portfolios** with buy / sell / sell-all transactions and Excel (`.xlsx`) import
- **Dashboard**: total value, gains, and portfolio composition by asset class (Stocks, ETF, BVB, Crypto), with group gains for the selected chart range
- **Performance**: portfolio value over time, with selectable intervals
- **Multi-currency**: ETF gains shown in each ETF's own currency, ETF totals in EUR, and a monthly goal converted to USD
- **Monthly investment goal**: progress tracker with monthly bars broken down by category
- **Plan**: investment plan setup
- **Markets & ticker details**: ticker search, price charts, fundamentals and company logos (including BVB)
- **Privacy mode**: hide portfolio values behind a PIN (a screen-privacy feature, not access control)
- Dark mode, pull-to-refresh, offline-capable PWA

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React 19, TypeScript, Vite, MUI 7 (+ X Data Grid), Tailwind 4, TanStack Query, React Router 7, React Hook Form + Zod, Recharts, vite-plugin-pwa |
| API | Node, [Hono](https://hono.dev), Drizzle ORM, SQLite (better-sqlite3), bcrypt, Nodemailer |
| Market data | Supabase Edge Functions + Postgres (price-history cache, batch RPC, logo cache + Storage) |
| CI/CD | GitHub Actions → Supabase migrations, frontend via FTP, API via SSH/rsync to an Oracle Cloud VM (systemd) |

## Architecture

```
            ┌──────────────────────────────┐
            │  React SPA / PWA (Vite)      │
            │  TanStack Query hooks        │
            └───────┬───────────────┬──────┘
   cookies (auth)   │               │  market data
                    ▼               ▼
   ┌────────────────────────┐   ┌──────────────────────────────┐
   │ Hono API (OCI VM)      │   │ Supabase                     │
   │ auth, portfolios,      │   │ Edge Functions:              │
   │ positions              │   │  fetch-stock-history         │
   │ Drizzle + SQLite       │   │  fetch-ticker-fundamentals   │
   └────────────────────────┘   │  search-tickers, get-quotas  │
                                │  get-stock-logos             │
                                │ Postgres caches + Storage    │
                                └──────────────────────────────┘
```

- **User data** (users, portfolios, positions, refresh tokens, email verification codes) lives in SQLite, behind the Hono API in [`server/`](server/).
- **Market data** (prices, history, fundamentals, logos) comes from Supabase Edge Functions in [`supabase/functions/`](supabase/functions/), which cache results in Postgres.
- `VITE_BACKEND` switches the frontend between the Hono API (`hono`) and the original Supabase-only backend (`supabase`).

### Auth

The API runs its own auth: email + password (bcrypt, 12 rounds), a short-lived access token plus a 30-day refresh token in **signed, httpOnly, SameSite=Lax cookies**, email-verified sign-up with HMAC-stored 6-digit codes, and per-IP rate limits on login and registration. Registration is off unless `ALLOW_REGISTRATION=true`. See [`server/README.md`](server/README.md) for the details.

## Project structure

```
src/
  pages/        Dashboard, Transactions, PortfolioPerformance, Markets, Goal, Plan, TickerDetails
  components/   Tables, charts, forms, modals (GoalTracker/, Market/, Plan/, TickerDetails/)
  hooks/        Data hooks (usePositions, usePortfolioPerformance, useMonthlyGoal, ...)
  contexts/     Active portfolio, values visibility, pull-to-refresh
  schemas/      Zod validation
  utils/        xlsx import, quote price resolution, BVB helpers
server/         Hono API, Drizzle schema + migrations, scripts (users, DB pull/import)
supabase/       Edge Functions, Postgres migrations, config
.github/        Deploy workflow
```

## Getting started

Requirements: Node 22, Yarn 1, and the [Supabase CLI](https://supabase.com/docs/guides/cli) if you want to run the market-data functions locally.

**1. Frontend**

```sh
yarn install
cp .env.example .env      # fill in Supabase URL/key; set VITE_BACKEND=hono to use the API
yarn dev                  # http://localhost:3000
```

**2. API**

```sh
cd server
yarn install
cp .env.example .env      # set SESSION_SECRET and PORT=3030 (matches VITE_API_URL)
yarn db:migrate
yarn user:create you@example.com   # password is prompted, never stored in .env
yarn dev
```

**3. Market data (optional, local)**

```sh
supabase start
supabase functions serve  # needs FMP_API_KEY in supabase/functions/.env for logos
```

### Scripts

| Command | What it does |
|---|---|
| `yarn dev` / `yarn build` / `yarn lint` | Frontend dev server, type-check + production build, ESLint |
| `yarn --cwd server dev` | API with hot reload |
| `yarn --cwd server db:generate` / `db:migrate` | Create / apply Drizzle migrations |
| `yarn --cwd server db:pull` | Safely copy the production SQLite DB locally (backup API + integrity check) |
| `yarn --cwd server import:supabase <email>` | Import one user's portfolios from Supabase into SQLite |
| `yarn --cwd server user:create` / `user:password` | Manage users (password change revokes refresh tokens) |

## Deployment

Every push to `main` runs [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml):

1. **API**: rsyncs `server/` to the VM (never `.env` or DB files), installs dependencies, **snapshots the SQLite DB** (the 10 newest backups are kept), runs migrations, restarts the `portfolio-api` systemd service, and **waits for `/health`**. If the API isn't healthy, the deploy fails.
2. **Web** (only after the API is healthy): applies Supabase migrations, builds the frontend, and uploads `dist/` over FTP.

All secrets come from GitHub Actions secrets. None are committed.

## Roadmap

- Unit tests (Vitest) for portfolio math (performance, FX conversion, goals) and API auth, run in CI before deploy
- Dividends and fees; realized vs. unrealized gains; tax report export
- Persistent rate limiting
- Price alerts via PWA notifications
