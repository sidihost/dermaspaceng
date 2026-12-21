'use client'

/**
 * Admin login-activity detail page.
 *
 * A single authentication event from the tamper-evident ledger, opened
 * from a row on /admin/activity (Login activity tab).
 *
 * Strict Dermaspace visual language:
 *   • Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB),
 *     flat white surfaces, and 1px hairline borders.
 *   • ZERO gradients, ZERO shadows, ZERO Sparkles or Zap icons.
 *
 * Layout (2026-12 redesign):
 *   1. Toolbar: back to the list, newer/older navigation, Copy JSON,
 *      and the person's profile.
 *   2. Summary card: a verdict ribbon, then who did what (Playfair
 *      headline), when (Africa/Lagos time), and a four-fact strip
 *      (device, browser, IP, outcome) with copyable identifiers.
 *   3. Main column: grouped session details (device, network, sign-in),
 *      the session chart, and the account's recent auth timeline.
 *   4. Right rail: security signals, the hash chain, record metadata.
 *
 * Read path: GET /api/admin/activity/logins/[id] (SWR, no focus refetch).
 * All displayed times are Africa/Lagos (WAT); the UTC ISO value stays
 * in the metadata card and the copied JSON.
 */

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import useSWR from 'swr'
import {
  ArrowLeft,
  ArrowUpRight,
  AlertCircle,
  LogIn,
  LogOut,
  UserPlus,
  KeyRound,
  ShieldAlert,
  ShieldCheck,
  Activity,
  Globe,
  Monitor,
  Smartphone,
  Tablet,
  Mail,
  Copy,
  Check,
  Clock,
  Fingerprint,
  Link2,
  CalendarDays,
  User as UserIcon,
  ChevronLeft,
  ChevronRight,
  FileText,
  Lock,
  Network,
  Loader2,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Skeleton } from '@/components/ui/skeleton'
import { SessionTimelineChart } from '@/components/charts/session-timeline-chart'
import type { UserSessionTimelinePayload } from '@/lib/activity-session-timeline'

interface EventDetail {
  id: number
  eventType: string
  userId: string | null
  userName: string
  userEmail: string | null
  userRole: string | null
  userAvatarUrl: string | null
  userCreatedAt: string | null
  ipAddress: string | null
  userAgent: string | null
  eventData: Record<string, unknown>
  createdAt: string
  prevHash: string | null
  thisHash: string | null
}

interface TimelineItem {
  id: number
  eventType: string
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
  eventData: Record<string, unknown>
}

interface DetailResponse {
  success: boolean
  event: EventDetail
  integrity: { chainLinkIntact: boolean; predecessorHash: string | null; isGenesis: boolean }
  timeline: TimelineItem[]
  ipInsight: { total: number; failed: number }
  sessionTimeline?: UserSessionTimelinePayload | null
}

const MONO = 'font-mono'

const LAGOS = 'Africa/Lagos'

const EVENT_COLORS: Record<string, string> = {
  signin: 'bg-[#7B2D8E] text-white border-[#7B2D8E]',
  signin_failed: 'bg-white text-[#5A1D6A] border-[#5A1D6A]/35',
  signup: 'bg-[#7B2D8E]/10 text-[#7B2D8E] border-[#7B2D8E]/25',
  logout: 'bg-gray-50 text-gray-600 border-gray-200',
  password_change: 'bg-[#7B2D8E]/[0.08] text-[#7B2D8E] border-[#7B2D8E]/20',
  password_reset_requested: 'bg-[#7B2D8E]/[0.08] text-[#7B2D8E] border-[#7B2D8E]/20',
  role_change: 'bg-[#7B2D8E]/[0.15] text-[#7B2D8E] border-[#7B2D8E]/30',
  '2fa_enabled': 'bg-[#7B2D8E]/10 text-[#7B2D8E] border-[#7B2D8E]/25',
  '2fa_disabled': 'bg-white text-[#5A1D6A] border-[#5A1D6A]/35',
}

const EVENT_ICONS: Record<string, React.ReactNode> = {
  signin: <LogIn className="h-3.5 w-3.5" />,
  signin_failed: <ShieldAlert className="h-3.5 w-3.5" />,
  signup: <UserPlus className="h-3.5 w-3.5" />,
  logout: <LogOut className="h-3.5 w-3.5" />,
  password_change: <KeyRound className="h-3.5 w-3.5" />,
  password_reset_requested: <KeyRound className="h-3.5 w-3.5" />,
  role_change: <ShieldCheck className="h-3.5 w-3.5" />,
  '2fa_enabled': <ShieldCheck className="h-3.5 w-3.5" />,
  '2fa_disabled': <ShieldAlert className="h-3.5 w-3.5" />,
}

/** Plain-words verb for the summary sentence ("Adaeze Okafor signed in"). */
const EVENT_VERBS: Record<string, string> = {
  signin: 'signed in',
  signin_failed: 'failed to sign in',
  signup: 'created an account',
  logout: 'signed out',
  password_change: 'changed their password',
  password_reset_requested: 'requested a password reset',
  role_change: 'had their role changed',
  '2fa_enabled': 'turned on two-factor sign-in',
  '2fa_disabled': 'turned off two-factor sign-in',
}

function formatLabel(s: string): string {
  return s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatAuthMethod(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const normalized = raw.trim().toLowerCase()
  const map: Record<string, string> = {
    password: 'Password',
    email: 'Email & Password',
    google: 'Google OAuth',
    microsoft: 'Microsoft OAuth',
    x: 'X (Twitter) OAuth',
    passkey: 'WebAuthn Passkey',
    totp: 'Authenticator 2FA',
    '2fa': 'Two-Factor Auth',
    backup_code: '2FA Backup Code',
    otp: 'Email Verification Code',
  }
  return map[normalized] || formatLabel(normalized)
}

function deviceFromUA(ua: string | null): { label: string; Icon: typeof Monitor } {
  if (!ua) return { label: 'Unknown', Icon: Globe }
  const lower = ua.toLowerCase()
  if (/ipad|tablet/.test(lower)) return { label: 'Tablet', Icon: Tablet }
  if (/iphone|android|mobile/.test(lower)) return { label: 'Mobile', Icon: Smartphone }
  return { label: 'Desktop', Icon: Monitor }
}

function browserFromUA(ua: string | null): string {
  if (!ua) return 'Unknown browser'
  if (/edg\//i.test(ua)) return 'Microsoft Edge'
  if (/opr\/|opera/i.test(ua)) return 'Opera'
  if (/chrome|crios/i.test(ua) && !/edg\//i.test(ua)) return 'Chrome'
  if (/firefox|fxios/i.test(ua)) return 'Firefox'
  if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) return 'Safari'
  return 'Web Browser'
}

function osFromUA(ua: string | null): string {
  if (!ua) return 'Unknown OS'
  if (/windows/i.test(ua)) return 'Windows'
  if (/iphone|ipad|ipod/i.test(ua)) return 'iOS'
  if (/mac os x|macintosh/i.test(ua)) return 'macOS'
  if (/android/i.test(ua)) return 'Android'
  if (/linux/i.test(ua)) return 'Linux'
  return 'Unknown OS'
}

function formatRelative(dateString: string): string {
  const date = new Date(dateString)
  const diffMs = Date.now() - date.getTime()
  const mins = Math.floor(diffMs / 60000)
  const hours = Math.floor(diffMs / 3600000)
  const days = Math.floor(diffMs / 86400000)
  if (mins < 1) return 'Just now'
  if (mins < 60) return `${mins}m ago`
  if (hours < 24) return `${hours}h ago`
  if (days < 7) return `${days}d ago`
  return lagos(date, { month: 'short', day: 'numeric', year: 'numeric' })
}

/** Format a date in Africa/Lagos time (the business's display zone). */
function lagos(date: Date, opts: Intl.DateTimeFormatOptions): string {
  return date.toLocaleString('en-US', { timeZone: LAGOS, ...opts })
}

const fetchDetail = async (url: string): Promise<DetailResponse> => {
  const res = await fetch(url, { cache: 'no-store' })
  const body = await res.json().catch(() => ({}))
  if (!res.ok || !body.success) throw new Error(body?.error || `HTTP ${res.status}`)
  return body as DetailResponse
}

export default function LoginEventDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params?.id

  const {
    data,
    error: swrError,
    isLoading,
  } = useSWR<DetailResponse>(id ? `/api/admin/activity/logins/${id}` : null, fetchDetail, {
    revalidateOnFocus: false,
    keepPreviousData: true,
  })
  const error = swrError ? (swrError instanceof Error ? swrError.message : 'Failed to load') : null
  const [copied, setCopied] = useState<string | null>(null)

  const copy = (key: string, value: string) => {
    if (!value) return
    try {
      void navigator.clipboard
        .writeText(value)
        .then(() => {
          setCopied(key)
          window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1600)
        })
        .catch(() => {
          /* clipboard blocked, silent */
        })
    } catch {
      /* clipboard unavailable, silent */
    }
  }

  const adjacentEvents = useMemo(() => {
    if (!data) return { newerId: null as number | null, olderId: null as number | null }
    const idx = data.timeline.findIndex((t) => t.id === data.event.id)
    if (idx === -1) return { newerId: null, olderId: null }
    return {
      newerId: idx > 0 ? data.timeline[idx - 1].id : null,
      olderId: idx < data.timeline.length - 1 ? data.timeline[idx + 1].id : null,
    }
  }, [data])

  if (isLoading && !data) return <DetailSkeleton />

  if (error || !data) {
    return (
      <div className="mx-auto mt-14 max-w-md rounded-2xl border border-gray-200 bg-white p-8 text-center motion-safe:animate-in motion-safe:fade-in motion-safe:duration-300">
        <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#7B2D8E]/20 bg-[#FAF6FB]">
          <AlertCircle className="h-5 w-5 text-[#7B2D8E]" />
        </div>
        <h2 className="font-serif text-xl font-semibold text-gray-900">
          Unable to load audit record
        </h2>
        <p className="mx-auto mt-1.5 mb-6 max-w-xs text-sm leading-relaxed text-gray-500">
          {error || 'Unknown error'}
        </p>
        <Link
          href="/admin/activity?tab=logins"
          className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#7B2D8E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]/40 focus-visible:ring-offset-2"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Login Activity
        </Link>
      </div>
    )
  }

  const { event, integrity, timeline, ipInsight, sessionTimeline } = data
  const switching = id !== undefined && String(event.id) !== String(id)
  const device = deviceFromUA(event.userAgent)
  const browser = browserFromUA(event.userAgent)
  const os = osFromUA(event.userAgent)
  const created = new Date(event.createdAt)
  const createdDate = lagos(created, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  })
  const createdTime = lagos(created, { hour: 'numeric', minute: '2-digit' })
  const initials =
    (event.userName.match(/\b\w/g) || []).join('').slice(0, 2).toUpperCase() || 'U'
  const newDevice = Boolean((event.eventData as Record<string, unknown>)?.newDevice)
  const rawMethod = (event.eventData as Record<string, unknown>)?.method
  const methodLabel = formatAuthMethod(rawMethod)
  const identifier = (event.eventData as Record<string, unknown>)?.identifier as
    | string
    | undefined
  const eventIcon = EVENT_ICONS[event.eventType] || <Activity className="h-3.5 w-3.5" />
  const eventTone = EVENT_COLORS[event.eventType] || 'bg-gray-50 text-gray-600 border-gray-200'
  const verb = EVENT_VERBS[event.eventType] || formatLabel(event.eventType).toLowerCase()

  const isStaff = event.userRole === 'staff' || event.userRole === 'admin'
  const profileHref = event.userId
    ? isStaff
      ? `/admin/staff/${event.userId}`
      : `/admin/users/${event.userId}`
    : null

  const extraData = Object.entries(event.eventData || {}).filter(
    ([k]) => !['newDevice', 'method', 'identifier'].includes(k),
  )

  const isFailure = event.eventType === 'signin_failed' || event.eventType === '2fa_disabled'
  const assessment = (() => {
    if (!integrity.chainLinkIntact) {
      return {
        level: 'high' as const,
        badge: 'Integrity Alert',
        title: 'Integrity check mismatch',
        note: 'This event link does not match the preceding security record. Review recent activity immediately.',
      }
    }
    if (isFailure && ipInsight.failed >= 3) {
      return {
        level: 'high' as const,
        badge: 'Elevated Risk',
        title: 'Repeated failed attempts',
        note: `${ipInsight.failed} failed sign-in events share this IP address. Monitor for credential stuffing or brute-force activity.`,
      }
    }
    if (isFailure) {
      return {
        level: 'watch' as const,
        badge: 'Watch',
        title: 'Unsuccessful authentication',
        note: 'This attempt did not establish a session. Check adjacent timeline entries to confirm the user recovered cleanly.',
      }
    }
    if (newDevice) {
      return {
        level: 'watch' as const,
        badge: 'First-Seen Device',
        title: 'New device fingerprint',
        note: 'First sign-in recorded from this browser/OS signature. A security notification is dispatched for verified accounts.',
      }
    }
    return {
      level: 'ok' as const,
      badge: 'Verified',
      title: 'Routine authentication',
      note: 'Known account behavior with intact cryptographic hash link and no anomalous IP signals.',
    }
  })()

  const ipCleanCount = Math.max(0, ipInsight.total - ipInsight.failed)
  const ipCleanPct =
    ipInsight.total > 0 ? Math.round((ipCleanCount / ipInsight.total) * 100) : 100

  const auditJsonPayload = JSON.stringify(
    {
      id: event.id,
      eventType: event.eventType,
      userId: event.userId,
      userEmail: event.userEmail,
      userRole: event.userRole,
      ipAddress: event.ipAddress,
      userAgent: event.userAgent,
      eventData: event.eventData,
      createdAt: event.createdAt,
      integrity: {
        chainLinkIntact: integrity.chainLinkIntact,
        isGenesis: integrity.isGenesis,
        thisHash: event.thisHash,
        prevHash: event.prevHash,
      },
    },
    null,
    2,
  )

  const ribbon =
    assessment.level === 'high'
      ? 'bg-[#5A1D6A] text-white border-[#5A1D6A]'
      : assessment.level === 'watch'
        ? 'bg-[#FAF6FB] text-[#5A1D6A] border-[#5A1D6A]/15'
        : 'bg-[#FAF6FB] text-[#7B2D8E] border-[#7B2D8E]/10'

  const enter = 'motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2 motion-safe:duration-500 motion-safe:fill-mode-both'

  return (
    <div className={cn('space-y-6 pb-14 transition-opacity', switching && 'opacity-60')}>
      {/* Screen-reader confirmation for every copy action */}
      <p className="sr-only" aria-live="polite">
        {copied ? 'Copied to clipboard' : ''}
      </p>

      {/* ─────────────── Toolbar ─────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-2 text-sm">
          <Link
            href="/admin/activity?tab=logins"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 font-medium text-gray-700 transition-colors hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]/30"
          >
            <ArrowLeft className="h-4 w-4" />
            Login activity
          </Link>
          <ChevronRight className="h-3.5 w-3.5 shrink-0 text-gray-300" aria-hidden="true" />
          <span className={cn(MONO, 'truncate text-xs text-gray-500')}>Record #{event.id}</span>
          {switching && (
            <Loader2
              className="h-3.5 w-3.5 shrink-0 text-[#7B2D8E] motion-safe:animate-spin"
              aria-label="Loading record"
            />
          )}
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          {(adjacentEvents.newerId || adjacentEvents.olderId) && (
            <div
              role="group"
              aria-label="Account events"
              className="inline-flex h-9 items-center rounded-xl border border-gray-200 bg-white p-0.5"
            >
              <NavStep
                href={adjacentEvents.newerId ? `/admin/activity/${adjacentEvents.newerId}` : null}
                title={adjacentEvents.newerId ? `Newer account event #${adjacentEvents.newerId}` : undefined}
                direction="newer"
              />
              <span className="h-4 w-px bg-gray-200" aria-hidden="true" />
              <NavStep
                href={adjacentEvents.olderId ? `/admin/activity/${adjacentEvents.olderId}` : null}
                title={adjacentEvents.olderId ? `Older account event #${adjacentEvents.olderId}` : undefined}
                direction="older"
              />
            </div>
          )}

          <button
            type="button"
            onClick={() => copy('json', auditJsonPayload)}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-xl border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 transition-colors hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]/30"
          >
            {copied === 'json' ? (
              <>
                <Check className="h-4 w-4 text-[#7B2D8E]" />
                <span className="text-[#7B2D8E]">Copied JSON</span>
              </>
            ) : (
              <>
                <FileText className="h-4 w-4" />
                <span>Copy JSON</span>
              </>
            )}
          </button>

          {profileHref && (
            <Link
              href={profileHref}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-[#7B2D8E] px-3.5 text-sm font-medium text-white transition-colors hover:bg-[#5A1D6A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]/40 focus-visible:ring-offset-2"
            >
              <UserIcon className="h-4 w-4" />
              {isStaff ? 'Staff profile' : 'Client profile'}
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* ─────────────── Summary: who, what, when, where, outcome ─────────────── */}
      <section
        aria-labelledby="event-headline"
        className={cn('overflow-hidden rounded-2xl border border-gray-200 bg-white', enter)}
      >
        {/* Verdict ribbon */}
        <div
          className={cn(
            'flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-5 py-2.5 sm:px-8',
            ribbon,
          )}
        >
          <span className="inline-flex items-center gap-2 text-[13px] font-semibold">
            {assessment.level === 'ok' ? (
              <ShieldCheck className="h-4 w-4 shrink-0" />
            ) : (
              <ShieldAlert className="h-4 w-4 shrink-0" />
            )}
            {assessment.badge}
            <span
              aria-hidden="true"
              className={cn(
                'h-1 w-1 rounded-full',
                assessment.level === 'high' ? 'bg-white/50' : 'bg-current opacity-40',
              )}
            />
            <span className="font-normal opacity-90">{assessment.title}</span>
          </span>
          <span
            className={cn(
              'hidden items-center gap-1.5 text-xs sm:inline-flex',
              assessment.level === 'high' ? 'text-white/80' : 'text-gray-500',
            )}
          >
            <Lock className="h-3 w-3" />
            Security activity
          </span>
        </div>

        {/* Headline */}
        <div className="grid gap-6 px-5 pt-6 pb-6 sm:px-8 sm:pt-8 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end lg:gap-10">
          <div className="flex min-w-0 flex-col items-start gap-4 sm:flex-row sm:gap-5">
            <div className="relative shrink-0">
              <div className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-[#7B2D8E]/15 bg-[#FAF6FB] text-lg font-semibold text-[#7B2D8E] sm:h-16 sm:w-16 sm:text-xl">
                {event.userAvatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={event.userAvatarUrl}
                    alt=""
                    aria-hidden="true"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{initials}</span>
                )}
              </div>
              <span
                className={cn(
                  'absolute -right-1.5 -bottom-1.5 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white',
                  isFailure ? 'bg-[#5A1D6A] text-white' : 'bg-[#7B2D8E] text-white',
                )}
                aria-hidden="true"
              >
                {eventIcon}
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold',
                    eventTone,
                  )}
                >
                  {eventIcon}
                  {formatLabel(event.eventType)}
                </span>
                {event.userRole && (
                  <span className="inline-flex items-center rounded-full border border-gray-200 px-2.5 py-0.5 text-xs font-medium text-gray-600 capitalize">
                    {event.userRole}
                  </span>
                )}
                {methodLabel && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-gray-200 px-2.5 py-0.5 text-xs font-medium text-gray-600">
                    <KeyRound className="h-3 w-3 text-[#7B2D8E]" />
                    {methodLabel}
                  </span>
                )}
                {newDevice && (
                  <span className="inline-flex items-center rounded-full border border-[#7B2D8E]/25 bg-[#FAF6FB] px-2.5 py-0.5 text-xs font-semibold text-[#7B2D8E]">
                    New device
                  </span>
                )}
              </div>

              <h1
                id="event-headline"
                className="mt-3 font-serif text-[26px] leading-[1.15] font-semibold tracking-tight break-words text-gray-900 sm:text-[34px]"
              >
                {event.userName}
              </h1>
              <p className="mt-2 text-[15px] leading-relaxed text-gray-600">
                <span className={cn('font-medium', isFailure ? 'text-[#5A1D6A]' : 'text-[#7B2D8E]')}>
                  {verb.charAt(0).toUpperCase() + verb.slice(1)}
                </span>
                {methodLabel && <> with {methodLabel}</>} from {browser} on {os}
                {event.ipAddress && (
                  <>
                    {' '}
                    at <span className={cn(MONO, 'text-[13.5px] text-gray-800')}>{event.ipAddress}</span>
                  </>
                )}
                .
              </p>
            </div>
          </div>

          {/* When */}
          <div className="flex items-end justify-between gap-4 border-t border-gray-100 pt-5 lg:block lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8 lg:text-right">
            <div>
              <p className="text-[11px] font-medium tracking-wide text-gray-400 uppercase">
                Recorded
              </p>
              <p className="mt-1 text-[28px] leading-none font-semibold text-gray-900 tabular-nums sm:text-[32px]">
                {createdTime}
                <span className="ml-1.5 text-sm font-medium text-gray-400">WAT</span>
              </p>
              <p className="mt-1.5 text-sm text-gray-500">{createdDate}</p>
            </div>
            <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-[#7B2D8E]/[0.08] px-2.5 py-1 text-xs font-semibold text-[#7B2D8E] tabular-nums lg:mt-3">
              <Clock className="h-3.5 w-3.5" />
              {formatRelative(event.createdAt)}
            </span>
          </div>
        </div>

        {/* Four facts */}
        <dl className="grid grid-cols-2 border-t border-gray-100 lg:grid-cols-4">
          <Fact
            icon={<device.Icon className="h-4 w-4" />}
            label="Platform"
            value={`${device.label} · ${os}`}
            className="border-r border-b border-gray-100 lg:border-b-0"
          />
          <Fact
            icon={<Globe className="h-4 w-4" />}
            label="Browser"
            value={browser}
            className="border-b border-gray-100 lg:border-r lg:border-b-0"
          />
          <Fact
            icon={<Network className="h-4 w-4" />}
            label="Network IP"
            value={event.ipAddress || 'Unknown'}
            mono
            className="border-r border-gray-100"
          />
          <Fact
            icon={
              assessment.level === 'ok' ? (
                <ShieldCheck className="h-4 w-4" />
              ) : (
                <ShieldAlert className="h-4 w-4" />
              )
            }
            label="Risk verdict"
            value={assessment.badge}
            strong={assessment.level !== 'ok'}
          />
        </dl>

        {/* Identity strip */}
        {(event.userEmail || event.userId || event.userCreatedAt) && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 bg-[#FAF6FB] px-5 py-3 sm:px-8">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {event.userEmail && (
                <CopyChip
                  icon={<Mail className="h-3.5 w-3.5" />}
                  label={event.userEmail}
                  copied={copied === 'email'}
                  onClick={() => copy('email', event.userEmail || '')}
                  ariaLabel="Copy email address"
                />
              )}
              {event.userId && (
                <CopyChip
                  icon={<Fingerprint className="h-3.5 w-3.5" />}
                  label={`${event.userId.slice(0, 8)}…${event.userId.slice(-4)}`}
                  mono
                  title={event.userId}
                  copied={copied === 'uid'}
                  onClick={() => copy('uid', event.userId || '')}
                  ariaLabel="Copy user ID"
                />
              )}
            </div>

            {event.userCreatedAt && (
              <span className="text-xs text-gray-500">
                Member since{' '}
                <span className="font-semibold text-gray-800">
                  {lagos(new Date(event.userCreatedAt), {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                </span>
              </span>
            )}
          </div>
        )}
      </section>

      {/* ─────────────── Two-column body ─────────────── */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="min-w-0 space-y-6">
          {/* Session details: device, network, sign-in */}
          <section
            className={cn('overflow-hidden rounded-2xl border border-gray-200 bg-white', enter, 'motion-safe:delay-75')}
          >
            <CardHeader
              icon={<Monitor className="h-4 w-4" />}
              title="Session details"
              description="Device, network and how this sign-in was made"
            />

            <div className="grid divide-y divide-gray-100 md:grid-cols-3 md:divide-x md:divide-y-0">
              <DetailGroup icon={<device.Icon className="h-3.5 w-3.5" />} title="Device">
                <DetailItem label="Device & OS" value={`${device.label} · ${os}`} />
                <DetailItem label="Client browser" value={browser} />
                <DetailItem
                  label="Device recognition"
                  value={newDevice ? 'New / unrecognized device' : 'Previously seen device'}
                  tone={newDevice ? 'alert' : 'ok'}
                />
              </DetailGroup>

              <DetailGroup icon={<Network className="h-3.5 w-3.5" />} title="Network">
                <DetailItem
                  label="Origin IP address"
                  value={event.ipAddress || 'Unknown'}
                  mono
                  onCopy={event.ipAddress ? () => copy('ip', event.ipAddress || '') : undefined}
                  copied={copied === 'ip'}
                />
                <DetailItem
                  label="IP activity volume"
                  value={`${ipInsight.total} event${ipInsight.total === 1 ? '' : 's'} · ${ipInsight.failed} failed`}
                />
                {ipInsight.total > 0 && (
                  <div>
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="text-xs text-gray-500">IP success rate</span>
                      <span className="text-sm font-semibold text-gray-900 tabular-nums">
                        {ipCleanPct}%
                      </span>
                    </div>
                    <div
                      className="mt-2 flex h-1.5 w-full overflow-hidden rounded-full bg-[#5A1D6A]/15"
                      role="img"
                      aria-label={`${ipCleanPct}% of events from this IP succeeded`}
                    >
                      <div
                        className="h-full rounded-full bg-[#7B2D8E] motion-safe:transition-[width] motion-safe:duration-700"
                        style={{ width: `${ipCleanPct}%` }}
                      />
                    </div>
                    <p className="mt-1.5 text-[11px] text-gray-400 tabular-nums">
                      {ipCleanCount} ok / {ipInsight.failed} failed ({ipCleanPct}% clean)
                    </p>
                  </div>
                )}
              </DetailGroup>

              <DetailGroup icon={<KeyRound className="h-3.5 w-3.5" />} title="Sign-in">
                <DetailItem label="Authentication method" value={methodLabel || 'Not recorded'} muted={!methodLabel} />
                {identifier && <DetailItem label="Submitted identifier" value={identifier} mono />}
                {extraData.map(([k, v]) => (
                  <DetailItem
                    key={k}
                    label={formatLabel(k)}
                    value={typeof v === 'object' ? JSON.stringify(v) : String(v)}
                    mono={typeof v === 'object'}
                  />
                ))}
              </DetailGroup>
            </div>

            {event.userAgent && (
              <div className="border-t border-gray-100 px-5 py-4 sm:px-6">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-gray-500">Raw user-agent string</span>
                  <InlineCopy
                    copied={copied === 'ua'}
                    onClick={() => copy('ua', event.userAgent || '')}
                    label="Copy UA"
                  />
                </div>
                <p
                  className={cn(
                    MONO,
                    'mt-2 rounded-xl border border-gray-100 bg-[#FAF6FB] px-3.5 py-3 text-[12px] leading-relaxed break-all text-gray-700',
                  )}
                >
                  {event.userAgent}
                </p>
              </div>
            )}
          </section>

          {/* Session frequency & duration chart */}
          <div className={cn(enter, 'motion-safe:delay-100')}>
            <SessionTimelineChart userId={event.userId} points={sessionTimeline?.points ?? []} />
          </div>

          {/* Recent auth timeline */}
          {timeline.length > 0 && (
            <section
              className={cn('overflow-hidden rounded-2xl border border-gray-200 bg-white', enter, 'motion-safe:delay-150')}
            >
              <CardHeader
                icon={<Clock className="h-4 w-4" />}
                title="Recent activity on this account"
                description={`Last ${timeline.length} security event${timeline.length === 1 ? '' : 's'}, newest first. Select one to inspect it.`}
              />

              <ol className="px-3 py-3 sm:px-4">
                {timeline.map((t, i) => {
                  const tTone =
                    EVENT_COLORS[t.eventType] || 'bg-gray-100 text-gray-600 border-gray-200'
                  const tIcon = EVENT_ICONS[t.eventType] || <Activity className="h-3.5 w-3.5" />
                  const isCurrent = t.id === event.id
                  const tDevice = deviceFromUA(t.userAgent)
                  const tMethod = formatAuthMethod((t.eventData as Record<string, unknown>)?.method)
                  const tDate = new Date(t.createdAt)
                  const isLast = i === timeline.length - 1
                  return (
                    <li key={t.id} className="relative">
                      {!isLast && (
                        <span
                          aria-hidden="true"
                          className="absolute top-[46px] -bottom-[14px] left-[24px] w-px bg-gray-200 sm:left-[128px]"
                        />
                      )}
                      <Link
                        href={`/admin/activity/${t.id}`}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={cn(
                          'group flex items-start gap-3 rounded-xl px-2 py-3 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]/30 sm:gap-4 sm:px-3',
                          isCurrent ? 'bg-[#FAF6FB]' : 'hover:bg-gray-50',
                        )}
                      >
                        {/* Time column (desktop) */}
                        <div className="hidden w-[84px] shrink-0 pt-1 text-right sm:block">
                          <p className="text-[13px] font-semibold text-gray-900 tabular-nums">
                            {lagos(tDate, { hour: 'numeric', minute: '2-digit' })}
                          </p>
                          <p className="text-[11px] text-gray-400">
                            {lagos(tDate, { month: 'short', day: 'numeric' })}
                          </p>
                        </div>

                        <span
                          className={cn(
                            'relative z-[1] mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border',
                            tTone,
                            isCurrent && 'ring-4 ring-[#7B2D8E]/15',
                          )}
                        >
                          {tIcon}
                        </span>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span className="text-sm font-semibold text-gray-900">
                              {formatLabel(t.eventType)}
                            </span>
                            {tMethod && <span className="text-xs text-gray-500">{tMethod}</span>}
                            {isCurrent && (
                              <span className="inline-flex items-center rounded-full bg-[#7B2D8E] px-2 py-0.5 text-[10.5px] font-semibold text-white">
                                Viewing
                              </span>
                            )}
                          </div>
                          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-gray-500">
                            <span className="inline-flex items-center gap-1">
                              <tDevice.Icon className="h-3 w-3 text-gray-400" />
                              {tDevice.label}
                            </span>
                            {t.ipAddress && (
                              <span className={cn(MONO, 'text-[11.5px]')}>{t.ipAddress}</span>
                            )}
                            <span className={cn(MONO, 'text-[11px] text-gray-400')}>#{t.id}</span>
                            <span className="sm:hidden">
                              {lagos(tDate, {
                                month: 'short',
                                day: 'numeric',
                                hour: 'numeric',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5 pt-1">
                          <span className="hidden text-xs font-medium text-gray-400 tabular-nums sm:inline">
                            {formatRelative(t.createdAt)}
                          </span>
                          <ChevronRight
                            className={cn(
                              'h-4 w-4 transition-transform motion-safe:group-hover:translate-x-0.5',
                              isCurrent ? 'text-[#7B2D8E]' : 'text-gray-300 group-hover:text-[#7B2D8E]',
                            )}
                          />
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ol>
            </section>
          )}
        </div>

        {/* ─────────────── Right rail ─────────────── */}
        <div className="space-y-6">
          {/* Security assessment */}
          <section
            className={cn(
              'overflow-hidden rounded-2xl border bg-white',
              assessment.level === 'high'
                ? 'border-[#5A1D6A]/40'
                : assessment.level === 'watch'
                  ? 'border-[#7B2D8E]/30'
                  : 'border-gray-200',
              enter,
              'motion-safe:delay-75',
            )}
          >
            <CardHeader icon={<ShieldCheck className="h-4 w-4" />} title="Security assessment" compact />

            <div className="space-y-5 p-5">
              <div className="flex items-start gap-3.5">
                <span
                  className={cn(
                    'flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border',
                    assessment.level === 'ok'
                      ? 'border-[#7B2D8E] bg-[#7B2D8E] text-white'
                      : assessment.level === 'high'
                        ? 'border-[#5A1D6A] bg-[#5A1D6A] text-white'
                        : 'border-[#5A1D6A]/30 bg-[#FAF6FB] text-[#5A1D6A]',
                  )}
                >
                  {assessment.level === 'ok' ? (
                    <ShieldCheck className="h-5 w-5" />
                  ) : (
                    <ShieldAlert className="h-5 w-5" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="font-serif text-lg leading-snug font-semibold text-gray-900">
                    {assessment.title}
                  </p>
                  <p className="mt-1 text-[13px] leading-relaxed text-gray-600">{assessment.note}</p>
                </div>
              </div>

              <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
                <SignalRow
                  label="Cryptographic link"
                  value={
                    integrity.isGenesis
                      ? 'Genesis anchor'
                      : integrity.chainLinkIntact
                        ? 'Verified intact'
                        : 'Mismatch'
                  }
                  ok={integrity.chainLinkIntact}
                />
                <SignalRow
                  label="Device signature"
                  value={newDevice ? 'First-time device' : 'Recognized'}
                  ok={!newDevice}
                />
                <SignalRow
                  label="IP failure count"
                  value={ipInsight.failed === 0 ? '0 failed attempts' : `${ipInsight.failed} failed`}
                  ok={ipInsight.failed < 3}
                />
              </ul>
            </div>
          </section>

          {/* Tamper-evident chain */}
          <section
            className={cn('overflow-hidden rounded-2xl border border-gray-200 bg-white', enter, 'motion-safe:delay-100')}
          >
            <CardHeader
              icon={<Link2 className="h-4 w-4" />}
              title="Tamper-evident chain"
              description="Each record seals the one before it"
              compact
            />

            <div className="p-5">
              <HashBlock
                icon={<Link2 className="h-3.5 w-3.5" />}
                label="Predecessor hash"
                sublabel="prev_hash"
                value={event.prevHash}
                emptyLabel="GENESIS_BLOCK · Start of audit chain"
                onCopy={event.prevHash ? () => copy('prev', event.prevHash || '') : undefined}
                copied={copied === 'prev'}
              />

              <div className="flex items-center gap-3 py-1.5 pl-[18px]">
                <div className="flex flex-col items-center">
                  <span className="h-3 w-px bg-[#7B2D8E]/30" />
                  <span
                    className={cn(
                      'flex h-6 w-6 items-center justify-center rounded-full border',
                      integrity.chainLinkIntact
                        ? 'border-[#7B2D8E] bg-[#7B2D8E] text-white'
                        : 'border-[#5A1D6A] bg-white text-[#5A1D6A]',
                    )}
                  >
                    {integrity.chainLinkIntact ? (
                      <Check className="h-3.5 w-3.5" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <span className="h-3 w-px bg-[#7B2D8E]/30" />
                </div>
                <span
                  className={cn(
                    'text-xs font-medium',
                    integrity.chainLinkIntact ? 'text-[#7B2D8E]' : 'text-[#5A1D6A]',
                  )}
                >
                  {integrity.isGenesis
                    ? 'Genesis root anchor verified'
                    : integrity.chainLinkIntact
                      ? 'Matches preceding block digest'
                      : 'Digest link broken'}
                </span>
              </div>

              <HashBlock
                icon={<Fingerprint className="h-3.5 w-3.5" />}
                label={`Digest #${event.id}`}
                sublabel="this_hash"
                value={event.thisHash}
                emptyLabel="Not computed"
                highlight
                onCopy={event.thisHash ? () => copy('this', event.thisHash || '') : undefined}
                copied={copied === 'this'}
              />
            </div>
          </section>

          {/* Record metadata */}
          <section
            className={cn('overflow-hidden rounded-2xl border border-gray-200 bg-white', enter, 'motion-safe:delay-150')}
          >
            <CardHeader icon={<CalendarDays className="h-4 w-4" />} title="Record metadata" compact />
            <dl className="divide-y divide-gray-100 px-5 py-1">
              <DataRow label="Record ID" value={`#${event.id}`} mono />
              <DataRow label="Event key" value={event.eventType} mono />
              <DataRow
                label="Lagos time (WAT)"
                value={lagos(created, {
                  month: 'short',
                  day: 'numeric',
                  year: 'numeric',
                  hour: 'numeric',
                  minute: '2-digit',
                  second: '2-digit',
                })}
              />
              <DataRow label="UTC ISO-8601" value={created.toISOString()} mono />
              {event.userCreatedAt && (
                <DataRow
                  label="Account created"
                  value={lagos(new Date(event.userCreatedAt), {
                    month: 'short',
                    day: 'numeric',
                    year: 'numeric',
                  })}
                />
              )}
            </dl>
          </section>
        </div>
      </div>
    </div>
  )
}

function NavStep({
  href,
  title,
  direction,
}: {
  href: string | null
  title?: string
  direction: 'newer' | 'older'
}) {
  const content =
    direction === 'newer' ? (
      <>
        <ChevronLeft className="h-4 w-4" />
        Newer
      </>
    ) : (
      <>
        Older
        <ChevronRight className="h-4 w-4" />
      </>
    )
  if (!href) {
    return (
      <span className="inline-flex h-8 items-center gap-1 px-2.5 text-sm font-medium text-gray-300 select-none">
        {content}
      </span>
    )
  }
  return (
    <Link
      href={href}
      title={title}
      className="inline-flex h-8 items-center gap-1 rounded-lg px-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-[#FAF6FB] hover:text-[#7B2D8E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]/30"
    >
      {content}
    </Link>
  )
}

function CardHeader({
  icon,
  title,
  description,
  compact,
}: {
  icon: React.ReactNode
  title: string
  description?: string
  compact?: boolean
}) {
  return (
    <div
      className={cn(
        'flex items-center gap-3 border-b border-gray-100',
        compact ? 'px-5 py-4' : 'px-5 py-4 sm:px-6',
      )}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#7B2D8E]/15 bg-[#FAF6FB] text-[#7B2D8E]">
        {icon}
      </span>
      <div className="min-w-0">
        <h2 className="text-[15px] leading-tight font-semibold text-gray-900">{title}</h2>
        {description && <p className="mt-0.5 text-xs leading-snug text-gray-500">{description}</p>}
      </div>
    </div>
  )
}

function Fact({
  icon,
  label,
  value,
  mono,
  strong,
  className,
}: {
  icon: React.ReactNode
  label: string
  value: string
  mono?: boolean
  strong?: boolean
  className?: string
}) {
  return (
    <div className={cn('flex min-w-0 items-center gap-3 px-5 py-4 sm:px-8 lg:px-6 lg:first:pl-8', className)}>
      <span
        className={cn(
          'hidden h-9 w-9 shrink-0 items-center justify-center rounded-xl sm:flex',
          strong ? 'bg-[#5A1D6A] text-white' : 'bg-[#7B2D8E]/[0.08] text-[#7B2D8E]',
        )}
      >
        {icon}
      </span>
      <div className="min-w-0">
        <dt className="text-xs text-gray-500">{label}</dt>
        <dd
          className={cn(
            'mt-0.5 truncate text-sm font-semibold sm:text-[15px]',
            strong ? 'text-[#5A1D6A]' : 'text-gray-900',
            mono && cn(MONO, 'text-[13px] sm:text-sm'),
          )}
        >
          {value}
        </dd>
      </div>
    </div>
  )
}

function CopyChip({
  icon,
  label,
  mono,
  title,
  copied,
  onClick,
  ariaLabel,
}: {
  icon: React.ReactNode
  label: string
  mono?: boolean
  title?: string
  copied: boolean
  onClick: () => void
  ariaLabel: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={ariaLabel}
      className="group inline-flex h-8 max-w-full cursor-pointer items-center gap-2 rounded-full border border-gray-200 bg-white px-3 text-xs transition-colors hover:border-[#7B2D8E]/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]/30"
    >
      <span className="shrink-0 text-[#7B2D8E]">{icon}</span>
      <span className={cn('truncate font-medium text-gray-800', mono && cn(MONO, 'text-[11.5px] text-gray-600'))}>
        {label}
      </span>
      {copied ? (
        <Check className="h-3.5 w-3.5 shrink-0 text-[#7B2D8E]" />
      ) : (
        <Copy className="h-3.5 w-3.5 shrink-0 text-gray-400 group-hover:text-[#7B2D8E]" />
      )}
    </button>
  )
}

function InlineCopy({
  copied,
  onClick,
  label,
  ariaLabel,
}: {
  copied: boolean
  onClick: () => void
  label: string
  ariaLabel?: string
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={ariaLabel}
      className="inline-flex h-7 cursor-pointer items-center gap-1 rounded-lg px-2 text-xs font-medium text-[#7B2D8E] transition-colors hover:bg-[#FAF6FB] hover:text-[#5A1D6A] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]/30"
    >
      {copied ? (
        <>
          <Check className="h-3.5 w-3.5" />
          Copied
        </>
      ) : (
        <>
          <Copy className="h-3.5 w-3.5" />
          {label}
        </>
      )}
    </button>
  )
}

function DetailGroup({
  icon,
  title,
  children,
}: {
  icon: React.ReactNode
  title: string
  children: React.ReactNode
}) {
  return (
    <div className="min-w-0 px-5 py-5 sm:px-6">
      <h3 className="mb-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#7B2D8E]">
        {icon}
        {title}
      </h3>
      <dl className="space-y-4">{children}</dl>
    </div>
  )
}

function DetailItem({
  label,
  value,
  mono,
  muted,
  tone,
  onCopy,
  copied,
}: {
  label: string
  value: string
  mono?: boolean
  muted?: boolean
  tone?: 'ok' | 'alert'
  onCopy?: () => void
  copied?: boolean
}) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-gray-500">{label}</dt>
      <dd className="mt-0.5 flex min-w-0 items-center gap-1.5">
        {tone && (
          <span
            aria-hidden="true"
            className={cn('h-1.5 w-1.5 shrink-0 rounded-full', tone === 'ok' ? 'bg-[#7B2D8E]' : 'bg-[#5A1D6A]')}
          />
        )}
        <span
          className={cn(
            'min-w-0 text-sm font-semibold break-words text-gray-900',
            mono && cn(MONO, 'text-[13px] break-all'),
            muted && 'font-normal text-gray-400',
          )}
        >
          {value}
        </span>
        {onCopy && (
          <button
            type="button"
            onClick={onCopy}
            aria-label={`Copy ${label}`}
            className="ml-auto inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded-md text-gray-400 transition-colors hover:bg-[#FAF6FB] hover:text-[#7B2D8E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]/30"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#7B2D8E]" /> : <Copy className="h-3.5 w-3.5" />}
          </button>
        )}
      </dd>
    </div>
  )
}

function DataRow({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-start justify-between gap-4 py-3">
      <dt className="shrink-0 text-xs text-gray-500">{label}</dt>
      <dd
        className={cn(
          'min-w-0 text-right text-[13px] font-medium break-all text-gray-900',
          mono && cn(MONO, 'text-[12px] text-gray-700'),
        )}
      >
        {value}
      </dd>
    </div>
  )
}

function SignalRow({ label, value, ok }: { label: string; value: string; ok: boolean }) {
  return (
    <li className="flex items-center justify-between gap-3 px-3.5 py-3 text-[13px]">
      <span className="text-gray-600">{label}</span>
      <span
        className={cn(
          'inline-flex items-center gap-1.5 font-semibold',
          ok ? 'text-[#7B2D8E]' : 'text-[#5A1D6A]',
        )}
      >
        <span
          className={cn(
            'flex h-4 w-4 items-center justify-center rounded-full',
            ok ? 'bg-[#7B2D8E] text-white' : 'bg-[#5A1D6A] text-white',
          )}
          aria-hidden="true"
        >
          {ok ? <Check className="h-2.5 w-2.5" /> : <AlertCircle className="h-2.5 w-2.5" />}
        </span>
        {value}
      </span>
    </li>
  )
}

function HashBlock({
  icon,
  label,
  sublabel,
  value,
  emptyLabel,
  highlight,
  onCopy,
  copied,
}: {
  icon: React.ReactNode
  label: string
  sublabel: string
  value: string | null
  emptyLabel: string
  highlight?: boolean
  onCopy?: () => void
  copied?: boolean
}) {
  return (
    <div
      className={cn(
        'rounded-xl border p-3.5',
        highlight ? 'border-[#7B2D8E]/25 bg-[#FAF6FB]' : 'border-gray-200 bg-white',
      )}
    >
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-semibold text-gray-800">
          <span className="shrink-0 text-[#7B2D8E]">{icon}</span>
          <span className="truncate">{label}</span>
          <span className={cn(MONO, 'shrink-0 text-[10.5px] font-normal text-gray-400')}>{sublabel}</span>
        </span>
        {onCopy && (
          <InlineCopy copied={Boolean(copied)} onClick={onCopy} label="Copy" ariaLabel={`Copy ${label}`} />
        )}
      </div>
      <p className={cn(MONO, 'text-[11.5px] leading-relaxed break-all text-gray-600')}>
        {value || emptyLabel}
      </p>
    </div>
  )
}

/** Loading state that mirrors the final layout so nothing jumps. */
function DetailSkeleton() {
  const bone = 'bg-[#7B2D8E]/[0.07]'
  return (
    <div className="space-y-6 pb-14" aria-busy="true" aria-label="Loading security event">
      <div className="flex items-center justify-between gap-3">
        <Skeleton className={cn(bone, 'h-9 w-40 rounded-xl')} />
        <Skeleton className={cn(bone, 'h-9 w-56 rounded-xl')} />
      </div>
      <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="h-10 border-b border-gray-100 bg-[#FAF6FB]" />
        <div className="flex items-start gap-5 px-5 py-8 sm:px-8">
          <Skeleton className={cn(bone, 'h-16 w-16 rounded-2xl')} />
          <div className="flex-1 space-y-3">
            <Skeleton className={cn(bone, 'h-5 w-40 rounded-full')} />
            <Skeleton className={cn(bone, 'h-8 w-64 max-w-full')} />
            <Skeleton className={cn(bone, 'h-4 w-80 max-w-full')} />
          </div>
        </div>
        <div className="grid grid-cols-2 border-t border-gray-100 lg:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="space-y-2 px-6 py-4">
              <Skeleton className={cn(bone, 'h-3 w-16')} />
              <Skeleton className={cn(bone, 'h-4 w-24')} />
            </div>
          ))}
        </div>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-6">
          <Skeleton className={cn(bone, 'h-64 rounded-2xl')} />
          <Skeleton className={cn(bone, 'h-80 rounded-2xl')} />
        </div>
        <div className="space-y-6">
          <Skeleton className={cn(bone, 'h-72 rounded-2xl')} />
          <Skeleton className={cn(bone, 'h-60 rounded-2xl')} />
        </div>
      </div>
      <p className="sr-only">Loading security event…</p>
    </div>
  )
}
