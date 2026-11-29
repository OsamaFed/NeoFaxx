# NeoFax

Calorie and meal tracker with label scanning, recipes, goals and an
English/Arabic (RTL) interface.

The repository is an npm workspace monorepo with two independent deployable apps.
Each app keeps its own lockfile and runtime configuration.

| Directory | What it is | Dev port |
| --- | --- | --- |
| `apps/frontend/` | Next.js App Router frontend (React 19, Tailwind 4, Base UI) | **5000** |
| `apps/backend/` | Express 5 API (ESM, pg-promise, PostgreSQL) | **8080** |

## Requirements

- **Node.js 24** (uses the built-in test runner and TypeScript type stripping)
- **PostgreSQL 16+**
- npm 10+

## Setup

```bash
git clone <repo-url> NeoFaxFullStack
cd NeoFaxFullStack

# Install all workspace dependencies
npm ci

# Create the database (any name works)
createdb neofax
```

### Environment files

Copy the committed templates and fill them in:

```bash
cp apps/backend/.env.example apps/backend/.env
cp apps/frontend/.env.example apps/frontend/.env.local
```

`apps/backend/.env` requires `DATABASE_URL`, `JWT_SECRET` and `JWT_REFRESH_SECRET`; the
two JWT secrets must be different or the server refuses to start. Set
`TOKEN_REPLAY_ENCRYPTION_KEY` as well — it encrypts refresh tokens at rest.
Optional Google Sign-In and label-scanning keys are documented inline in the
example file.

`apps/frontend/.env.local` requires `API_URL` (backend origin **without** `/api`).
Session cookies are always `secure`, so use `localhost` or an HTTPS preview;
a plain-HTTP remote hostname will not keep a session.

### Database migrations

Schema changes live in `apps/backend/db/migrations/` and are applied by a small runner:

```bash
npm run db:migrate
```

The runner records applied files in a `schema_migrations` table, takes an
advisory lock so concurrent deploys cannot race, and is safe to re-run. It is
deliberately **not** executed at server startup: the API binds its port before
the database is reachable, so migrations stay an explicit deploy step.

### Run

Three terminals, or two plus your usual tooling:

```bash
# Runs both apps in one terminal
npm run dev

# Or run them separately
npm run dev:backend
npm run dev:frontend
```

Open <http://localhost:5000>. The API exposes `GET /health` for liveness.

## Checks

Run these from the directory shown; each project owns its scripts.

| Directory | Command | What it checks |
| --- | --- | --- |
| Root | `npm run db:migrate` | Apply migrations against the configured database |
| Root | `npm run test:backend` | Backend unit tests |
| Backend app | `npm run test:integration` | Integration tests against a disposable `TEST_DATABASE_URL` |
| Root | `npm run test:frontend` | Frontend logic tests |
| Root | `npm run lint` | ESLint |
| Frontend app | `npx next typegen && npx tsc --noEmit` | Route types, then TypeScript |
| Root | `npm run build` | Production build |

GitHub Actions runs backend unit tests, the migration smoke test plus
integration tests against a Postgres 16 service, and the frontend
lint/typecheck/test/build set on every push and pull request
(`.github/workflows/ci.yml`). Playwright specs (`apps/frontend/e2e/`) are available via
`npm run test:e2e` but are not part of CI.

Dynamic pages use a 180-second browser page cache; identical active bottom-nav
taps are no-ops. Date changes, local midnight, successful writes and auth changes
invalidate affected cached views. API reads remain `no-store`. Measurements and
the remaining freshness tradeoffs are documented in `CACHE_REVIEW.md`.

For browser tests, install Chromium with `npx playwright install chromium`, run
both servers against a disposable database, and set `PW_BASE_URL` and
`PW_API_URL` if they differ from ports 5000 and 8080. The navigation-cache spec
must run against `next build && next start`, not `next dev`, and needs a
disposable account in `PW_CACHE_EMAIL`. Repeated authentication across specs can
exhaust the login rate limit; local production builds also lack Vercel's
analytics script endpoints, which the recipe spec's strict console-error
assertion reports. The restored browser suite therefore is not yet a reliable CI
gate.

## How the pieces connect

- Browser → Next.js server action (`apps/frontend/actions/`) → server-only
  `apps/frontend/lib/server/api.ts` → Express route → controller → service →
  repository → PostgreSQL.
- `fetchApi()` takes paths such as `/meals`; it appends `/api` itself.
- The access token is held in an httpOnly cookie; `apps/frontend/proxy.ts` performs
  refresh during render-time navigation, while `apps/frontend/lib/server/api.ts` retries an
  action once on 401.
- Meal dates are calendar strings (`YYYY-MM-DD`). PostgreSQL `DATE` is parsed
  as a string, and the client's day comes from the `ClientDate` cookie — do not
  derive it with UTC slicing.
- Copy lives in `apps/frontend/lib/i18n/dictionary/`: add every key to both `en.ts`
  and `ar.ts` (a test checks key parity). Arabic switches the document to RTL.

## Frontend folder map and rules

| Path | Purpose |
| --- | --- |
| `app/` | App Router routes, layouts and route handlers |
| `actions/` | Server actions; the client's bridge to server modules |
| `components/ui/` | Shared UI primitives and motion helpers |
| `components/meals/scan/` | Barcode and nutrition-label scanning UI |
| `lib/server/` | Server-only sessions, cookies, API client and action helpers |
| `lib/nutrition/` | Pure calculations (also mirrored by the backend) |
| `lib/i18n/dictionary/` | `en.ts`, `ar.ts` and the `index.ts` public facade |
| `lib/date/`, `lib/validation/`, `lib/hooks/` | Date helpers, validation and client hooks |
| `test/`, `e2e/` | Node logic tests and Playwright specs |

- `lib/server` is server-only: never import it from a `"use client"` file. Call it
  through `actions/` instead.
- Copy lives in `lib/i18n/dictionary`; add keys to `en.ts` and `ar.ts` together.
- `lib/nutrition` must stay pure (no server-only imports) because the backend mirrors it.

## Label scanning

Scanning is configured in `apps/backend/src/services/scanProvider.js`. `SCAN_CHAIN`
controls the failover order and `SCAN_PROVIDER` pins one provider. The default
chain uses the free TokenHarbor path first and can fall back to a **paid**
OpenRouter call; check that before enabling scanning in production.

## Further reading

- `AGENTS.md` — repository conventions and wiring traps
- `apps/frontend/CONTACT_SETUP.md` — contact form / Web3Forms setup
- `.opencode/AI_KITCHEN.md` — agent routing used for larger changes
