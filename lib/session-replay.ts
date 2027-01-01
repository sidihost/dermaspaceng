/** Small shared contract. Recorder, CSS parser and replay runtime stay lazy. */
export const REPLAY_LIMITS = {
  batchRaw: 2 * 1024 * 1024, batchGzip: 192 * 1024,
  sessionRaw: 16 * 1024 * 1024, sessionGzip: 4 * 1024 * 1024,
  durationMs: 15 * 60 * 1000, eventsPerBatch: 4000, sessionsPerDay: 2000,
} as const
export type ReplayEvent = { type: number; timestamp: number; data: Record<string, any> }
export type ReplaySettings = {
  available: boolean; enabled: boolean; retentionDays: number; dailyLimitMb: number; usedBytesToday: number
}
export type ReplaySummary = {
  id: string; user_id: string | null; customer_name: string | null
  started_at: string; last_event_at: string; duration_ms: number; entry_path: string
  device: 'phone' | 'desktop'; width: number; height: number
  page_count: number; event_count: number; compressed_bytes: number
}
export const REPLAY_OFF: ReplaySettings = {
  available: false, enabled: false, retentionDays: 7, dailyLimitMb: 100, usedBytesToday: 0,
}
/** Explicit public route families; never query strings, fragments or referrers. */
export function replayPath(value: unknown): string | null {
  if (typeof value !== 'string' || value.length > 180 || /[?#%\\\s]/.test(value)) return null
  if (['/', '/services', '/blog', '/about', '/contact', '/gallery', '/locations', '/cookies', '/privacy', '/terms', '/laser-tech', '/packages'].includes(value)) return value
  if (/^\/(?:services|blog)\/[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value) && value !== '/blog/for-you') return value
  return null
}
export const REPLAY_BLOCK_SELECTOR = [
  'form', 'input', 'textarea', 'select', 'button[role="combobox"]', '[contenteditable]',
  'iframe', 'canvas', 'video', 'audio', 'object', 'embed', '[role="dialog"]',
  '[role="log"]', '[aria-live]', '[data-replay-block]', '.rr-block',
].join(',')
export function replayDuration(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}
export function replayBytes(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`
}
