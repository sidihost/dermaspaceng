import { consentFromCookie, CONSENT_CHANGED } from './cookie-consent'
import { REPLAY_BLOCK_SELECTOR, REPLAY_LIMITS, replayPath, type ReplayEvent } from './session-replay'
import { sanitizeReplayEvents } from './session-replay-sanitize'

export type ReplayController = { navigate: (path: string) => Promise<void>; destroy: () => void }
const allowed = () => Boolean(consentFromCookie(document.cookie)?.analytics && replayPath(location.pathname))

export function createReplayController(): ReplayController {
  let dead = false, generation = 0, stop: (() => void) | undefined
  let session: { id: string; token: string } | null = null
  let starting: Promise<void> | null = null
  let queue: ReplayEvent[] = [], queueSize = 0, seq = 0, sending = false, retries = 0
  let pending: { events: ReplayEvent[]; compressed?: Uint8Array } | null = null
  const began = Date.now()

  function discard() {
    dead = true
    stop?.(); stop = undefined
    queue = []; queueSize = 0; pending = null; session = null
  }
  async function flush(unloading = false) {
    if (dead || sending || !session || !consentFromCookie(document.cookie)?.analytics) return
    if (!pending && !queue.length) return
    if (Date.now() - began > REPLAY_LIMITS.durationMs || seq >= 500) { discard(); return }
    sending = true
    try {
      if (!pending) {
        // A slow previous request may leave thousands of small mutations.
        // Bound BOTH events and bytes; preserve the ordered remainder.
        pending = { events: queue.splice(0, REPLAY_LIMITS.eventsPerBatch) }
        queueSize = queue.reduce((n, event) => n + new TextEncoder().encode(JSON.stringify(event)).byteLength, 0)
      }
      const batch = pending
      if (!batch.compressed) {
        const raw = new TextEncoder().encode(JSON.stringify(batch.events))
        if (raw.byteLength > REPLAY_LIMITS.batchRaw) { discard(); return }
        const stream = new Blob([raw]).stream().pipeThrough(new CompressionStream('gzip'))
        batch.compressed = new Uint8Array(await new Response(stream).arrayBuffer())
      }
      if (dead || !session || !consentFromCookie(document.cookie)?.analytics) return
      if (batch.compressed.byteLength > REPLAY_LIMITS.batchGzip) { discard(); return }
      // Keepalive has a browser-wide 64 KB budget. Large snapshots use normal
      // requests; never repeatedly send an unload payload that cannot succeed.
      if (unloading && batch.compressed.byteLength > 60000) return
      const response = await fetch('/api/track/replay', {
        method: 'POST', credentials: 'same-origin',
        headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${session.token}`, 'X-Replay-Id': session.id, 'X-Replay-Seq': String(seq) },
        body: new Blob([batch.compressed as Uint8Array<ArrayBuffer>]),
        keepalive: batch.compressed.byteLength <= 60000,
      })
      if (response.ok && response.status !== 204 && (await response.json()).accepted) {
        seq++; pending = null; retries = 0
      } else { discard() }
    } catch {
      // Retain exactly the same sequence for an idempotent retry. At most three
      // attempts; never an unbounded offline queue or a mobile-data retry loop.
      if (++retries >= 3) discard()
    } finally {
      sending = false
      if (!dead && (queue.length >= REPLAY_LIMITS.eventsPerBatch || queueSize > 128 * 1024)) queueMicrotask(() => { void flush() })
    }
  }
  async function navigate(path: string) {
    const run = ++generation
    stop?.(); stop = undefined
    if (dead || !allowed() || !replayPath(path) || typeof CompressionStream === 'undefined') return
    if (!session) {
      if (!starting) starting = (async () => {
        const response = await fetch('/api/track/replay/start', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ path, width: Math.min(4096, innerWidth), height: Math.min(4096, innerHeight) }),
        })
        if (!response.ok || response.status !== 201) { discard(); return }
        const body = await response.json()
        if (!dead && allowed()) session = body
      })()
      try { await starting } catch { discard() }
    }
    if (dead || !session || run !== generation || !allowed()) return
    try {
      const { record } = await import('@rrweb/record')
      if (dead || run !== generation || !allowed()) return
      const recordStop = record({
        maskAllInputs: true, maskTextSelector: '*',
        maskTextFn: text => text.replace(/\S/g, '*'),
        maskInputFn: () => '',
        blockSelector: REPLAY_BLOCK_SELECTOR,
        slimDOMOptions: 'all', inlineStylesheet: true, inlineImages: false,
        collectFonts: false, recordCanvas: false, recordCrossOriginIframes: false,
        sampling: { mousemove: 200, scroll: 250 },
        emit(raw) {
          if (dead || !allowed() || run !== generation) return
          const event = raw as ReplayEvent
          // rrweb's Meta.href is normally a complete URL: replace, don't trim.
          if (event.type === 4) event.data.href = replayPath(location.pathname)
          try {
            for (const safe of sanitizeReplayEvents([event], location.origin)) {
              const bytes = new TextEncoder().encode(JSON.stringify(safe)).byteLength
              if (queueSize + bytes > REPLAY_LIMITS.batchRaw) { discard(); return }
              queue.push(safe); queueSize += bytes
            }
            if (queueSize > 128 * 1024) queueMicrotask(() => { void flush() })
          } catch { discard() }
        },
      })
      // rrweb emits its initial snapshot synchronously. It may have caused
      // discard() before record() returned its listener cleanup callback.
      if (dead || run !== generation || !allowed()) { recordStop?.(); return }
      stop = recordStop
      record.addCustomEvent('route', { path })
    } catch { discard() }
  }
  const onHide = () => { if (document.visibilityState === 'hidden') void flush(true) }
  const onPageHide = () => { void flush(true); stop?.(); stop = undefined }
  const onPageShow = (e: PageTransitionEvent) => { if (e.persisted && !dead) void navigate(location.pathname) }
  const onConsent = () => { if (!consentFromCookie(document.cookie)?.analytics) discard() }
  const timer = window.setInterval(() => {
    if (!consentFromCookie(document.cookie)?.analytics) { discard(); return }
    void flush()
  }, 10000)
  const switchTimer = window.setInterval(async () => {
    if (dead) return
    try {
      const response = await fetch('/api/track/replay/config', { cache: 'no-store' })
      if (!response.ok || !(await response.json()).enabled) discard()
    } catch { discard() }
  }, 30000)
  document.addEventListener('visibilitychange', onHide)
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('pageshow', onPageShow)
  window.addEventListener(CONSENT_CHANGED, onConsent)
  return {
    navigate,
    destroy() {
      // Unmount/withdrawal discards, it does NOT upload a final batch.
      discard(); clearInterval(timer); clearInterval(switchTimer)
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', onPageHide)
      window.removeEventListener('pageshow', onPageShow)
      window.removeEventListener(CONSENT_CHANGED, onConsent)
    },
  }
}
