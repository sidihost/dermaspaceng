/**
 * Pure helpers for tracking, sanitizing, and summarizing user signup journeys
 * so admins can see every step a user took during signup, where they stopped,
 * and any client or server errors they encountered.
 */

export const SIGNUP_STEPS = [
  'details',
  'gender',
  'terms',
  'verify_email',
  'completed',
  'social',
] as const

export type SignupStep = (typeof SIGNUP_STEPS)[number]

export const SIGNUP_EVENT_TYPES = [
  'page_opened',
  'step_completed',
  'step_back',
  'validation_error',
  'social_started',
  'submit_started',
  'submit_error',
  'account_created',
  'otp_send_failed',
  'otp_resent',
  'otp_resend_failed',
  'otp_error',
  'signup_completed',
  'abandoned',
] as const

export type SignupEventType = (typeof SIGNUP_EVENT_TYPES)[number]

/** Events that the public client endpoint is permitted to submit. */
export const CLIENT_ALLOWED_SIGNUP_EVENTS = new Set<SignupEventType>([
  'page_opened',
  'step_completed',
  'step_back',
  'validation_error',
  'social_started',
  'abandoned',
])

export const ERROR_SIGNUP_EVENTS = new Set<SignupEventType>([
  'validation_error',
  'submit_error',
  'otp_send_failed',
  'otp_resend_failed',
  'otp_error',
])

export const SIGNUP_STEP_ORDER: Record<SignupStep, number> = {
  details: 1,
  social: 1,
  gender: 2,
  terms: 3,
  verify_email: 4,
  completed: 5,
}

export const SIGNUP_STEP_LABELS: Record<SignupStep, string> = {
  details: 'Step 1 · Account details',
  gender: 'Step 2 · Personalization',
  terms: 'Step 3 · Terms & captcha',
  verify_email: 'Step 4 · Email verification',
  completed: 'Completed',
  social: 'Social sign-up',
}

export const SIGNUP_EVENT_LABELS: Record<SignupEventType, string> = {
  page_opened: 'Opened sign-up page',
  step_completed: 'Completed step',
  step_back: 'Went back a step',
  validation_error: 'Form validation error',
  social_started: 'Started social sign-up',
  submit_started: 'Submitted registration',
  submit_error: 'Registration failed',
  account_created: 'Account created · code sent',
  otp_send_failed: 'Verification email failed',
  otp_resent: 'Resent verification code',
  otp_resend_failed: 'Resend code failed',
  otp_error: 'Verification code error',
  signup_completed: 'Email verified · sign-up complete',
  abandoned: 'Left sign-up page',
}

export interface RawSignupJourneyRow {
  id: number | string
  attempt_id: string
  user_id?: string | null
  email?: string | null
  full_name?: string | null
  step: string
  event_type: string
  error_code?: string | null
  error_message?: string | null
  metadata?: Record<string, unknown> | null
  ip_address?: string | null
  user_agent?: string | null
  created_at: string | Date
}

export interface SanitizedSignupEventInput {
  attemptId: string
  userId: string | null
  email: string | null
  fullName: string | null
  step: SignupStep
  eventType: SignupEventType
  errorCode: string | null
  errorMessage: string | null
  metadata: Record<string, string | number | boolean>
  ipAddress: string | null
  userAgent: string | null
}

export interface SignupJourneyTimelineItem {
  id: string
  step: SignupStep
  stepLabel: string
  eventType: SignupEventType
  label: string
  isError: boolean
  errorCode: string | null
  errorMessage: string | null
  metadata: Record<string, unknown>
  createdAt: string
}

export type SignupJourneyStatus = 'completed' | 'error' | 'stopped' | 'in_progress'

export interface SignupJourneySummary {
  attemptId: string
  userId: string | null
  email: string | null
  fullName: string | null
  displayName: string
  ipAddress: string | null
  userAgent: string | null
  startedAt: string
  lastActivityAt: string
  durationSec: number
  currentStep: SignupStep
  currentStepLabel: string
  furthestStep: SignupStep
  furthestStepLabel: string
  stoppedAtLabel: string
  status: SignupJourneyStatus
  errorCount: number
  latestError: {
    message: string
    code: string | null
    step: SignupStep
    stepLabel: string
    createdAt: string
  } | null
  events: SignupJourneyTimelineItem[]
}

export interface SignupJourneyStats {
  total: number
  completed: number
  stopped: number
  withErrors: number
  inProgress: number
}

const ATTEMPT_ID_REGEX = /^[a-zA-Z0-9_-]{8,80}$/
const SAFE_METADATA_KEYS = new Set([
  'field',
  'provider',
  'method',
  'fromStep',
  'toStep',
  'httpStatus',
  'reason',
  'countryCode',
  'strengthLabel',
  'hasPhone',
  'hasDob',
])
const SENSITIVE_KEY_PATTERN = /pass|secret|token|otp|captcha|cookie|auth|credential|hash/i

function cleanString(value: unknown, maxLen: number): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.replace(/[\u0000-\u001F\u007F]+/g, ' ').trim()
  if (!trimmed) return null
  return trimmed.slice(0, maxLen)
}

export function isValidSignupStep(step: unknown): step is SignupStep {
  return typeof step === 'string' && (SIGNUP_STEPS as readonly string[]).includes(step)
}

export function isValidSignupEventType(eventType: unknown): eventType is SignupEventType {
  return (
    typeof eventType === 'string' &&
    (SIGNUP_EVENT_TYPES as readonly string[]).includes(eventType)
  )
}

export function normalizeAttemptId(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  return ATTEMPT_ID_REGEX.test(trimmed) ? trimmed : null
}

/**
 * Strips any potentially sensitive fields (passwords, OTP codes, tokens, etc.)
 * and caps string lengths before anything reaches Postgres.
 */
export function sanitizeSignupMetadata(
  raw: unknown,
): Record<string, string | number | boolean> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {}
  const out: Record<string, string | number | boolean> = {}
  for (const [key, val] of Object.entries(raw as Record<string, unknown>)) {
    if (!SAFE_METADATA_KEYS.has(key) || SENSITIVE_KEY_PATTERN.test(key)) continue
    if (typeof val === 'string') {
      const cleaned = cleanString(val, 120)
      if (cleaned) out[key] = cleaned
    } else if (typeof val === 'number' && Number.isFinite(val)) {
      out[key] = val
    } else if (typeof val === 'boolean') {
      out[key] = val
    }
  }
  return out
}

export function sanitizeSignupEventInput(
  raw: {
    attemptId?: unknown
    userId?: unknown
    email?: unknown
    fullName?: unknown
    step?: unknown
    eventType?: unknown
    errorCode?: unknown
    errorMessage?: unknown
    metadata?: unknown
    ipAddress?: unknown
    userAgent?: unknown
  },
  opts?: { clientOnly?: boolean },
): SanitizedSignupEventInput | null {
  const attemptId = normalizeAttemptId(raw.attemptId)
  if (!attemptId) return null

  if (!isValidSignupStep(raw.step) || !isValidSignupEventType(raw.eventType)) {
    return null
  }

  if (opts?.clientOnly && !CLIENT_ALLOWED_SIGNUP_EVENTS.has(raw.eventType)) {
    return null
  }

  const rawEmail = cleanString(raw.email, 254)
  const email = rawEmail ? rawEmail.toLowerCase() : null

  return {
    attemptId,
    userId: opts?.clientOnly ? null : cleanString(raw.userId, 80),
    email,
    fullName: cleanString(raw.fullName, 120),
    step: raw.step,
    eventType: raw.eventType,
    errorCode: cleanString(raw.errorCode, 64),
    errorMessage: cleanString(raw.errorMessage, 300),
    metadata: sanitizeSignupMetadata(raw.metadata),
    ipAddress: cleanString(raw.ipAddress, 64),
    userAgent: cleanString(raw.userAgent, 300),
  }
}

export function getStepLabel(step: string): string {
  return isValidSignupStep(step) ? SIGNUP_STEP_LABELS[step] : step
}

export function getEventLabel(eventType: string, metadata?: Record<string, unknown>): string {
  if (!isValidSignupEventType(eventType)) return eventType
  if (eventType === 'social_started' && typeof metadata?.provider === 'string') {
    return `Started sign-up with ${metadata.provider}`
  }
  if (eventType === 'step_completed' && typeof metadata?.toStep === 'string' && isValidSignupStep(metadata.toStep)) {
    return `Moved to ${SIGNUP_STEP_LABELS[metadata.toStep]}`
  }
  return SIGNUP_EVENT_LABELS[eventType]
}

const INACTIVITY_STOP_MS = 15 * 60 * 1000 // 15 minutes without activity -> stopped

/**
 * Groups flat signup journey rows by attemptId into ordered user journeys
 * with clear status, furthest step, where they stopped, and error details.
 */
export function buildSignupJourneys(
  rows: RawSignupJourneyRow[],
  nowMs: number = Date.now(),
): SignupJourneySummary[] {
  const grouped = new Map<string, RawSignupJourneyRow[]>()

  for (const row of rows) {
    const key =
      row.attempt_id?.trim() ||
      (row.email ? `email:${row.email.toLowerCase().trim()}` : `event:${row.id}`)
    const list = grouped.get(key)
    if (list) {
      list.push(row)
    } else {
      grouped.set(key, [row])
    }
  }

  const summaries: SignupJourneySummary[] = []

  for (const [attemptId, attemptRows] of grouped.entries()) {
    const sorted = [...attemptRows].sort((a, b) => {
      const ta = new Date(a.created_at).getTime()
      const tb = new Date(b.created_at).getTime()
      if (ta !== tb) return ta - tb
      return Number(a.id) - Number(b.id)
    })

    let userId: string | null = null
    let email: string | null = null
    let fullName: string | null = null
    let ipAddress: string | null = null
    let userAgent: string | null = null

    let furthestStep: SignupStep = 'details'
    let currentStep: SignupStep = 'details'
    let completed = false
    let abandoned = false
    let errorCount = 0
    let latestError: SignupJourneySummary['latestError'] = null
    let lastNonAbandonedEvent: SignupEventType | null = null

    const timeline: SignupJourneyTimelineItem[] = []

    for (const row of sorted) {
      const step: SignupStep = isValidSignupStep(row.step) ? row.step : 'details'
      const eventType: SignupEventType = isValidSignupEventType(row.event_type)
        ? row.event_type
        : 'page_opened'
      const createdAtIso = new Date(row.created_at).toISOString()
      const meta = row.metadata && typeof row.metadata === 'object' ? row.metadata : {}

      if (row.user_id) userId = row.user_id
      if (row.email) email = row.email.toLowerCase()
      if (row.full_name) fullName = row.full_name
      if (row.ip_address) ipAddress = row.ip_address
      if (row.user_agent) userAgent = row.user_agent

      currentStep = step
      if (SIGNUP_STEP_ORDER[step] >= SIGNUP_STEP_ORDER[furthestStep]) {
        furthestStep = step
      }

      if (eventType === 'signup_completed') {
        completed = true
        furthestStep = 'completed'
        currentStep = 'completed'
      }
      if (eventType === 'abandoned') {
        abandoned = true
      } else {
        lastNonAbandonedEvent = eventType
      }

      const isError = ERROR_SIGNUP_EVENTS.has(eventType)
      if (isError) {
        errorCount += 1
        latestError = {
          message: row.error_message || getEventLabel(eventType, meta),
          code: row.error_code ?? null,
          step,
          stepLabel: SIGNUP_STEP_LABELS[step],
          createdAt: createdAtIso,
        }
      }

      timeline.push({
        id: String(row.id),
        step,
        stepLabel: SIGNUP_STEP_LABELS[step],
        eventType,
        label: getEventLabel(eventType, meta),
        isError,
        errorCode: row.error_code ?? null,
        errorMessage: row.error_message ?? null,
        metadata: meta,
        createdAt: createdAtIso,
      })
    }

    const startedAt = timeline[0]?.createdAt ?? new Date(nowMs).toISOString()
    const lastActivityAt =
      timeline[timeline.length - 1]?.createdAt ?? startedAt
    const durationSec = Math.max(
      0,
      Math.round(
        (new Date(lastActivityAt).getTime() - new Date(startedAt).getTime()) /
          1000,
      ),
    )

    const idleMs = nowMs - new Date(lastActivityAt).getTime()

    let status: SignupJourneyStatus
    if (completed) {
      status = 'completed'
    } else if (lastNonAbandonedEvent && ERROR_SIGNUP_EVENTS.has(lastNonAbandonedEvent)) {
      status = 'error'
    } else if (abandoned || idleMs > INACTIVITY_STOP_MS) {
      status = 'stopped'
    } else {
      status = 'in_progress'
    }

    const stoppedAtLabel = completed
      ? 'Completed sign-up'
      : `Stopped at ${SIGNUP_STEP_LABELS[currentStep]}`

    const displayName = fullName || email || 'Anonymous visitor'

    summaries.push({
      attemptId,
      userId,
      email,
      fullName,
      displayName,
      ipAddress,
      userAgent,
      startedAt,
      lastActivityAt,
      durationSec,
      currentStep,
      currentStepLabel: SIGNUP_STEP_LABELS[currentStep],
      furthestStep,
      furthestStepLabel: SIGNUP_STEP_LABELS[furthestStep],
      stoppedAtLabel,
      status,
      errorCount,
      latestError,
      events: timeline,
    })
  }

  return summaries.sort(
    (a, b) =>
      new Date(b.lastActivityAt).getTime() -
      new Date(a.lastActivityAt).getTime(),
  )
}

export function computeSignupJourneyStats(
  journeys: SignupJourneySummary[],
): SignupJourneyStats {
  let completed = 0
  let stopped = 0
  let withErrors = 0
  let inProgress = 0

  for (const j of journeys) {
    if (j.status === 'completed') completed += 1
    else if (j.status === 'stopped') stopped += 1
    else if (j.status === 'in_progress') inProgress += 1
    if (j.errorCount > 0 || j.status === 'error') withErrors += 1
  }

  return {
    total: journeys.length,
    completed,
    stopped,
    withErrors,
    inProgress,
  }
}

export function filterSignupJourneys(
  journeys: SignupJourneySummary[],
  filters: { q?: string; status?: string; step?: string },
): SignupJourneySummary[] {
  const q = (filters.q || '').trim().toLowerCase()
  const status = (filters.status || 'all').trim().toLowerCase()
  const step = (filters.step || 'all').trim().toLowerCase()

  return journeys.filter((j) => {
    if (status !== 'all') {
      if (status === 'has_errors') {
        if (j.errorCount === 0) return false
      } else if (j.status !== status) {
        return false
      }
    }
    if (step !== 'all' && j.currentStep !== step) {
      return false
    }
    if (q) {
      const haystack = [
        j.displayName,
        j.email || '',
        j.ipAddress || '',
        j.latestError?.message || '',
        j.stoppedAtLabel,
        ...j.events.map((e) => e.errorMessage || ''),
      ]
        .join(' ')
        .toLowerCase()
      if (!haystack.includes(q)) return false
    }
    return true
  })
}
