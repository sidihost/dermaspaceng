# First-party session replay

## What it adds

- **Admin → Session recordings** (`/admin/recordings`): newest-first visits, phone/desktop filter, customer filter from the existing page-history screen, keyset pagination.
- **A dedicated player page** (`/admin/recordings/[id]`): explicit load, play/pause, seek, restart, speed, page timeline, customer-profile link, inline permanent-delete confirmation. No modal player.
- **A dedicated settings page** (`/admin/recordings/settings`): enable/disable recording, retention (1–30 days), compressed daily cap (10–1024 MB).
- rrweb 2.4.2 is bundled with the application. It sends events **only to this site's API**. Gzipped, re-sanitized events and metadata live in the same Neon database as the site. No replay vendor, API key, bucket, or Redis storage.

Existing optional Google Analytics, Microsoft Clarity, Tag Manager and custom-script plugin integrations are unchanged. Their live enabled state was not inspected. If the owner wants **no hosted analytics anywhere**, turn those plugins off separately before activation; this feature does not need them.

### Design / content structure

This is an operational admin surface, not a new visual identity. It extends the existing page-history screen and admin sidebar: Lexend Deca, existing `derma-*` plum tokens, white surfaces on the existing gray admin canvas, 44px controls, and compact gray supporting text. No shadows, gradients, sparkle or zap icons.

The workflow is **find a visit → load/watch its journey → manage recording rules separately**. The list prioritizes visitor, entry page and time; the player prioritizes the recorded viewport and controls, with page jumps alongside on desktop and below on phones. Settings keeps the privacy rules beside the switch. Existing admin chrome is unchanged.

## Deliberately conservative defaults

These are implementation defaults chosen by the coordinator, **not claims that the owner explicitly requested these exact policies**:

- **Off** until an admin enables it.
- Valid analytics consent in the browser **and on both write endpoints**. Missing, old-format, expired and rejected choices do not record. No pre-consent backfill.
- All DOM text is masked and all form/input/contenteditable areas blocked **before upload**. The server scrubs again. Input, selection, console, network, audio/video, canvas and plugin events are not stored.
- Only explicit public route families are allowed: home, services and service slugs, public blog and article slugs (not `/blog/for-you`), about, contact, gallery, locations, cookies, privacy, terms, laser-tech, packages. **Sign-in, customer account/dashboard, booking, consultation, skin/health forms, wallet, payment, chat, staff and admin pages are not recorded.** Adding a public route requires a code review.
- Admin/staff browsing is not recorded, even on public pages. Playback and every read/configuration/delete endpoint require an active admin, not staff.
- **7-day retention**, **100 MB/day compressed event budget**, **2,000 newly issued recordings/day**, **15 minutes**, **4 MB compressed / 16 MB raw per recording**. Batches are at most 192 KB compressed / 2 MB inflated.
- Only allowlisted same-origin public/static images and fonts may be replayed. Remote images, uploaded avatars and third-party embeds are omitted. All text remains masked; this is a layout/interaction replay, not a readable screenshot/video.

## Owner approval and activation

Nothing in this PR reads or changes the live database.

1. Approve the privacy policy and defaults above (especially masked public pages only, retention, budget, and whether existing analytics consent is sufficient). The cookie notice and cookies page now disclose first-party replay. Review the site's broader privacy notice before enabling.
2. Approve and apply **only** `scripts/731-first-party-session-replay.sql` to the intended Neon database. It creates three tables and inserts an **off** switch. Do not run every pending SQL script: other unrelated migrations are awaiting approval. `pnpm build` is not a database migration command in the current package scripts.
3. Deploy the PR code once Vercel builds are working. Before the migration, capture fails closed and the admin UI explains that setup is pending; public browsing continues normally.
4. In Admin → Session recordings → Recording settings, review limits, tick “Record consented public visits”, then Save settings. No new environment variables are required for recording.
5. In Admin → Schedules, sync/enable **Session replay retention** for daily idle-site cleanup at **3:15 AM Lagos**. This uses the site's existing QStash scheduler to call a signed endpoint; **no recording content is sent to the scheduler**. Alternatively a trusted existing scheduler may call `GET /api/cron/session-replay-retention` with the site's existing `CRON_SECRET`. No schedule is created by this PR itself.
6. Check the live path using a non-admin test customer with analytics consent, then replay from a separately signed-in admin. This has not been checked on dermaspaceng.com because Vercel is not currently deploying main.

Expired recordings are inaccessible immediately. They are physically deleted with cascading chunks on the next hourly eligible recording/admin-list request, on a retention-setting save, or by the daily cleanup job. **An idle site without an enabled job cannot guarantee daily physical deletion.** Off does not prevent cleanup. Neon backups/PITR are subject to the owner's separate database plan/retention.

At the default full budget, seven days is at most **700 MB of compressed event payload**, plus PostgreSQL row/index/TOAST overhead and backups; it is not a 700 MB total-database guarantee. Daily accounting measures sanitized compressed payload, not total billed database or HTTP traffic. Deletion does not refund the daily capture budget.

## Storage / safety

- `replay_settings`: singleton off switch, retention, daily usage/cap, creator audit and cleanup watermark.
- `replay_sessions`: opaque server-issued UUID, hashed upload capability, server-resolved user link, viewport, counters and timestamps. Anonymous visits remain anonymous. Customer deletion cascades to that customer's recordings.
- `replay_chunks`: gzipped sanitized JSON in Postgres `bytea`, keyed by `(session_id, seq)`, cascading on session deletion.
- No visitor-supplied customer ID is trusted. The 256-bit upload capability stays in memory, never in a query string or local/session storage. Another visitor cannot append to a known recording ID.
- Ordered, idempotent uploads: a lost-response retry cannot double-store or double-charge. PostgreSQL row locks enforce the daily cap under concurrency. Start requests also have a global daily session cap.
- Upload capability/switch admission happens before gzip/JSON/CSS work. Database-backed load shedding allows at most 30 batch attempts per minute per recording and 240 per minute site-wide; it stops excess captures rather than slowing normal pages. Review these code-level technical limits before enabling on a substantially busier site.
- Requests are same-origin and consent-gated before body parsing. Reads use `private, no-store`. Gzip inflation has a hard output limit; event trees/counts are bounded.
- Recorder/CSS-parser chunks load only after consent + eligible public route + database enablement. Mouse movement is sampled at 200ms, scrolls at 250ms; uploads are batched every 10s. Retries stop after three failures; there is no offline disk queue. Unsupported compression or oversized visits are skipped.
- The admin loads a trusted standalone player document with a per-response nonce CSP and no network/console access. rrweb creates a **nested `sandbox="allow-same-origin"` iframe without scripts**. The inherited CSP permits only allowlisted same-origin public assets. Snapshots cannot execute scripts, post forms, navigate the parent or contact another origin. The parent/child command channel validates both source and origin.
- Disable stops new uploads immediately on the server; the recorder checks again every 30s. Consent withdrawal drops queued events immediately; server gating is authoritative. A normal unload can lose the last batch, particularly if its snapshot exceeds the browser's 64 KB keepalive budget.

## Fidelity and limits

This is intentionally **not full PostHog feature parity**: no readable text, health/account/booking screens, searchable typed text, cross-device stitching, network/console inspector, heatmaps, audio, or video export. Hard reloads, a new tab and crossing into an excluded route can begin separate recordings. The existing authenticated customer link lets admins find those recordings together.

Page changes within eligible client navigation carry route markers and fresh full snapshots. Recordings do not capture every runtime stylesheet edit, closed shadow root, canvas, cross-origin frame or remote image; public-page structure/colors/spacing, pointer clicks and scrolling are replayed. Mobile images may have gaps where remote photos were intentionally omitted. Static asset removal in a later deployment may affect old recordings' fonts/images. In-flight/unloaded/offline visits may be partial.

## Reproducible verification

### Measured size (local synthetic visit, not a traffic forecast)

A **59.076-second phone-browser visit** at 390 × 844, browsing the real local `/cookies` and `/services` pages with clicks/scrolls and two full snapshots, uploaded **147,472 bytes compressed** (8 batches), versus **1,024,684 bytes raw**: **149,779 bytes/minute ≈ 146 KiB/minute** of recording payload. Page images, ordinary application downloads and HTTP/TLS overhead are not included. Route-heavy visits cost more; mostly-idle visits cost less. This was phone emulation on a worker, not a physical Lagos phone/mobile network.

An isolated production-minified bundle of the lazy recorder runtime, CSS scrubber and rrweb measured **81,811 bytes gzip total (~80 KiB)** across its three chunks. This is a one-time library download after enablement/consent, not per minute; Next.js's final chunking/wire size may differ.

No command below uses a live `DATABASE_URL`.

```bash
# Existing lightweight suite runner (outside repo to avoid changing its test stack):
npm install --prefix /opt/replaytest tsx playwright esbuild
/opt/replaytest/node_modules/.bin/tsx --test tests/session-replay.test.ts

# Disposable local PostgreSQL ONLY:
createdb session_replay_test
REPLAY_TEST_DATABASE_URL=postgresql:///session_replay_test \
  /opt/replaytest/node_modules/.bin/tsx --test tests/session-replay-database.test.ts

# Actual admin components + seeded local DB, not a deployed auth bypass:
createdb session_replay_proof
REPLAY_TEST_TOOLS=/opt/replaytest/node_modules \
  /opt/replaytest/node_modules/.bin/tsx scripts/test-session-replay-server.ts
pnpm dev
REPLAY_TEST_TOOLS=/opt/replaytest/node_modules \
  node scripts/test-session-replay-browser.cjs
```

The optional browser tools require a local Chromium installation; the worker script uses the preinstalled `/opt/viktor-playwright-browsers` tree. Test-only adapters live under `scripts/test-*`/`tests/fixtures`, not application routes. Production auth, deployment and live Neon connectivity remain a separate post-deploy check.

When upgrading rrweb, update both pinned packages and `public/vendor/rrweb-2.4.2.min.js` from its matching `rrweb/dist/rrweb.umd.min.cjs`; preserve `rrweb-LICENSE.txt`, verify its sandbox behavior and rerun the browser/privacy tests.
