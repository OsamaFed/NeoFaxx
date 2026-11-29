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

- Server actions in `actions/` call the server-only `lib/api.ts`, which attaches
  the cookie-held bearer token and retries once on 401.
- New pages under `app/(app)/` must call `requireGoals()` themselves; the
  layout only checks authentication.
- User-facing strings go in `lib/i18n/dictionary.ts` for both locales.
- `../../AGENTS.md` documents the wiring and the regression traps in detail.

This project uses the Next.js App Router with React 19, Tailwind CSS 4 and
Base UI (not Radix) — read the relevant guide in `node_modules/next/dist/docs/`
before changing framework-level code.
