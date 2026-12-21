# Coding agent guide

For v0, Codex, Viktor, and other contributors. Read `README.md` for product context.
This guide describes the current `main`; verify scripts before relying on newer PRs.

## Stack and layout

- Next.js 16 App Router, React 19.2, TypeScript, Tailwind CSS v4.
- `app/`: routes, server components by default; `app/api/`: route handlers.
- `components/`: feature UI; `components/ui/`: shared Radix/shadcn-style primitives.
- `hooks/`: reusable client hooks; `lib/`: database, auth, email, AI, and other helpers.
- `scripts/`: numbered SQL migrations and `_runner.mjs`; `tests/` and `lib/*.test.ts`: tests.
- `public/`: static assets and service worker; `app/globals.css`: theme variables.
- Neon Postgres via `@neondatabase/serverless`, Upstash Redis/QStash/Vector,
  Vercel Blob, AI SDK, Nodemailer, Web Push, WebAuthn, and TOTP.

## Install and develop

README requirements: Node 20+ and pnpm 9+. Verified here with Node 22 and pnpm 12.
Both `pnpm-lock.yaml` and `bun.lock` exist; use pnpm, as Vercel does.

```sh
corepack enable && pnpm install --no-frozen-lockfile --config.strict-dep-builds=false
cp .env.example .env.local
pnpm dev
```

The install flag avoids pnpm 12 blocking on unapproved dependency build scripts.
Review dependency build approvals when needed; it does not approve those scripts.
Development listens on port 3000, on all interfaces. Configure only the services
you need in `.env.local`; never commit real credentials.

### Environment names

These are names from `.env.example`, not values or a claim that every feature needs all of them.
The README has additional service guidance; prefer the actual template names where they differ.

| Purpose | Names |
| --- | --- |
| Database | `DATABASE_URL` |
| Auth/admin | `JWT_SECRET`, `AUTH_PEPPER`, `ADMIN_PASSWORD`, `ADMIN_NOTIFICATIONS_EMAIL` |
| App URLs/identity | `NEXT_PUBLIC_APP_NAME`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_SITE_URL` |
| Captcha | `HCAPTCHA_SECRET_KEY`, `NEXT_PUBLIC_HCAPTCHA_SITE_KEY` |
| OAuth | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `X_CLIENT_ID`, `X_CLIENT_SECRET`, `MICROSOFT_CLIENT_ID`, `MICROSOFT_CLIENT_SECRET`, `MICROSOFT_TENANT_ID` |
| Calendar | `GOOGLE_CALENDAR_CLIENT_ID`, `GOOGLE_CALENDAR_CLIENT_SECRET`, `GOOGLE_CALENDAR_REDIRECT_URI` |
| Email | `EMAIL_PROVIDER`, `EMAIL_PUBLIC_URL`, `INBOUND_EMAIL_TOKEN`, `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `ZEPTO_MAIL_PASSWORD` |
| AI/search/voice | `FIREWORKS_API_KEY`, `GROQ_API_KEY`, `MISTRAL_API_KEY`, `TAVILY_API_KEY`, `NEXT_PUBLIC_VAPI_PUBLIC_KEY` |
| Media/maps | `GIPHY_API_KEY`, `NEXT_PUBLIC_CARTO_API_KEY` |
| Payments | `PAYSTACK_SECRET_KEY`, `NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY` |
| Redis/vector | `UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`, `UPSTASH_VECTOR_REST_URL`, `UPSTASH_VECTOR_REST_TOKEN`, `VECTOR_AUTO_SEED` |
| Scheduled jobs | `CRON_SECRET`, `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` |
| Push | `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` |
| Cloudflare | `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_R2_ACCOUNT_ID`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_R2_BUCKET_NAME`, `CLOUDFLARE_R2_PUBLIC_URL` |

## Tests and checks

There is no `test` script on current main. A `pnpm test` script is coming in a separate PR;
until it lands, run the tracked tests with tsx (plain Node cannot resolve these TS imports):

```sh
npx -y tsx@4 --test $(git ls-files '*.test.ts' '*.test.mjs' 'tests/*')
pnpm lint
pnpm exec tsc --noEmit
pnpm build
```

- Baseline at `12d6a18`: 334 tests, 333 pass, one existing failure:
  "turning festive feature flag off disables all Christmas state and reverts homepage gift card preview to Royal Purple".
  Do not fix that unrelated failure as part of another task.
- `pnpm lint` is currently a no-op, not a real lint gate.
- `next.config.mjs` sets `typescript.ignoreBuildErrors: true`; a successful build
  does not prove type safety. Run TypeScript separately and report existing errors.

## Database and migrations

- Use parameterized tagged SQL through `sql` in `lib/db.ts`; there is no ORM.
  Missing/invalid database configuration returns an empty mock result, not real DB proof.
- Add a **new numbered `.sql` file** in `scripts/`, following existing numeric prefixes.
  Never edit an applied migration; prefer idempotent SQL.
- Only `.sql` files run, sorted lexicographically. New `.mjs` migration files will not run.
- Against an intentional development database, run:

```sh
pnpm migrate
```

- This forces `RUN_MIGRATIONS=true`. Without `DATABASE_URL`, it skips.
- `_runner.mjs` tracks filenames in `_migrations` and applies each pending file in a transaction.
  On an empty tracking table it marks existing files applied **without executing them**;
  it is not an automatic fresh-database bootstrap.
- The runner's default gate allows Vercel production, not previews/local builds.
  README describes automatic build invocation, but current `build` is only `next build`
  and neither `vercel.json` nor `next.config.mjs` invokes the runner. Do not assume a
  build migrated anything; coordinate schema rollout explicitly.

## Code and PR rules

- Visual language (owner's rule; see the "Strict Dermaspace visual language" header in
  `app/admin/activity/[id]/page.tsx`): brand purple `#7B2D8E`, deep plum `#5A1D6A`, soft lilac
  `#FAF6FB`, flat white surfaces, 1px hairline borders. No gradients, no shadows, no Sparkles or
  Zap icons. Some older files still have them; never add more.
- Reuse `components/ui` primitives, `cn` from `@/lib/utils`, existing variants and theme tokens.
  Use `"use client"` only where needed; fetch via server props or SWR, not `useEffect`.
- Keep money in integer kobo and stored times in UTC; display in `Africa/Lagos`.
- Inspect `middleware.ts` for firewall, geo blocking, redirects, maintenance, and onboarding
  gates. Its matcher includes API routes; API requests skip later page-only logic.
- Keep PRs focused; update tests for behavior changes and describe verification, existing
  failures, and untested integrations. Do not commit secrets or unrelated lockfile churn.
- Production deployment is Vercel: main deploys production and PRs get previews.
  `vercel.json` installs with pnpm and `--no-frozen-lockfile`.
- Cloudflare Workers deployment is proposed in PR #472, not merged at the time of this guide.
  Cloudflare variables in the template do not make it the current deployment target.
- Previews may share production data. Do not run migrations or write production data
  just to verify a PR; coordinate schema changes separately before dependent code.
