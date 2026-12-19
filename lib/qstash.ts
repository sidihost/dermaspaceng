// ---------------------------------------------------------------------------
// lib/qstash.ts
//
// Upstash QStash — durable, HTTP-based message queue + scheduler.
//
// Why we use it (and not Vercel cron)
// -----------------------------------
// * Vercel cron only fires on the platform Hobby/Pro schedules, runs at
//   minute granularity, and disappears entirely if the Vercel deployment
//   is rolled back or the team's plan downgrades. QStash is hosted on
//   Upstash's own infrastructure: schedules survive redeploys, support
//   per-second precision, retry exponentially on 5xx, and emit signed
//   webhooks we verify in our route handlers.
// * For one-off scheduled events (publish a single blog post at 2026-04-26
//   09:00 Lagos time) Vercel cron is the wrong shape — you'd need a cron
//   that scans every minute. QStash lets us enqueue exactly one message
//   for the exact minute we care about.
//
// What's in this module
// ---------------------
// * `getQStash()`         — lazy singleton wrapping the official Upstash
//                            client.
// * `schedulePublish()`   — enqueue a future POST to our internal publish
//                            endpoint when an author saves a 'scheduled'
//                            post.
// * `cancelMessage()`     — cancel a previously-scheduled message when
//                            the post is edited away from 'scheduled' or
//                            deleted.
// * `verifyQStash(req)`   — verify the signature header on inbound QStash
//                            webhook requests so randoms can't fake a
//                            "publish this post now" call.
//
// Configuration
// -------------
// Reads `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, and
// `QSTASH_NEXT_SIGNING_KEY` from the env. We deliberately fail loudly if
// any are missing so misconfigured deploys never silently drop scheduled
// jobs.
// ---------------------------------------------------------------------------

import { Client, Receiver } from "@upstash/qstash"
import { getCanonicalAppOrigin } from "./push-origin"
import {
  findMatchingSchedulesForPath,
  getAllowedQStashVerifyUrls,
  normalizeSchedulePath,
} from "./qstash-reconcile"

let _client: Client | null = null
let _receiver: Receiver | null = null

export function getQStash(): Client {
  if (_client) return _client
  const token = process.env.QSTASH_TOKEN
  if (!token) {
    throw new Error(
      "[qstash] QSTASH_TOKEN is not set. Add Upstash QStash credentials in Project → Settings.",
    )
  }
  _client = new Client({ token })
  return _client
}

function getReceiver(): Receiver {
  if (_receiver) return _receiver
  const cur = process.env.QSTASH_CURRENT_SIGNING_KEY
  const next = process.env.QSTASH_NEXT_SIGNING_KEY
  if (!cur || !next) {
    throw new Error(
      "[qstash] QSTASH_CURRENT_SIGNING_KEY / QSTASH_NEXT_SIGNING_KEY are not set.",
    )
  }
  _receiver = new Receiver({ currentSigningKey: cur, nextSigningKey: next })
  return _receiver
}

// ---------------------------------------------------------------------------
// Public base URL
// ---------------------------------------------------------------------------
// QStash needs a publicly reachable URL to call back to. We prefer an
// explicit NEXT_PUBLIC_APP_URL / NEXT_PUBLIC_SITE_URL / APP_URL, then the
// canonical production domain. No Vercel environment variable is required.

export function getCanonicalQStashOrigin(): string {
  return getCanonicalAppOrigin()
}

function publicBaseUrl(): string {
  return getCanonicalQStashOrigin()
}

/**
 * Enqueue a one-off QStash message that will POST to
 * `/api/blog/publish-scheduled` exactly when `publishAt` is reached.
 *
 * Returns the QStash messageId so the caller can persist it on the
 * blog_posts row and later cancel it if the author edits/deletes.
 */
export async function schedulePublish(args: {
  postId: string
  slug: string
  publishAt: Date
}): Promise<string> {
  const qstash = getQStash()
  const url = `${publicBaseUrl()}/api/blog/publish-scheduled`

  // QStash supports both `notBefore` (unix timestamp seconds) and `delay`
  // (seconds). We use `notBefore` because authors think in absolute
  // times ("publish at 9 AM tomorrow"), not relative offsets.
  const notBefore = Math.floor(args.publishAt.getTime() / 1000)

  const res = await qstash.publishJSON({
    url,
    body: { postId: args.postId, slug: args.slug },
    notBefore,
    // Modest retry budget — our endpoint is idempotent, so a few extra
    // attempts on transient 5xx is fine but we don't want a runaway loop.
    retries: 3,
  })

  return res.messageId
}

/**
 * Enqueue an async vector-reindex job. Used by the blog editor on
 * every save / delete so the Upstash Vector index stays eventually
 * consistent with Postgres without making the editor wait for the
 * embedding round-trip on the request path.
 *
 * QStash retries on 5xx and the inbound handler is idempotent, so a
 * spurious failure here just means the index is slightly stale until
 * the retry lands — never a hard data loss.
 *
 * `op` is `"upsert"` for create/update and `"delete"` when the post is
 * being removed; the inbound handler at `/api/internal/vector/reindex-post`
 * branches on it.
 *
 * Fail-soft: if QStash itself is misconfigured (missing token) we
 * swallow the error and log it — saving a draft must never blow up
 * because the search index is unavailable.
 */
export async function enqueueVectorReindex(args: {
  op: "upsert" | "delete"
  postId: string
}): Promise<void> {
  try {
    const qstash = getQStash()
    const url = `${publicBaseUrl()}/api/internal/vector/reindex-post`
    await qstash.publishJSON({
      url,
      body: { op: args.op, postId: args.postId },
      // Indexing is cheap and idempotent — be generous with retries so
      // a flaky Upstash Vector minute doesn't drop the entry forever.
      retries: 5,
    })
  } catch (err) {
    console.warn("[qstash] enqueueVectorReindex failed:", err)
  }
}

/**
 * Cancel a previously-scheduled message. Safe to call on a stale id —
 * QStash returns 404 which we swallow.
 */
export async function cancelMessage(messageId: string | null | undefined): Promise<void> {
  if (!messageId) return
  try {
    const qstash = getQStash()
    await qstash.messages.delete(messageId)
  } catch (err) {
    // Already delivered, already cancelled, or unknown id — none of those
    // should break the user's "save" / "delete" flow.
    console.warn(`[qstash] cancelMessage(${messageId}) ignored:`, err)
  }
}

// ---------------------------------------------------------------------------
// Recurring schedules
// ---------------------------------------------------------------------------
// QStash supports persistent cron-like schedules via `schedules.create` /
// `schedules.list` / `schedules.delete`. We expose three thin wrappers
// here and keep the canonical list of "what we run on a schedule" in
// `lib/qstash-schedules.ts` so deployment + admin UI both read from the
// same source.
//
// We prefer URL-based identity over QStash's auto-generated scheduleId
// because the URL is stable across redeploys and human-readable in the
// Upstash dashboard. `upsertSchedule()` therefore lists existing
// schedules, deletes any that point at the same pathname (even across
// `www.` vs apex or older deploy origins), then creates a fresh one —
// equivalent to PUT semantics.

export type QStashScheduleSummary = {
  scheduleId: string
  destination: string
  cron: string
  createdAt: number
  paused: boolean
}

export async function listSchedules(): Promise<QStashScheduleSummary[]> {
  const qstash = getQStash()
  // The SDK returns the raw QStash payload — we narrow it to what the
  // admin UI actually displays.
  // The SDK's typings have shifted between versions; `paused` /
  // `isPaused` both show up depending on release. Cast through unknown
  // and defensively read both so the admin UI keeps rendering when the
  // SDK ships a new field name.
  const raw = (await qstash.schedules.list()) as unknown as Array<
    Record<string, unknown>
  >
  return raw.map((s) => ({
    scheduleId: String(s.scheduleId ?? ''),
    destination: String(s.destination ?? ''),
    cron: String(s.cron ?? ''),
    createdAt: typeof s.createdAt === 'number' ? s.createdAt : 0,
    paused: !!(s.isPaused ?? s.paused),
  }))
}

/**
 * Idempotent upsert: ensures there is exactly ONE schedule at this
 * (path, cron). Returns the new scheduleId. Pass an absolute path
 * (e.g. `/api/cron/broadcasts`) — we prefix the public base URL.
 */
export async function upsertSchedule(args: {
  path: string
  cron: string
  body?: unknown
  existingSchedules?: QStashScheduleSummary[]
}): Promise<string> {
  const qstash = getQStash()
  const normPath = normalizeSchedulePath(args.path)
  const destination = `${publicBaseUrl()}${normPath}`

  // Wipe EVERY existing schedule targeting the same pathname — even if it
  // was registered under a prior origin (e.g. `www.` vs apex or a legacy
  // `*.vercel.app` preview URL) or left over as a duplicate.
  const existing = args.existingSchedules ?? (await listSchedules())
  const staleMatches = findMatchingSchedulesForPath(existing, normPath)
  for (const s of staleMatches) {
    try {
      await qstash.schedules.delete(s.scheduleId)
    } catch (err) {
      console.warn(`[qstash] failed to delete stale schedule ${s.scheduleId}:`, err)
    }
  }

  // QStash signs every recurring delivery, so the inbound POST handler
  // can use the same `verifyQStash()` call as one-off messages.
  const res = await qstash.schedules.create({
    destination,
    cron: args.cron,
    body: args.body ? JSON.stringify(args.body) : undefined,
    headers: args.body
      ? { 'content-type': 'application/json' }
      : undefined,
    // Modest retries — every job we schedule is idempotent (each one
    // either no-ops or processes a small batch and updates a sent_at
    // timestamp), so 3 retries is plenty.
    retries: 3,
  })

  return res.scheduleId
}

export async function deleteSchedule(scheduleId: string): Promise<void> {
  const qstash = getQStash()
  try {
    await qstash.schedules.delete(scheduleId)
  } catch (err) {
    console.warn(`[qstash] deleteSchedule(${scheduleId}) ignored:`, err)
  }
}

/**
 * Delete multiple QStash schedules in small concurrent batches (size 4)
 * so bulk orphan pruning completes quickly without tripping API rate limits.
 */
export async function deleteSchedulesBatch(
  scheduleIds: string[],
): Promise<{ deleted: number; failed: number }> {
  const qstash = getQStash()
  const uniqueIds = Array.from(new Set(scheduleIds.filter(Boolean)))
  let deleted = 0
  let failed = 0
  const BATCH_SIZE = 4

  for (let i = 0; i < uniqueIds.length; i += BATCH_SIZE) {
    const chunk = uniqueIds.slice(i, i + BATCH_SIZE)
    const settled = await Promise.allSettled(
      chunk.map((id) => qstash.schedules.delete(id)),
    )
    for (let j = 0; j < settled.length; j++) {
      if (settled[j].status === 'fulfilled') {
        deleted++
      } else {
        failed++
        console.warn(
          `[qstash] batch delete failed for ${chunk[j]}:`,
          (settled[j] as PromiseRejectedResult).reason,
        )
      }
    }
  }

  return { deleted, failed }
}

/**
 * Verify a QStash webhook. Reads the `Upstash-Signature` header and the
 * raw body; returns true on valid signatures, false otherwise.
 *
 * Verifies cryptographically against our canonical origin URL (and its
 * apex/`www.` production counterpart when applicable) so domain-prefix
 * differences between QStash schedules and `NEXT_PUBLIC_APP_URL` never
 * silently drop legitimate scheduled jobs.
 */
export async function verifyQStash(req: Request, rawBody: string): Promise<boolean> {
  const signature = req.headers.get("upstash-signature")
  if (!signature) return false
  try {
    const receiver = getReceiver()
    const pathname = new URL(req.url).pathname
    const allowedUrls = getAllowedQStashVerifyUrls(publicBaseUrl(), pathname)
    for (const url of allowedUrls) {
      try {
        const ok = await receiver.verify({
          signature,
          body: rawBody,
          url,
        })
        if (ok) return true
      } catch {
        // Try the next canonical allowlisted URL before failing closed.
      }
    }
    return false
  } catch (err) {
    console.warn("[qstash] verify failed:", err)
    return false
  }
}
