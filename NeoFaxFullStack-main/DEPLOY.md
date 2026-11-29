# Deploying NeoFax (Vercel + Render + Neon)

Two independent projects deployed separately: `apps/frontend/` (Next.js) on Vercel and
`apps/backend/` (Express) on Render, with PostgreSQL on Neon. Everything below is on free
plans.

Why this split: the backend relies on `setInterval` cleanup, in-memory rate
limiters and an in-process revocation cache. Render runs a normal Node process,
so none of that has to be rewritten. Vercel serverless would break all three.

## 1. Neon (database)

1. Create a project at neon.tech. Copy the **pooled** connection string.
2. Apply the schema from `apps/backend/` on your machine:

   ```bash
   cd apps/backend
   DATABASE_URL='<neon-connection-string>' npm run db:migrate
   ```

   Render's free web services have no shell and no one-off jobs, so migrations
   cannot be run from there.

3. `initDatabase()` only runs `SELECT 1`; it never creates tables.

Do **not** use Render's free Postgres: it expires 30 days after creation and is
then deleted.

## 2. Render (backend)

New → Web Service → connect the repo.

| Setting | Value |
| --- | --- |
| Root Directory | `apps/backend` |
| Build Command | `npm ci` |
| Start Command | `npm start` |
| Health Check Path | `/health` |
| Instance Type | Free |

Environment variables:

```
DATABASE_URL=<neon-connection-string>
JWT_SECRET=<openssl rand -hex 32>
JWT_REFRESH_SECRET=<openssl rand -hex 32, must differ>
TOKEN_REPLAY_ENCRYPTION_KEY=<openssl rand -base64 32, must differ from both>
FRONTEND_URL=https://<your-app>.vercel.app
TRUST_PROXY=1
GOOGLE_CLIENT_ID=<same value as frontend>
MAIL_PROVIDER=brevo
MAIL_API_KEY=<brevo api key>
MAIL_FROM=<sender address verified in Brevo>
MAIL_FROM_NAME=NeoFax
```

`TRUST_PROXY` defaults to `1`, appropriate only when exactly one trusted proxy
hop is in front of the service. Set the exact hop count for a different proxy
chain, or `false`/`0` for direct connections. Hop-count mode requires that the
service is not reachable around the proxy chain and that proxies sanitize or
append forwarding headers correctly; enforce that with deployment networking.
This application setting cannot provide network isolation.

Optional: `TOKENHARBOR_API_KEY`, `OPENROUTER_API_KEY` for label scanning.

`NODE_ENV=production` is set by Render. Startup **fails on purpose** if
`MAIL_PROVIDER` is unset, misspelled, or `console`, because the console
transport writes plaintext reset codes to the log.

### Free-plan limitations that matter here

- The service spins down after 15 minutes without traffic and takes about a
  minute to wake. A free cron (for example cron-job.org) hitting `/health` every
  10 minutes keeps it responsive; 750 free instance hours cover 24/7.
- Outbound ports 25, 465 and 587 are blocked, so SMTP cannot work. Email must go
  over an HTTPS API (Brevo or Resend), which is what `mailService.js` uses.
- The filesystem is ephemeral. Uploaded label images are processed in memory and
  never persisted, so this is fine.

## 3. Vercel (frontend)

Import `apps/frontend/` as a project. Environment variables:

```
API_URL=https://<service>.onrender.com     # no /api suffix
NEXT_PUBLIC_GOOGLE_CLIENT_ID=<same as backend>
NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY=<contact form>
```

Then set Render's `FRONTEND_URL` to the final Vercel URL and redeploy the
backend. CORS and Server Action origins depend on that value.

Session cookies are always `secure`, so both sides must be served over HTTPS
(Vercel and Render both are). Vercel caps request bodies at 4.5MB; the label
scan already resizes images to 1600px JPEG in `CameraCapture.tsx`, so this is
not a concern in practice.

## 4. Email provider (Brevo, no domain)

1. Create a Brevo account (free: 300 emails/day, no card).
2. Verify a sender address under Senders. Without a domain, deliverability is
   mediocre — send a test to Gmail and Outlook and check the spam folder before
   trusting it.
3. Create an API key and set `MAIL_API_KEY`.
4. Once you own a domain, `MAIL_PROVIDER=resend` with `MAIL_API_KEY` and a
   verified domain gives much better inbox placement. No code change needed.

## 5. Verification

- `https://<service>.onrender.com/health` returns 200.
- Register, sign out, then use "Forgot password?" and confirm the code arrives.
- Sign in with the new password; an old refresh token must now be rejected.
- Log in with Google and with email/password to confirm no regression.
