# NeoFax

Calorie and meal tracking platform with label scanning, recipes, goals, and a bilingual English/Arabic (RTL) interface.

NeoFax is an npm workspace monorepo that contains two independently deployable applications: a Next.js frontend and an Express backend. Each application keeps its own lockfile and runtime configuration.

The project is the author's first full-stack application with a separate backend, built as a hands-on learning journey through frontend development, API design, authentication, database migrations, testing, and deployment.

## Table of contents

- [Overview](#overview)
- [Project background](#project-background)
- [Architecture](#architecture)
- [Technology stack](#technology-stack)
- [Repository layout](#repository-layout)
- [Prerequisites](#prerequisites)
- [Setup](#setup)
- [Environment variables](#environment-variables)
- [Database migrations](#database-migrations)
- [Running the application](#running-the-application)
- [Checks and tests](#checks-and-tests)
- [Frontend structure](#frontend-structure)
- [Label scanning](#label-scanning)
- [Further reading](#further-reading)
- [Arabic summary](#arabic-summary)

## Overview

NeoFax helps users log meals, track daily calories and macros against personalized goals, manage recipes, and scan nutrition labels from photos or barcodes. The interface is fully bilingual in English and Arabic with right-to-left layout support. Authentication uses short-lived access tokens in httpOnly cookies with refresh rotation, and meal dates are handled as calendar strings to avoid timezone drift.

## Project background

NeoFax is a personal learning project and the author's first full-stack application with a **separate backend**. Instead of relying on a framework that generates the API and the UI together, the project deliberately splits the system into two independently deployable services: a Next.js frontend and an Express API with its own database schema, migrations, and authentication layer.

The project was built while learning full-stack development, so it documents the reasoning behind its decisions rather than only the final result. Several parts evolved from simpler implementations as the author studied the tradeoffs:

- Authentication started as a single token and became a short-lived access token plus rotating refresh tokens stored in httpOnly cookies, with replay protection and encryption at rest.
- Meal dates moved away from JavaScript `Date` arithmetic to calendar strings to avoid timezone and daylight-saving bugs.
- Nutrition calculations started inside components and were extracted into pure modules that both the frontend and the backend can share and test.
- The API grew a layered structure (route, controller, service, repository) as the number of endpoints and rules increased.
- Tests were added around the behavior that was easiest to break: macro consistency, serving resizing, token rotation, migrations, and translation key parity.

The result is not presented as a finished commercial product. It is a working, tested application that shows how the pieces fit together, what was learned along the way, and which practices the author now considers essential: migrations as explicit deploy steps, server-only modules, bilingual copy that cannot drift, and tests around the rules that matter.

## Architecture

Request flow:

```
Browser
  -> Next.js server action (frontend/actions/)
  -> server-only API client (frontend/lib/server/api.ts)
  -> Express route -> controller -> service -> repository
  -> PostgreSQL
```

- `fetchApi()` accepts paths such as `/meals`; it appends `/api` itself.
- The access token is stored in an httpOnly cookie. `frontend/proxy.ts` refreshes the session during render-time navigation, and `frontend/lib/server/api.ts` retries an action once on 401.
- Meal dates are calendar strings (`YYYY-MM-DD`). PostgreSQL `DATE` columns are parsed as strings, and the client day comes from the `ClientDate` cookie. Do not derive dates with UTC slicing.
- Copy lives in `frontend/lib/i18n/dictionary/`. Every key must exist in both `en.ts` and `ar.ts`; a test checks key parity. Arabic switches the document to RTL.
- `frontend/lib/nutrition/` contains pure calculations that are mirrored by `backend/src/utils/`. Keep them in sync.
- `frontend/lib/server/` is server-only and must never be imported from a `"use client"` file. Call it through `actions/`.

## Technology stack

### Frontend

- Next.js 16 (App Router) with React 19
- TypeScript 5.9
- Tailwind CSS 4
- Base UI (`@base-ui/react`) with shadcn `base-nova` style
- Motion, Recharts, Zxing barcode library
- Node.js built-in test runner for logic tests
- Playwright for end-to-end tests

### Backend

- Express 5 (ESM)
- PostgreSQL 16+ via pg-promise
- JSON Web Tokens with refresh rotation
- bcrypt, multer, sharp, zod
- Node.js built-in test runner
- dotenv for environment loading

### Tooling

- npm workspaces
- ESLint 9 with eslint-config-next
- GitHub Actions CI
- Lighthouse CI (optional)

## Repository layout

| Directory | Description | Dev port |
| --- | --- | --- |
| `frontend/` | Next.js App Router frontend | 5000 |
| `backend/` | Express 5 API and PostgreSQL migrations | 8080 |

## Prerequisites

- Node.js 24 (uses the built-in test runner and TypeScript type stripping)
- PostgreSQL 16 or newer
- npm 10 or newer

## Setup

```bash
git clone <repo-url> NeoFax
cd NeoFax

# Install all workspace dependencies
npm ci

# Create the database (any name works)
createdb neofax
```

### Environment files

Copy the committed templates and fill them in:

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

`backend/.env` requires `DATABASE_URL`, `JWT_SECRET`, and `JWT_REFRESH_SECRET`. The two JWT secrets must be different or the server refuses to start. Set `TOKEN_REPLAY_ENCRYPTION_KEY` as well; it encrypts refresh tokens at rest. Optional Google Sign-In and label-scanning keys are documented inline in the example file.

`frontend/.env.local` requires `API_URL` (backend origin without `/api`). Session cookies are always marked `secure`, so use `localhost` or an HTTPS preview; a plain-HTTP remote hostname will not keep a session.

### Database migrations

Schema changes live in `backend/db/migrations/` and are applied by a small runner:

```bash
npm run db:migrate
```

The runner records applied files in a `schema_migrations` table, takes an advisory lock so concurrent deploys cannot race, and is safe to re-run. It is deliberately not executed at server startup: the API binds its port before the database is reachable, so migrations stay an explicit deploy step.

### Running the application

Run both apps in one terminal:

```bash
npm run dev
```

Or run them separately:

```bash
npm run dev:backend
npm run dev:frontend
```

Open `http://localhost:5000`. The API exposes `GET /health` for liveness.

## Environment variables

### Backend (`backend/.env`)

| Variable | Required | Description |
| --- | --- | --- |
| `DATABASE_URL` | Yes | PostgreSQL connection string used by pg-promise |
| `JWT_SECRET` | Yes | Access token signing secret |
| `JWT_REFRESH_SECRET` | Yes | Refresh token signing secret; must differ from `JWT_SECRET` |
| `TOKEN_REPLAY_ENCRYPTION_KEY` | Yes | Encrypts refresh rotation records at rest (base64, 32 bytes) |
| `PORT` | No | Server port (default: 8080) |
| `NODE_ENV` | No | `development` or `production` |
| `TRUST_PROXY` | No | Proxy hop count when deployed behind proxies (default: 1) |
| `FRONTEND_URL` | No | Comma-separated CORS-allowed browser origins |
| `GOOGLE_CLIENT_ID` | No | Web client id for Google Sign-In |
| `TOKENHARBOR_API_KEY` | No | API key for the free TokenHarbor scan provider |
| `OPENROUTER_API_KEY` | No | API key for the paid OpenRouter scan fallback |
| `MAIL_PROVIDER` | No | `console`, `brevo`, or `resend` (default: console) |
| `MAIL_API_KEY` | No | Provider API key for password reset emails |
| `MAIL_FROM` | No | Verified sender address for password reset emails |
| `MAIL_FROM_NAME` | No | Sender display name (default: NeoFax) |
| `TEST_DATABASE_URL` | No | Disposable database for integration tests |

Optional scan overrides (`SCAN_CHAIN`, `SCAN_PROVIDER`, `SCAN_OPENROUTER_MODEL`, etc.) are documented inline in `backend/.env.example`.

### Frontend (`frontend/.env.local`)

| Variable | Required | Description |
| --- | --- | --- |
| `API_URL` | Yes | Backend origin without `/api` suffix |
| `SITE_URL` | No | Public frontend origin for canonical URLs and sitemap |
| `BACKEND_INTERNAL_URL` | No | Backend origin for Next.js rewrites (defaults to `API_URL`) |
| `NEXT_PUBLIC_ALLOWED_ORIGINS` | No | Comma-separated browser origins for Server Actions |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | No | Google Sign-In web client id (must match backend) |
| `NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY` | No | Web3Forms access key for the contact form |

## Checks and tests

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

GitHub Actions runs backend unit tests, the migration smoke test plus integration tests against a Postgres 16 service, and the frontend lint/typecheck/test/build set on every push and pull request (`.github/workflows/ci.yml`). Playwright specs (`frontend/e2e/`) are available via `npm run test:e2e` but are not part of CI.

Dynamic pages use a 180-second browser page cache; identical active bottom-nav taps are no-ops. Date changes, local midnight, successful writes, and auth changes invalidate affected cached views. API reads remain `no-store`. Measurements and remaining freshness tradeoffs are documented in `CACHE_REVIEW.md`.

For browser tests, install Chromium with `npx playwright install chromium`, run both servers against a disposable database, and set `PW_BASE_URL` and `PW_API_URL` if they differ from ports 5000 and 8080. The navigation-cache spec must run against `next build && next start`, not `next dev`, and needs a disposable account in `PW_CACHE_EMAIL`. Repeated authentication across specs can exhaust the login rate limit; local production builds also lack Vercel's analytics script endpoints, which the recipe spec's strict console-error assertion reports. The restored browser suite therefore is not yet a reliable CI gate.

## Frontend structure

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

Rules:

- `lib/server` is server-only: never import it from a `"use client"` file. Call it through `actions/` instead.
- Copy lives in `lib/i18n/dictionary`; add keys to `en.ts` and `ar.ts` together.
- `lib/nutrition` must stay pure (no server-only imports) because the backend mirrors it.

## Label scanning

Scanning is configured in `backend/src/services/scanProvider.js`. `SCAN_CHAIN` controls the failover order and `SCAN_PROVIDER` pins one provider. The default chain uses the free TokenHarbor path first and can fall back to a paid OpenRouter call; check that before enabling scanning in production.

## Further reading

- `AGENTS.md` - repository conventions and wiring traps
- `frontend/CONTACT_SETUP.md` - contact form and Web3Forms setup
- `.opencode/AI_KITCHEN.md` - agent routing used for larger changes

---

## Arabic summary

### نظرة عامة

NeoFax هي منصة لتتبع السعرات الحرارية والوجبات، مع مسح تسميات التغذية، وإدارة الوصفات، وأهداف غذائية، وواجهة ثنائية اللغة (إنجليزي/عربي) مع دعم اتجاه RTL.

المشروع مبني كـ monorepo باستخدام npm workspaces، ويحتوي على تطبيقين مستقلين: واجهة Next.js وواجهة Express API. كل تطبيق يحتفظ بملف lockfile وإعدادات runtime الخاصة به.

### خلفية المشروع

NeoFax مشروع تعلم شخصي، وهو أول تطبيق full-stack للمؤلف مع **backend منفصل**. بدلاً من الاعتماد على إطار يولد الـ API والواجهة معاً، يقسم المشروع النظام عمداً إلى خدمتين قابلتين للنشر بشكل مستقل: واجهة Next.js وواجهة Express API لها مخطط قاعدة بيانات وmigrations وطبقة مصادقة خاصة بها.

بُني المشروع أثناء تعلم تطوير الويب full-stack، لذلك يوثق أسباب القرارات لا النتيجة النهائية فقط. تطورت عدة أجزاء من تنفيذ أبسط أثناء دراسة المقايضات:

- بدأت المصادقة بـ token واحد ثم أصبحت access token قصير العمر مع refresh tokens دوارة مخزنة في httpOnly cookies، مع حماية من replay وتشفير عند التخزين.
- انتقلت تواريخ الوجبات من حسابات JavaScript `Date` إلى سلاسل تقويمية لتجنب أخطاء المناطق الزمنية والتوقيت الصيفي.
- بدأت حسابات التغذية داخل المكونات ثم استُخرجت إلى وحدات نقية يمكن للواجهة والـ backend مشاركتها واختبارها.
- نما الـ API إلى بنية طبقية (route، controller، service، repository) مع زيادة عدد النقاط والقواعد.
- أضيفت اختبارات حول السلوك الأسهل في الكسر: اتساق الماكروز، تعديل الحصص، تدوير الرموز، الـ migrations، وتطابق مفاتيح الترجمة.

النتيجة ليست منتجاً تجارياً مكتملاً، بل تطبيق عملي ومختبر يوضح كيف تتصل الأجزاء، وما تعلمه المؤلف أثناء الطريق، والممارسات التي يعتبرها الآن أساسية: الـ migrations كخطوة نشر صريحة، والوحدات server-only، والنصوص ثنائية اللغة التي لا يمكن أن تختلف، والاختبارات حول القواعد المهمة.

### التقنيات

**الواجهة (Frontend):**
- Next.js 16 (App Router) مع React 19
- TypeScript 5.9
- Tailwind CSS 4
- Base UI (`@base-ui/react`) بأسلوب shadcn `base-nova`
- Motion, Recharts, Zxing (لمسح الباركود)
- Node.js built-in test runner (tests منطق)
- Playwright (E2E tests)

**الواجهة الخلفية (Backend):**
- Express 5 (ESM)
- PostgreSQL 16+ عبر pg-promise
- JSON Web Tokens مع refresh rotation
- bcrypt, multer, sharp, zod
- Node.js built-in test runner
- dotenv لإدارة البيئة

### هيكل المشروع

| المجلد | الوصف | منفذ Dev |
| --- | --- | --- |
| `frontend/` | Next.js App Router frontend | 5000 |
| `backend/` | Express 5 API و PostgreSQL migrations | 8080 |

### المتطلبات

- Node.js 24
- PostgreSQL 16+
- npm 10+

### الإعداد

```bash
git clone <repo-url> NeoFax
cd NeoFax

npm ci

createdb neofax
```

### ملفات البيئة

```bash
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env.local
```

`backend/.env` يتطلب `DATABASE_URL` و `JWT_SECRET` و `JWT_REFRESH_SECRET`. يجب أن يختلف JWT secretان أو أن الخادم يرفض التشغيل. حدد `TOKEN_REPLAY_ENCRYPTION_KEY` أيضاً; إذ يشفر سجلات refresh tokens في التخزين. مفاتيح Google Sign-In و label scanning الاختيارية موثقة داخل ملف المثال.

`frontend/.env.local` يتطلب `API_URL` (origin backend بدون `/api`). Session cookies هي دائما `secure`، لذا استخدم `localhost` أو HTTPS preview؛ hostname HTTP plain لن يحتفظ بالجلسة.

### Migrations

```bash
npm run db:migrate
```

الـ runner يسجل الملفات المطبقة في `schema_migrations`، يأخذ advisory lock لتجنب races أثناء deployments متزامنة، وهو آمن لإعادة التشغيل. لا يتم تشغيله تلقائياً عند startup: API يربط port قبل أن تكون database reachable، لذا migrations تبقى خطوة deploy صريحة.

### تشغيل التطبيق

```bash
npm run dev
```

أو بشكل منفصل:

```bash
npm run dev:backend
npm run dev:frontend
```

افتح `http://localhost:5000`. يوفر API نقطة `GET /health` للتحقق من liveness.

### Checks et tests

| المجلد | Command | ما يتحقق |
| --- | --- | --- |
| Root | `npm run db:migrate` | Apply migrations |
| Root | `npm run test:backend` | Backend unit tests |
| Backend app | `npm run test:integration` | Integration tests |
| Root | `npm run test:frontend` | Frontend logic tests |
| Root | `npm run lint` | ESLint |
| Frontend app | `npx next typegen && npx tsc --noEmit` | Route types + TypeScript |
| Root | `npm run build` | Production build |

GitHub Actions تشغّل backend unit tests، migration smoke test + integration tests against Postgres 16 service، و frontend lint/typecheck/test/build set على كل push و pull request (`.github/workflows/ci.yml`). Playwright specs (`frontend/e2e/`) متاحة via `npm run test:e2e` ولكنها ليست جزءاً من CI.

### هيكل Frontend

| Path | الغرض |
| --- | --- |
| `app/` | App Router routes, layouts and route handlers |
| `actions/` | Server actions; client's bridge to server modules |
| `components/ui/` | Shared UI primitives and motion helpers |
| `components/meals/scan/` | Barcode and nutrition-label scanning UI |
| `lib/server/` | Server-only sessions, cookies, API client and action helpers |
| `lib/nutrition/` | Pure calculations (mirrored by backend) |
| `lib/i18n/dictionary/` | `en.ts`, `ar.ts` and `index.ts` public facade |
| `lib/date/`, `lib/validation/`, `lib/hooks/` | Date helpers, validation and client hooks |
| `test/`, `e2e/` | Node logic tests and Playwright specs |

القواعد:

- `lib/server` server-only: لا import من `"use client"` file. استدعه through `actions/`.
- Copy lives in `lib/i18n/dictionary`; add keys to `en.ts` and `ar.ts` together.
- `lib/nutrition` must stay pure (no server-only imports) because backend mirrors it.

### Label scanning

المسح مُعدّ في `backend/src/services/scanProvider.js`. `SCAN_CHAIN` يتحكم في ترتيب failover و `SCAN_PROVIDER` يثبت provider واحد. السلسلة الافتراضية تستخدم مسار TokenHarbor المجاني أولاً وقد تعود إلى OpenRouter المدفوع؛ تحقق من ذلك قبل تمكين المسح في production.

### مزيد من القراءة

- `AGENTS.md` - repository conventions and wiring traps
- `frontend/CONTACT_SETUP.md` - contact form and Web3Forms setup
- `.opencode/AI_KITCHEN.md` - agent routing used for larger changes