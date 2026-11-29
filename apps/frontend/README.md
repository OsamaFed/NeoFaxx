# NeoFax frontend (`apps/frontend`)

Next.js App Router app for NeoFax. Setup, environment variables and the full
list of commands live in the [root README](../../README.md); this file only covers
project-specific notes.

## Commands

```bash
npm ci            # install
npm run dev       # http://localhost:5000
npm run lint
npx next typegen && npx tsc --noEmit
npm run build
```

`npm run dev` uses port **5000**, not the default 3000.

## Configuration

Copy `.env.example` to `.env.local`. `API_URL` must be the backend origin
**without** `/api` (for example `http://localhost:8080`).

## Conventions

- Server actions in `actions/` call the server-only `lib/server/api.ts`, which
  attaches the cookie-held bearer token and retries once on 401.
- Never import `lib/server/` from a `"use client"` file; call it through `actions/`.
- New pages under `app/(app)/` must call `requireGoals()` themselves; the
  layout only checks authentication.
- Copy lives in `lib/i18n/dictionary/` (`en.ts`, `ar.ts`, `index.ts` facade); add
  keys to `en.ts` and `ar.ts` together.
- `lib/nutrition/` stays pure (no server-only imports) because the backend mirrors it.
- Folder map: `app/` routes, `actions/` server actions, `components/ui/` shared UI,
  `components/meals/scan/` scanners, `lib/` server, nutrition, i18n, date,
  validation and hooks helpers, `test/` logic tests, `e2e/` Playwright specs.
- `../../AGENTS.md` documents the wiring and the regression traps in detail.

This project uses the Next.js App Router with React 19, Tailwind CSS 4 and
Base UI (not Radix) — read the relevant guide in `node_modules/next/dist/docs/`
before changing framework-level code.
