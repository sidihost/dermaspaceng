/**
 * Pure session reconstruction & timeline aggregation for the Admin Activity Detail page.
 *
 * Combines authentication events (`auth_audit_chain`), session rows (`sessions`),
 * page views (`page_views`), and dwell telemetry (`spa_rec_behaviors`) for a single
 * user ID into a continuous daily timeline of session frequency and duration.
 */

export interface AuthEventInput {
  id: number
  eventType: string
  createdAt: string
}

export interface SessionRecordInput {
  id: string
  createdAt: string
  expiresAt?: string | null
}

export interface PageViewInput {
  createdAt: string
}

export interface DwellBehaviorInput {
  createdAt: string
  dwellMs: number
}

export interface ReconstructedSession {
  startedAt: string
  endedAt: string
  durationMins: number
  source: 'auth' | 'session' | 'activity'
  explicitLogout: boolean
}

export interface SessionTimelinePoint {
  /** YYYY-MM-DD (UTC) */
  date: string
  /** Short axis label, e.g. "Nov 28" */
  label: string
  /** Full date label for tooltips, e.g. "Sat, Nov 28, 2026" */
  fullDate: string
  /** Number of sessions started on this day */
  sessions: number
  /** Sum of session durations (minutes) on this day */
  totalDurationMins: number
  /** Average session duration (minutes) on this day */
  avgDurationMins: number
  /** Failed sign-in attempts on this day */
  failedAttempts: number
}

export interface SessionTimelineSummary {
  totalSessions: number
  totalDurationMins: number
  avgDurationMins: number
  longestSessionMins: number
  activeDays: number
  peakDay: {
    date: string
    label: string
    sessions: number
  } | null
}

export interface UserSessionTimelinePayload {
  userId: string
  windowDays: number
  points: SessionTimelinePoint[]
  summary: SessionTimelineSummary
  recentSessions: ReconstructedSession[]
}

const SESSION_GAP_MS = 30 * 60 * 1000 // 30-minute inactivity split
const SIGNIN_DEDUPE_MS = 2 * 60 * 1000 // merge auth signin + session row within 2 min
const MAX_EXPLICIT_SESSION_MS = 12 * 60 * 60 * 1000 // cap explicit signin->logout at 12h
const MAX_INFERRED_SESSION_MS = 4 * 60 * 60 * 1000 // cap inferred sessions at 4h
const DEFAULT_SINGLE_EVENT_MINS = 5 // minimum meaningful active span for a login without follow-up telemetry

const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

function toUtcDateKey(ms: number): string {
  const d = new Date(ms)
  const y = d.getUTCFullYear()
  const m = String(d.getUTCMonth() + 1).padStart(2, '0')
  const day = String(d.getUTCDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function formatAxisLabel(dateKey: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  if (!m) return dateKey
  const monthIdx = Math.max(0, Math.min(11, Number(m[2]) - 1))
  return `${MONTH_SHORT[monthIdx]} ${Number(m[3])}`
}

function formatFullDateLabel(dateKey: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey)
  if (!m) return dateKey
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])))
  const wk = WEEKDAY_SHORT[d.getUTCDay()]
  const mon = MONTH_SHORT[d.getUTCMonth()]
  return `${wk}, ${mon} ${d.getUTCDate()}, ${d.getUTCFullYear()}`
}

function parseMs(iso: string | null | undefined): number | null {
  if (!iso) return null
  const ms = new Date(iso).getTime()
  return Number.isFinite(ms) ? ms : null
}

/**
 * Formats a duration in minutes into a concise human-readable string (e.g. "24m", "1h 15m").
 */
export function formatDurationMins(mins: number): string {
  const safe = Math.max(0, Math.round(mins))
  if (safe === 0) return '0m'
  if (safe < 60) return `${safe}m`
  const h = Math.floor(safe / 60)
  const rem = safe % 60
  return rem === 0 ? `${h}h` : `${h}h ${rem}m`
}

/**
 * Reconstructs individual user sessions (start, end, duration in minutes)
 * from auth ledger events, session rows, page views, and dwell behavior telemetry.
 */
export function reconstructUserSessions(input: {
  authEvents: AuthEventInput[]
  sessions?: SessionRecordInput[]
  pageViews?: PageViewInput[]
  behaviors?: DwellBehaviorInput[]
  nowMs?: number
}): ReconstructedSession[] {
  const nowMs = input.nowMs ?? Date.now()

  // Sort activity timestamps (page views + dwell telemetry) ascending
  const activityPoints: Array<{ ms: number; dwellMs: number }> = []
  for (const pv of input.pageViews ?? []) {
    const ms = parseMs(pv.createdAt)
    if (ms !== null && ms <= nowMs) {
      activityPoints.push({ ms, dwellMs: 60_000 })
    }
  }
  for (const b of input.behaviors ?? []) {
    const ms = parseMs(b.createdAt)
    if (ms !== null && ms <= nowMs) {
      const dwell = Math.max(15_000, Math.min(30 * 60 * 1000, Number(b.dwellMs) || 30_000))
      activityPoints.push({ ms, dwellMs: dwell })
    }
  }
  activityPoints.sort((a, b) => a.ms - b.ms)

  // Extract sign-in and logout events from auth_audit_chain
  const authStarts: number[] = []
  const logouts: number[] = []
  for (const ev of input.authEvents) {
    const ms = parseMs(ev.createdAt)
    if (ms === null || ms > nowMs) continue
    if (ev.eventType === 'signin' || ev.eventType === 'signup') {
      authStarts.push(ms)
    } else if (ev.eventType === 'logout') {
      logouts.push(ms)
    }
  }
  authStarts.sort((a, b) => a - b)
  logouts.sort((a, b) => a - b)

  // Merge session rows that don't overlap an auth_audit_chain signin within 2 minutes
  const sessionStarts: Array<{ ms: number; source: 'auth' | 'session' }> = authStarts.map(
    (ms) => ({ ms, source: 'auth' }),
  )
  for (const s of input.sessions ?? []) {
    const ms = parseMs(s.createdAt)
    if (ms === null || ms > nowMs) continue
    const duplicate = sessionStarts.some((existing) => Math.abs(existing.ms - ms) <= SIGNIN_DEDUPE_MS)
    if (!duplicate) {
      sessionStarts.push({ ms, source: 'session' })
    }
  }
  sessionStarts.sort((a, b) => a.ms - b.ms)

  const reconstructed: ReconstructedSession[] = []
  const consumedActivityIndices = new Set<number>()
  let logoutCursor = 0

  for (let i = 0; i < sessionStarts.length; i++) {
    const startMs = sessionStarts[i].ms
    const nextStartMs = i + 1 < sessionStarts.length ? sessionStarts[i + 1].ms : Infinity

    // Find first logout occurring after startMs and before the next session start
    while (logoutCursor < logouts.length && logouts[logoutCursor] <= startMs) {
      logoutCursor++
    }
    let matchedLogoutMs: number | null = null
    if (
      logoutCursor < logouts.length &&
      logouts[logoutCursor] < nextStartMs &&
      logouts[logoutCursor] - startMs <= MAX_EXPLICIT_SESSION_MS
    ) {
      matchedLogoutMs = logouts[logoutCursor]
      logoutCursor++
    }

    // Collect contiguous activity points attached to this login session
    const hardEndCap = matchedLogoutMs ?? Math.min(nextStartMs, startMs + MAX_INFERRED_SESSION_MS)
    let lastActiveMs = startMs
    let lastDwellMs = 0
    for (let idx = 0; idx < activityPoints.length; idx++) {
      const pt = activityPoints[idx]
      if (pt.ms < startMs - 60_000) continue
      if (pt.ms > hardEndCap) break
      // Stop extending if there was a >30m inactivity gap and no explicit logout bridges it
      if (!matchedLogoutMs && pt.ms - lastActiveMs > SESSION_GAP_MS) break
      consumedActivityIndices.add(idx)
      if (pt.ms >= lastActiveMs) {
        lastActiveMs = pt.ms
        lastDwellMs = pt.dwellMs
      }
    }

    let endMs: number
    let explicitLogout = false
    if (matchedLogoutMs !== null) {
      endMs = Math.max(matchedLogoutMs, lastActiveMs)
      explicitLogout = true
    } else if (lastActiveMs > startMs || lastDwellMs > 0) {
      endMs = Math.min(hardEndCap, lastActiveMs + Math.max(60_000, lastDwellMs))
    } else {
      // Login without explicit logout or follow-up telemetry: use bounded elapsed or baseline 5m
      const elapsedMs = Math.max(60_000, nowMs - startMs)
      endMs = startMs + Math.min(elapsedMs, DEFAULT_SINGLE_EVENT_MINS * 60_000)
    }

    const durationMins = Math.max(1, Math.round((endMs - startMs) / 60_000))
    reconstructed.push({
      startedAt: new Date(startMs).toISOString(),
      endedAt: new Date(endMs).toISOString(),
      durationMins,
      source: sessionStarts[i].source,
      explicitLogout,
    })
  }

  // Cluster remaining unconsumed activity points (returning cookie-authenticated sessions)
  let clusterStart: number | null = null
  let clusterEnd: number | null = null
  let clusterLastDwell = 60_000

  const flushCluster = () => {
    if (clusterStart === null || clusterEnd === null) return
    const endWithDwell = Math.min(
      clusterStart + MAX_INFERRED_SESSION_MS,
      clusterEnd + Math.max(60_000, clusterLastDwell),
    )
    const durationMins = Math.max(1, Math.round((endWithDwell - clusterStart) / 60_000))
    reconstructed.push({
      startedAt: new Date(clusterStart).toISOString(),
      endedAt: new Date(endWithDwell).toISOString(),
      durationMins,
      source: 'activity',
      explicitLogout: false,
    })
    clusterStart = null
    clusterEnd = null
  }

  for (let idx = 0; idx < activityPoints.length; idx++) {
    if (consumedActivityIndices.has(idx)) continue
    const pt = activityPoints[idx]
    if (clusterStart === null || clusterEnd === null) {
      clusterStart = pt.ms
      clusterEnd = pt.ms
      clusterLastDwell = pt.dwellMs
    } else if (pt.ms - clusterEnd <= SESSION_GAP_MS) {
      clusterEnd = pt.ms
      clusterLastDwell = pt.dwellMs
    } else {
      flushCluster()
      clusterStart = pt.ms
      clusterEnd = pt.ms
      clusterLastDwell = pt.dwellMs
    }
  }
  flushCluster()

  reconstructed.sort((a, b) => new Date(a.startedAt).getTime() - new Date(b.startedAt).getTime())
  return reconstructed
}

/**
 * Aggregates reconstructed sessions and failed attempts into a continuous
 * day-by-day timeline array covering `windowDays` ending at `nowMs`.
 */
export function buildUserSessionTimeline(input: {
  userId: string
  authEvents: AuthEventInput[]
  sessions?: SessionRecordInput[]
  pageViews?: PageViewInput[]
  behaviors?: DwellBehaviorInput[]
  windowDays?: number
  nowMs?: number
}): UserSessionTimelinePayload {
  const windowDays = Math.max(7, Math.min(60, input.windowDays ?? 30))
  const nowMs = input.nowMs ?? Date.now()
  const reconstructed = reconstructUserSessions({
    authEvents: input.authEvents,
    sessions: input.sessions,
    pageViews: input.pageViews,
    behaviors: input.behaviors,
    nowMs,
  })

  // Build continuous day buckets (UTC midnight aligned)
  const todayUtcStart = Date.UTC(
    new Date(nowMs).getUTCFullYear(),
    new Date(nowMs).getUTCMonth(),
    new Date(nowMs).getUTCDate(),
  )
  const dayMs = 24 * 60 * 60 * 1000
  const buckets = new Map<
    string,
    { sessions: number; totalDurationMins: number; failedAttempts: number }
  >()
  const orderedKeys: string[] = []

  for (let i = windowDays - 1; i >= 0; i--) {
    const key = toUtcDateKey(todayUtcStart - i * dayMs)
    orderedKeys.push(key)
    buckets.set(key, { sessions: 0, totalDurationMins: 0, failedAttempts: 0 })
  }

  let totalSessions = 0
  let totalDurationMins = 0
  let longestSessionMins = 0

  for (const s of reconstructed) {
    const ms = parseMs(s.startedAt)
    if (ms === null) continue
    const key = toUtcDateKey(ms)
    const bucket = buckets.get(key)
    if (!bucket) continue
    bucket.sessions += 1
    bucket.totalDurationMins += s.durationMins
    totalSessions += 1
    totalDurationMins += s.durationMins
    if (s.durationMins > longestSessionMins) longestSessionMins = s.durationMins
  }

  for (const ev of input.authEvents) {
    if (ev.eventType !== 'signin_failed') continue
    const ms = parseMs(ev.createdAt)
    if (ms === null) continue
    const bucket = buckets.get(toUtcDateKey(ms))
    if (bucket) bucket.failedAttempts += 1
  }

  const points: SessionTimelinePoint[] = []
  let activeDays = 0
  let peakDay: SessionTimelineSummary['peakDay'] = null

  for (const key of orderedKeys) {
    const b = buckets.get(key)!
    const avgDurationMins =
      b.sessions > 0 ? Math.round((b.totalDurationMins / b.sessions) * 10) / 10 : 0
    if (b.sessions > 0) activeDays += 1
    const label = formatAxisLabel(key)
    if (b.sessions > 0 && (!peakDay || b.sessions > peakDay.sessions)) {
      peakDay = { date: key, label, sessions: b.sessions }
    }
    points.push({
      date: key,
      label,
      fullDate: formatFullDateLabel(key),
      sessions: b.sessions,
      totalDurationMins: b.totalDurationMins,
      avgDurationMins,
      failedAttempts: b.failedAttempts,
    })
  }

  const avgDurationMins =
    totalSessions > 0 ? Math.round((totalDurationMins / totalSessions) * 10) / 10 : 0

  const windowStartMs = todayUtcStart - (windowDays - 1) * dayMs
  const recentSessions = reconstructed
    .filter((s) => (parseMs(s.startedAt) ?? 0) >= windowStartMs)
    .slice(-15)
    .reverse()

  return {
    userId: input.userId,
    windowDays,
    points,
    summary: {
      totalSessions,
      totalDurationMins,
      avgDurationMins,
      longestSessionMins,
      activeDays,
      peakDay,
    },
    recentSessions,
  }
}

/**
 * Slices a 30-day timeline payload down to a shorter view (e.g., last 14 days)
 * and recomputes summary metrics accurately for the selected window.
 */
export function sliceSessionTimeline(
  points: SessionTimelinePoint[],
  days: number,
): { points: SessionTimelinePoint[]; summary: SessionTimelineSummary } {
  const sliced = points.slice(-Math.max(1, days))
  let totalSessions = 0
  let totalDurationMins = 0
  let activeDays = 0
  let peakDay: SessionTimelineSummary['peakDay'] = null

  for (const p of sliced) {
    totalSessions += p.sessions
    totalDurationMins += p.totalDurationMins
    if (p.sessions > 0) {
      activeDays += 1
      if (!peakDay || p.sessions > peakDay.sessions) {
        peakDay = { date: p.date, label: p.label, sessions: p.sessions }
      }
    }
  }

  return {
    points: sliced,
    summary: {
      totalSessions,
      totalDurationMins,
      avgDurationMins:
        totalSessions > 0 ? Math.round((totalDurationMins / totalSessions) * 10) / 10 : 0,
      longestSessionMins: sliced.reduce(
        (max, p) => Math.max(max, Math.round(p.avgDurationMins)),
        0,
      ),
      activeDays,
      peakDay,
    },
  }
}
