@../AGENTS.md

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Frontend structure

- Folder map: `app/` routes, `actions/` server actions, `components/ui/` shared UI,
  `components/meals/scan/` scanners, `lib/server/`, `lib/nutrition/`,
  `lib/i18n/dictionary/`, `lib/date/`, `lib/validation/`, `lib/hooks/`, plus
  `test/` and `e2e/`.
- `lib/server` is server-only: never import it from a `"use client"` file; call
  it through `actions/`.
- Copy lives in `lib/i18n/dictionary`; add keys to `en.ts` and `ar.ts` together.
- `lib/nutrition` must stay pure (no server-only imports) because the backend mirrors it.

