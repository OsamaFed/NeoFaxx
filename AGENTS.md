# NeoFax agent notes

## Repository layout

- `frontend/`: Next.js App Router frontend.
- `backend/`: Express 5 API and PostgreSQL migrations.
- `package.json`: root npm workspace scripts.
- `.github/workflows/ci.yml`: backend and frontend CI.

Install dependencies once from the repository root:

```bash
npm ci
```

## Commands

| Task | Command |
| --- | --- |
| Run frontend and backend | `npm run dev` |
| Frontend only | `npm run dev:frontend` |
| Backend only | `npm run dev:backend` |
| Apply migrations | `npm run db:migrate` |
| Backend unit tests | `npm run test:backend` |
| Backend integration tests | `npm run test:integration --workspace=backend` |
| Frontend unit tests | `npm run test:frontend` |
| Frontend lint | `npm run lint` |
| Frontend typecheck | `cd frontend && npx next typegen && npx tsc --noEmit` |
| Production build | `npm run build` |
| Frontend E2E tests | `npm run test:e2e --workspace=frontend` |

## Configuration

- Backend dotenv loading is relative to `backend/`. The app can be started
  through `npm run dev:backend` from the root.
- `backend/.env` requires `DATABASE_URL`, `JWT_SECRET`, a different
  `JWT_REFRESH_SECRET`, and `TOKEN_REPLAY_ENCRYPTION_KEY`.
- `frontend/.env.local` requires `API_URL` without the `/api` suffix.
- Schema changes live in `backend/db/migrations/`.
- Backend unit tests live in `backend/test/*.test.js`.
- Frontend logic tests live in `frontend/test/*.test.ts`.
- Playwright specs live in `frontend/e2e/`.

## Wiring and regression traps

- Frontend API traffic normally flows through `frontend/actions/` to
  `frontend/lib/server/api.ts`, then to `backend/index.js`.
- `fetchApi()` takes paths such as `/meals`, not `/api/meals`.
- Render-time token refresh belongs in `frontend/proxy.ts`, not Server Components.
- New pages under `frontend/app/(app)/` must call `requireGoals()` themselves.
- Frontend API reads use `no-store`; the backend owns the per-user read cache.
- Meal dates are calendar strings (`YYYY-MM-DD`). Use existing date helpers and
  the `ClientDate` cookie flow rather than UTC slicing.
- English/Arabic copy lives in `frontend/lib/i18n/dictionary/` (`en.ts`, `ar.ts`,
  `index.ts`). Add keys to `en.ts` and `ar.ts` together.
- shadcn is configured as `base-nova`, using `@base-ui/react`, not Radix.
- Nutrition scanning configuration is in
  `backend/src/services/scanProvider.js`.
- The contact form setup is documented in `frontend/CONTACT_SETUP.md`.

## Frontend folder map and boundaries

| Path (under `frontend/`) | Purpose |
| --- | --- |
| `app/` | App Router routes, layouts and route handlers |
| `actions/` | Server actions; the client's bridge to server modules |
| `components/ui/` | Shared UI primitives and motion helpers |
| `components/meals/scan/` | Barcode and nutrition-label scanning UI |
| `lib/server/` | Server-only sessions, cookies, API client and action helpers |
| `lib/nutrition/` | Pure calculations (mirrored by the backend) |
| `lib/i18n/dictionary/` | `en.ts`, `ar.ts` and the `index.ts` public facade |
| `lib/date/`, `lib/validation/`, `lib/hooks/` | Date helpers, validation and client hooks |
| `test/`, `e2e/` | Node logic tests and Playwright specs |

- `lib/server` is server-only: never import it from a `"use client"` file; use
  `actions/` instead. `proxy.ts` may import the pure token/cookie helpers there.
- Copy lives in `lib/i18n/dictionary`; add keys to `en.ts` and `ar.ts` together.
- `lib/nutrition` must stay pure (no server-only imports) because the backend mirrors it.

## Frontend tooling

Before frontend code changes, follow `frontend/CLAUDE.md` and read the
relevant installed Next.js guide in `frontend/node_modules/next/dist/docs/`.
The managed rules block is restored by `next dev`; do not remove it.

## Repository practices

- Verify changes with the smallest relevant unit/test command, plus lint or
  typecheck/build for frontend changes.
- Keep unrelated work unchanged.
- Dependency trees are untracked; do not commit `node_modules`.
- Do not commit or push unless the user explicitly requests it.
