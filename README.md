# dermaspaceng

Booking, content and AI assistant platform for [Dermaspace](https://dermaspaceng.com) — a Lagos-based skin and wellness studio.

Production: https://dermaspaceng.com

---

## Stack

- **Next.js 16** (App Router, RSC, Turbopack) on **React 19.2**
- **TypeScript** end-to-end
- **Tailwind CSS v4** + a small set of Radix primitives wrapped under `components/ui`
- **Neon** (serverless Postgres) via `@neondatabase/serverless` — no ORM, just tagged SQL through `lib/db.ts`
- **Upstash** — Redis for rate limits / caches / sessions, QStash for scheduled jobs, Vector for semantic search
- **Vercel Blob** for user uploads (avatars, post media, AI photo analysis)
- **AI SDK 6** with Mistral / Groq behind the Vercel AI Gateway — powers the in-app skin assistant, blog TTS and semantic search
- **WebAuthn** (`@simplewebauthn`) + TOTP (`otpauth`) for passkey and 2FA login
- **Web Push** (`web-push`) for booking, reminder and conversation notifications
- **Nodemailer** for transactional email (booking confirmations, OTP, marketing opt-ins)
- **hCaptcha** on every public auth form

## Layout

```
app/                 Next.js routes — RSC by default, "use client" where needed
  api/               Route handlers (REST-ish JSON over App Router)
  (admin)/admin/     Staff-only console (auth-gated in middleware)
  blog/              Public journal + reader
  services/          Service catalogue + booking funnel
components/
  ui/                Radix-based primitives (Button, Dialog, Toast, …)
  blog/ home/ ...    Feature components, one folder per surface
hooks/               Reusable client hooks (useAuth, useToast, …)
lib/                 Server-side libraries — db, auth, email, push, blob, ai
scripts/             Numbered SQL migrations + the build-time runner
public/              Static assets
```

## Local development

Requirements: **Node 20+** and **pnpm 9+**.

```bash
pnpm install
cp .env.example .env.local        # fill in the values you need (see below)
pnpm dev                          # http://localhost:3000
```

The dev server uses Turbopack and supports HMR. `pnpm dev` will start without most third-party keys — features that need them (push, email, AI) will fail soft and log a warning instead of crashing the page.

### Required env vars

The app touches a lot of services. The bare minimum to boot the homepage and most read-only pages:

```
DATABASE_URL=                 # Neon connection string
JWT_SECRET=                   # any 32+ char random string
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

Add the rest as you work on those features. A non-exhaustive list:

| Feature                          | Vars                                                                           |
| -------------------------------- | ------------------------------------------------------------------------------ |
| Email (signup, OTP, bookings)    | `SMTP_HOST` `SMTP_PORT` `SMTP_USER` `SMTP_PASSWORD` `SMTP_FROM`                |
| Web push                         | `VAPID_PUBLIC_KEY` `VAPID_PRIVATE_KEY` `NEXT_PUBLIC_VAPID_PUBLIC_KEY`          |
| Upstash Redis / QStash / Vector  | `UPSTASH_REDIS_REST_URL` `UPSTASH_REDIS_REST_TOKEN` `QSTASH_TOKEN` `UPSTASH_VECTOR_REST_URL` `UPSTASH_VECTOR_REST_TOKEN` |
| Blob uploads                     | `BLOB_READ_WRITE_TOKEN`                                                        |
| AI assistant + TTS               | `MISTRAL_API_KEY` (or rely on `AI_GATEWAY_API_KEY`)                            |
| hCaptcha                         | `NEXT_PUBLIC_HCAPTCHA_SITE_KEY` `HCAPTCHA_SECRET`                              |
| WebAuthn                         | `NEXT_PUBLIC_RP_ID` `NEXT_PUBLIC_RP_ORIGIN`                                    |

When deployed on Vercel, all of these come from the linked project — `vercel env pull .env.local` is the easiest way to bootstrap a working dev environment.

## Database

We talk to Postgres directly. There is no ORM. Conventions:

- Every schema change is a **new** numbered SQL file under `scripts/` — never edit a file that has already been applied. The file name is its identity.
- Migrations are idempotent where possible (`CREATE TABLE IF NOT EXISTS`, `ADD COLUMN IF NOT EXISTS`, …) so reruns are safe.
- `scripts/_runner.mjs` is invoked from `pnpm build` on Vercel **production** only. It tracks applied files in a `_migrations` table and runs each new file inside a transaction. Preview deploys do not migrate by default — see the header comment in `_runner.mjs` for the override flag.
- To run pending migrations against your local `DATABASE_URL`:
  ```bash
  pnpm migrate
  ```

Common ops (e.g. picking a row by id, transactions) live in `lib/db.ts`. Use the tagged-template `sql\`...\`` form so values are always parameterised.

## Auth

- Email + password with bcrypt. Sessions are signed JWTs in an HTTP-only cookie.
- Passkeys (WebAuthn) and TOTP 2FA are both supported and live next to the password flow in `app/api/auth/**`.
- Server-side helpers: `getCurrentUser()` / `requireUser()` from `lib/auth.ts`.
- Client-side: `useAuth()` from `hooks/use-auth.ts`. SWR-backed, deduped per render tree, never fetches before mount.
- Admin routes are gated by middleware (`middleware.ts` → `proxy.ts` shim) which checks the JWT role claim.

## Notifications

Three channels, all opt-in:

- **Web push** — registered through `app/api/push/**`, delivered via `web-push`. The service worker is `public/sw.js`.
- **Email** — sent through Nodemailer. Templates are inlined React components in `lib/email/templates`.
- **In-app** — stored in `notifications` and surfaced via the bell in the header.

Scheduled fan-out (booking reminders, daily digests) is queued onto QStash and processed by `app/api/cron/*` route handlers.

## AI

- The in-app assistant ("Derma AI") streams responses with the AI SDK and uses Mistral as the default model. Tools include catalogue lookup, booking creation, and image analysis on uploaded photos.
- Blog content is embedded into Upstash Vector and queried by the semantic search bar on `/services` and the related-posts rail on each article.
- Article TTS is browser-side `SpeechSynthesis` — no server round-trip. Users pick and persist their preferred voice locally.

## Conventions

- App Router server components by default. Client components opt in with `"use client"` and live next to their server parents.
- No `useEffect` for data fetching. Either pass props from a server component or use SWR.
- All money is stored in **kobo** (integer), never naira floats.
- All times are stored in UTC. Render in `Africa/Lagos` only at the edges.
- Brand colors live in `app/globals.css` as CSS variables. Don't hardcode hex outside that file unless you have a good reason.
- Don't introduce purple gradients. Solid plum (`#7B2D8E`) + supporting neutrals is the look.

## Deploying

### Cloudflare Workers (OpenNext)

Use Node 22+ and pnpm. Next 16 is supported by `@opennextjs/cloudflare`.
Keep `output: 'standalone'`: both OpenNext and the Node build use it.

1. Create a Cloudflare account with Workers, R2 and Images enabled. Run
   `pnpm exec wrangler login`. The Worker name is `dermaspaceng`.
2. Create a media bucket in R2. Enable public reads on its custom domain (or
   an r2.dev URL for testing), and create a bucket-scoped R2 read/write API key.
   Uploads use the S3 API, so no Worker R2 binding is needed for this bucket.
3. Copy the environment settings from the current host. See `.env.example`
   for the complete inventory; never commit real values. Set secrets with
   `pnpm exec wrangler secret put NAME` (repeat for each name), especially
   `DATABASE_URL`, `JWT_SECRET` (or `AUTH_PEPPER`), payment/OAuth/AI keys,
   QStash signing keys and `RESEND_API_KEY`. Keep existing signing secrets
   and the public domain unchanged to preserve sessions and passkeys.
   Set these R2 values too:
   `CLOUDFLARE_R2_ACCOUNT_ID`, `CLOUDFLARE_R2_ACCESS_KEY_ID`,
   `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_R2_BUCKET_NAME`,
   `CLOUDFLARE_R2_PUBLIC_URL` (public HTTPS bucket domain, not the S3 endpoint).
4. Set non-secret settings in `vars` in `wrangler.jsonc` or with Wrangler
   secrets: `NEXT_PUBLIC_APP_URL` and `NEXT_PUBLIC_SITE_URL` to the final
   HTTPS origin; `EMAIL_PROVIDER=resend` and a verified `RESEND_FROM_EMAIL`
   are the safest mail setup until SMTP is tested. Also supply all needed
   `NEXT_PUBLIC_*` values in the build environment: Next inlines these.
5. Run `pnpm cf:build`. Check size without deploying with
   `pnpm exec wrangler deploy --dry-run --outdir /tmp/cf-out`.
   `pnpm preview` builds and boots local Workers; put local secrets in
   ignored `.dev.vars`. Never use production credentials for routine tests.
6. Run `pnpm deploy` only when ready to publish. Configure the custom
   domain/DNS in Cloudflare, then test login, passkeys, payments, email,
   chat/R2 uploads and QStash callbacks. Preserve OAuth redirect URLs and
   webhook paths. Old Vercel Blob images are not copied by this change.

Enable Cloudflare's **Add visitor location headers** managed transform for
city/region headers; country is also read from `cf-ipcountry`. Native
`request.cf` is read where available; Vercel headers remain supported.
`IMAGES` enables image optimization. Incremental caching is currently the
adapter default (no persistent ISR cache); add a separate OpenNext cache
bucket/binding before relying on persistent ISR.

Workers limits differ from Node/Vercel: the current bundle limit is 64 MiB
**uncompressed** on Free and Paid (the former 3/10 MB gzip limits were removed).
Free has only 10 ms CPU per request; Paid defaults to 30 seconds, configurable
up to 300 seconds. `maxDuration` exports (newsletter send: 300s) do not set
Workers CPU limits, and waiting on network is not CPU time. Load-test before
choosing a plan or increasing `limits.cpu_ms`.
See [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).

`node:net` and client TLS APIs exist with `nodejs_compat`; SMTP submission on
587 is not the blocked port 25. Actual Nodemailer/ZeptoMail STARTTLS delivery
still needs an end-to-end test; `EMAIL_PROVIDER=resend` uses the existing
HTTPS transport instead. Mail code is unchanged.

### Vercel / Node

`pnpm build` and `pnpm start` still work. Vercel analytics render only when
`VERCEL` is set. Existing Vercel deployment settings are unchanged.
Run database migrations explicitly with `pnpm migrate` in an approved
environment; neither Cloudflare nor `pnpm build` runs them automatically.

## License

UNLICENSED — all rights reserved by Dermaspace.
