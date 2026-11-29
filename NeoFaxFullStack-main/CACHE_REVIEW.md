# Navigation/cache investigation

## Measured behavior

Measured using Playwright against a local production Next build (`next start`),
an isolated Express instance and a disposable Postgres database. An authenticated
account had goals, no meals and the first-visit tour dismissed. Backend request
logs were counted separately from browser requests to Next. These are local
measurements, not Vercel/Render telemetry.

| Navigation | Backend API calls |
| --- | --- |
| Initial Dashboard document | 3: overview, goals, profile/auth probe |
| Dashboard → Meals | 2: day data, goals |
| Meals → Dashboard | 2: overview, goals |
| Tap already-active Dashboard | 2: overview, goals |
| Dashboard → Account | 2: profile, goals |
| Account → Dashboard | 2: overview, goals |
| Browser Back / Forward to visited pages | 0 in this run |

Four consecutive Dashboard/Meals round trips made **16 backend calls** without
any writes. Steady-state tab changes each made one browser-to-Next RSC request.
Link prefetch requests also appeared, but did not produce extra backend API calls
in this run. Initial assets and JS chunks are not API calls.

The measured switches were immediate, not timed 1–2 minutes apart. The original
zero-second dynamic page cache and uncached server fetches also explain why
waiting 1–2 minutes did not avoid refetching. These are the **before** numbers.

## Causes and scope

- `apps/frontend/next.config.ts`: `staleTimes.dynamic: 0` disables reuse of dynamic page
  segments on ordinary link navigation. Back/forward reuse and shared layouts
  behave differently, as confirmed by the installed Next guide.
- `apps/frontend/lib/api.ts`: `cache: "no-store"` prevents cross-request Next data caching.
- Dashboard and Meals each fetch their data plus `requireGoals()` → `/goals`.
- The shared app layout calls `/auth/me` initially; it was reused on ordinary
  tab switches, so it is incorrect to count that probe on every tap.
- Proxy refresh is near token expiry, not on every navigation.
- Source tracing shows the same pattern on history (goals + history), recipes
  (goals + recipe list), and recipe editing (goals + recipe detail). Goals,
  meal-add, and recipe-new pages fetch goals. These other routes were traced,
  not all separately browser-measured.
- No periodic polling was found in app components. `ClientDate` checks the day
  on focus/visibility and refreshes only when the calendar day differs.
- Several successful mutation handlers call `router.refresh()` in addition to
  Server Action path revalidation. These are candidates for a separate measured
  write-flow check; duplicate requests were not established in this experiment.

## What the backend cache saves

Per-user meal/day/overview/history/range, goals and profile data have a five-minute
process-local TTL. Writes clear the user's bucket. Barcode lookup has a shared
24-hour cache. Recipes are not cached.

A cache hit saves the corresponding data reads, **not** the HTTP request or auth
work. `authenticateToken` still reads the user/session version, and revocation
misses still query PostgreSQL. For valid non-revoked tokens, two warm API calls
therefore ordinarily mean four auth SQL reads, inferred from code rather than
SQL instrumentation. Keeping these checks current protects revoked sessions.

## Implemented changes

The navigation recommendations have now been implemented in the frontend:

- `apps/frontend/next.config.ts` sets `experimental.staleTimes.dynamic` to **180 seconds**.
  Server fetches remain `no-store`; no user/auth response is cached on the server.
- `apps/frontend/components/layout/BottomNav.tsx` suppresses a click only when the link's
  pathname exactly matches the current pathname with no query or hash. A
  highlighted parent tab or a `?date=` reset still navigates, and modified
  clicks keep their native new-tab behavior.
- `apps/frontend/components/providers/SelectedDateProvider.tsx` persists a changed
  effective date before calling `router.refresh()`, which invalidates the
  client page cache. `ClientDate.tsx` also watches for local-midnight rollover
  (including DST) and keeps the focus/visibility check coalesced.
- `apps/frontend/components/meals/MealsContent.tsx` and `MealsRangeContent.tsx` put the
  selected day in the destination URL, so the target page adopts the new date
  before the refresh. "Back to today" removes the query and refreshes stale
  views.
- Existing successful mutation revalidation and auth-cookie invalidation are
  preserved. Focused regression tests were added in `apps/frontend/test/navigationCache.test.ts`
  and `apps/frontend/e2e/navigation-cache.spec.ts`.

## Measured after

The same local production-browser harness was rerun with the changes:

| Action | Backend calls | Browser RSC/document fetch |
| --- | ---: | --- |
| First Dashboard render | 3 | 1 document |
| Warm Dashboard / Meals / Account tab switches | **0** | **0** |
| Tap already-active Dashboard | **0** | **0** |
| Previous-day selection / reset-to-today | fresh day data + goals | refreshed payloads |
| Successful meal write | fresh day/overview data | refreshed payloads |
| Successful goal write | fresh goals | refreshed payloads |

The harness verified that a meal added to yesterday and a goal increase were
visible on previously warmed Meals and Dashboard pages, that invalid/empty
writes did not call the API, and that reset-to-today did not leak the historical
meal. A separate clean-browser account-switch scenario passed with no stale
email/private data and no 429 responses. An earlier account-switch probe was
inconclusive because repeated login/read probes exhausted the local rate limit;
that was confirmed by a clean rerun.

## Remaining gaps

- The 180-second value is a freshness tradeoff: writes in another tab or device
  are not pushed into an already-visible screen. Ordinary dynamic navigation
  refreshes after expiry; visible pages are not polled.
- Back/Forward follows Next's separate cache semantics and made zero API calls
  in the original run.
- The separate `/goals` guard request remains. Reusing an existing data response
  could remove it, but would need to preserve missing-goals onboarding and
  outage handling.
- TTL expiry, server-rejected writes, meal edit/delete, and full cross-device
  concurrency were not exhaustively exercised. The midnight scenario is covered
  by the new Playwright spec with a mocked clock, not a real device clock change.
- Redis would improve cross-instance backend cache coherence, but it would not
  stop browser-to-Next or Next-to-API requests. It was not added.
