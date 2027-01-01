# Coding guide

See [README.md](README.md) for the product, stack, environment variables and
layout overview. The command results below were checked on Node 22.23.5,
pnpm 12.30.1 and main commit `c4b56656` (2026-12-24), without service credentials.

## Install and run

```bash
corepack enable && corepack prepare pnpm@12.30.1 --activate
pnpm install --no-frozen-lockfile --config.strict-dep-builds=false
pnpm dev
```

Install succeeded; development server reached Ready at http://localhost:3000.
Use [`.env.example`](.env.example) and the README for feature-specific setup.
Server startup alone does not verify database, authentication or payment flows.

## Checks

- `pnpm lint`: exits 0, but is currently a no-op, not a lint check.
- `npx tsc --noEmit --incremental false`: exits 2 with 49 existing type errors.
- `pnpm build`: exits 0 without credentials. `next.config.mjs` sets
  `typescript.ignoreBuildErrors`, so a successful build is not a type check.
- `pnpm start`: reached Ready after build, but Next warns that this command
  does not work with the configured `output: 'standalone'`.

### Tests

Use `pnpm test` when `package.json` defines a test script. At the checked
baseline it has no test script and that command fails; PR #504 adds one.
Until then, the verified fallback below runs the existing Node test suites
without changing the project's dependencies (Bash, with write access to `/opt`):

```bash
npm install --prefix /opt/tsxrun tsx@4.21.0
shopt -s globstar nullglob
/opt/tsxrun/node_modules/.bin/tsx --test lib/**/*.test.ts tests/**/*.test.ts app/**/*.test.ts components/**/*.test.tsx
```

Result: 432 tests, 431 pass, 1 fails, exit 1. The existing failure is
`turning festive feature flag off...` in `tests/festive-flag-sync.test.ts`
(tracked by PR #501). Keep the external runner out of `/tmp/tsx`: tests
remove that directory. These numbers describe the baseline, not future merges.

## Finding and matching code

- Routes and HTTP handlers: `app/` and `app/api/`; feature UI: `components/`;
  shared UI primitives: `components/ui/`. More pointers are in the README.
- Shared logic and SQL helpers: `lib/`; client hooks: `hooks/`; assets: `public/`.
- Existing TypeScript imports use `@/` for the repository root (`tsconfig.json`).
- Server components are the App Router default; client components opt in with
  `"use client"`. Reuse `cn` from `lib/utils.ts` when combining Tailwind classes.
- Database access uses `lib/db.ts`, including parameterized tagged-template
  SQL, not an ORM. Tests use `node:test` and `node:assert/strict`, both beside
  modules and under `tests/`.

## Migrations

`pnpm migrate` sets `RUN_MIGRATIONS=true` and invokes `scripts/_runner.mjs`.
Verified result without `DATABASE_URL`: logs a skip and exits 0, applies no SQL.
With a database configured this command can mutate it; confirm the target first.

The runner scans **all** `scripts/*.sql` in lexicographic order and tracks
filenames in `_migrations`. When tracking is empty, it marks every existing
file applied **without executing SQL**; it does not initialize a fresh schema.
Later runs execute pending nonempty files in individual transactions.
Follow the README's convention of new numbered files rather than editing applied
ones. Review scripts before use, including older seed and maintenance SQL.

Direct `node scripts/_runner.mjs` skipped locally (exit 0). Its gate allows
`RUN_MIGRATIONS=true` or Vercel production; previews otherwise skip.
Despite the README/header description, the checked `pnpm build` script is only
`next build`: no migration hook is wired in `package.json` or `vercel.json`.
