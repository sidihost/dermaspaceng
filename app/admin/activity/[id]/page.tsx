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
 * Read path: GET /api/admin/activity/logins/[id]
 */

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import {
  ArrowLeft,
  ArrowUpRight,
  Loader2,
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
  CheckCircle2,
  FileText,
  Lock,
} from 'lucide-react'
import { cn } from '@/lib/utils'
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
  return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
}

export default function LoginEventDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params?.id

  const [data, setData] = useState<DetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)

  useEffect(() => {
    if (!id) return
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/admin/activity/logins/${id}`, { cache: 'no-store' })
        const body = await res.json().catch(() => ({}))
        if (!res.ok || !body.success) throw new Error(body?.error || `HTTP ${res.status}`)
        if (!cancelled) setData(body)
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Failed to load')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id])

  const copy = (key: string, value: string) => {
    if (!value) return
    try {
      navigator.clipboard.writeText(value)
      setCopied(key)
      window.setTimeout(() => setCopied((c) => (c === key ? null : c)), 1600)
    } catch {
      /* clipboard blocked — silent */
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

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[52vh] gap-2.5">
        <span className="flex h-11 w-11 items-center justify-center rounded-2xl border border-[#7B2D8E]/20 bg-[#FAF6FB]">
          <Loader2 className="w-5 h-5 text-[#7B2D8E] animate-spin" />
        </span>
        <p className="text-xs font-medium text-gray-500">Verifying audit ledger record…</p>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="max-w-md mx-auto mt-14 rounded-2xl border border-gray-200 bg-white p-8 text-center">
        <div className="w-12 h-12 rounded-2xl bg-[#FAF6FB] border border-[#7B2D8E]/20 flex items-center justify-center mx-auto mb-3.5">
          <AlertCircle className="w-5 h-5 text-[#7B2D8E]" />
        </div>
        <h2 className="text-base font-semibold text-gray-900 mb-1">Unable to load audit record</h2>
        <p className="text-xs text-gray-500 mb-5 leading-relaxed">{error || 'Unknown error'}</p>
        <Link
          href="/admin/activity?tab=logins"
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-lg bg-[#7B2D8E] text-white text-xs font-semibold hover:bg-[#5A1D6A] transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Login Activity
        </Link>
      </div>
    )
  }

  const { event, integrity, timeline, ipInsight, sessionTimeline } = data
  const device = deviceFromUA(event.userAgent)
  const browser = browserFromUA(event.userAgent)
  const os = osFromUA(event.userAgent)
  const created = new Date(event.createdAt)
  const createdDate = created.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
  const createdTime = created.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
  })
  const initials =
    (event.userName.match(/\b\w/g) || []).join('').slice(0, 2).toUpperCase() || 'U'
  const newDevice = Boolean((event.eventData as Record<string, unknown>)?.newDevice)
  const rawMethod = (event.eventData as Record<string, unknown>)?.method
  const methodLabel = formatAuthMethod(rawMethod)
  const identifier = (event.eventData as Record<string, unknown>)?.identifier as
    | string
    | undefined
  const eventIcon = EVENT_ICONS[event.eventType] || <Activity className="h-3.5 w-3.5" />

  const profileHref = event.userId
    ? event.userRole === 'staff' || event.userRole === 'admin'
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
        title: 'Ledger hash mismatch',
        note: 'The recorded predecessor hash does not match the preceding audit row. Review ledger history immediately.',
      }
    }
    if (isFailure && ipInsight.failed >= 3) {
      return {
        level: 'high' as const,
        badge: 'Elevated Risk',
        title: 'Repeated failed attempts',
        note: `${ipInsight.failed} failed sign-in events share this IP address — monitor for credential stuffing or brute-force activity.`,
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

  return (
    <div className="space-y-5 pb-12">
      {/* ─────────────── Top Breadcrumb & Quick Actions Bar ─────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs">
          <Link
            href="/admin/activity?tab=logins"
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-gray-200 bg-white font-medium text-gray-700 hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Login activity
          </Link>
          <span className="text-gray-300 select-none">/</span>
          <span className="font-mono text-gray-500">Record #{event.id}</span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(adjacentEvents.newerId || adjacentEvents.olderId) && (
            <div className="inline-flex items-center rounded-lg border border-gray-200 bg-white p-0.5">
              {adjacentEvents.newerId ? (
                <Link
                  href={`/admin/activity/${adjacentEvents.newerId}`}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium text-gray-700 hover:bg-[#FAF6FB] hover:text-[#7B2D8E] transition-colors"
                  title={`Newer account event #${adjacentEvents.newerId}`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Newer
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-gray-300 select-none">
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Newer
                </span>
              )}
              <span className="h-3.5 w-px bg-gray-200" aria-hidden="true" />
              {adjacentEvents.olderId ? (
                <Link
                  href={`/admin/activity/${adjacentEvents.olderId}`}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-md text-xs font-medium text-gray-700 hover:bg-[#FAF6FB] hover:text-[#7B2D8E] transition-colors"
                  title={`Older account event #${adjacentEvents.olderId}`}
                >
                  Older
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-gray-300 select-none">
                  Older
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => copy('json', auditJsonPayload)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg border border-gray-200 bg-white text-xs font-medium text-gray-700 hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E] transition-colors cursor-pointer"
          >
            {copied === 'json' ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#7B2D8E]" />
                <span className="text-[#7B2D8E]">Copied JSON</span>
              </>
            ) : (
              <>
                <FileText className="w-3.5 h-3.5" />
                <span>Copy JSON</span>
              </>
            )}
          </button>

          {profileHref && (
            <Link
              href={profileHref}
              className="inline-flex items-center gap-1.5 h-8 px-3 rounded-lg bg-[#7B2D8E] text-white text-xs font-medium hover:bg-[#5A1D6A] transition-colors"
            >
              <UserIcon className="w-3.5 h-3.5" />
              {event.userRole === 'staff' || event.userRole === 'admin'
                ? 'Staff profile'
                : 'Client profile'}
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* ─────────────── Editorial Architectural Hero Card ─────────────── */}
      <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white">
        <div className="relative overflow-hidden bg-[#7B2D8E] px-5 py-6 sm:px-7 sm:py-7 text-white">
          {/* Bespoke flat geometric ledger linework (zero gradients, zero shadows) */}
          <svg
            aria-hidden="true"
            viewBox="0 0 380 220"
            fill="none"
            className="pointer-events-none absolute right-0 top-0 h-full w-auto opacity-95 hidden sm:block select-none"
          >
            <circle cx="310" cy="86" r="118" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
            <circle cx="310" cy="86" r="82" stroke="rgba(255,255,255,0.11)" strokeWidth="1" />
            <circle cx="310" cy="86" r="46" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
            <line x1="192" y1="86" x2="380" y2="86" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
            <line x1="310" y1="0" x2="310" y2="204" stroke="rgba(255,255,255,0.07)" strokeWidth="1" />
            <circle cx="228" cy="86" r="3" fill="#E9D5FF" fillOpacity="0.45" />
            <circle cx="264" cy="86" r="3" fill="#FFFFFF" fillOpacity="0.6" />
            <circle cx="310" cy="40" r="3" fill="#E9D5FF" fillOpacity="0.5" />
            <circle cx="310" cy="132" r="3" fill="#E9D5FF" fillOpacity="0.45" />
            <rect
              x="298"
              y="74"
              width="24"
              height="24"
              rx="6"
              fill="#5A1D6A"
              stroke="rgba(255,255,255,0.28)"
              strokeWidth="1"
            />
            <circle cx="310" cy="86" r="4" fill="#FFFFFF" fillOpacity="0.85" />
          </svg>

          <div className="relative flex flex-col gap-5">
            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
              <div className="flex items-start gap-3.5 sm:gap-4 min-w-0">
                <div className="w-13 h-13 sm:w-15 sm:h-15 rounded-2xl bg-[#5A1D6A] border border-white/25 flex items-center justify-center text-base sm:text-lg font-semibold flex-shrink-0 overflow-hidden">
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

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[#F5ECF8]">
                      <Lock className="w-3 h-3 flex-shrink-0" />
                      Auth Ledger Record
                    </span>
                    <span className="inline-flex items-center rounded-md bg-[#5A1D6A] border border-white/20 px-2 py-0.5 font-mono text-[10.5px] text-white">
                      #{event.id}
                    </span>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold border',
                        integrity.chainLinkIntact
                          ? 'bg-white text-[#7B2D8E] border-white'
                          : 'bg-[#5A1D6A] text-white border-white/40',
                      )}
                    >
                      {integrity.chainLinkIntact ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <ShieldAlert className="w-3 h-3" />
                      )}
                      {integrity.isGenesis
                        ? 'Genesis record'
                        : integrity.chainLinkIntact
                          ? 'Chain verified'
                          : 'Chain mismatch'}
                    </span>
                  </div>

                  <h1 className="mt-2 text-xl sm:text-2xl font-semibold text-white tracking-tight leading-snug break-words">
                    {event.userName}
                  </h1>

                  <div className="mt-2 flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[#5A1D6A] border border-white/25 px-2.5 py-1 text-[11px] font-semibold text-white">
                      {eventIcon}
                      {formatLabel(event.eventType)}
                    </span>
                    {event.userRole && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#5A1D6A] border border-white/20 px-2.5 py-1 text-[11px] font-medium capitalize text-[#F5ECF8]">
                        <UserIcon className="w-3 h-3" />
                        {event.userRole}
                      </span>
                    )}
                    {methodLabel && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#5A1D6A] border border-white/20 px-2.5 py-1 text-[11px] font-medium text-[#F5ECF8]">
                        <KeyRound className="w-3 h-3" />
                        {methodLabel}
                      </span>
                    )}
                    {newDevice && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-white text-[#7B2D8E] px-2.5 py-1 text-[11px] font-semibold">
                        <Fingerprint className="w-3 h-3" />
                        New device
                      </span>
                    )}
                  </div>
                </div>
              </div>

              <div className="sm:text-right shrink-0 rounded-xl bg-[#5A1D6A] border border-white/15 px-3.5 py-2.5 w-fit">
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E9D5FF]">
                  Recorded
                </p>
                <p className="mt-0.5 text-sm font-semibold text-white tabular-nums">
                  {formatRelative(event.createdAt)}
                </p>
                <p className="text-[11px] text-white/80 tabular-nums">
                  {createdDate} · {createdTime}
                </p>
              </div>
            </div>

            {/* 4-Column Architectural Telemetry Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 divide-white/15 rounded-xl bg-[#5A1D6A] border border-white/20 overflow-hidden">
              <HeroStat
                icon={<device.Icon className="h-3.5 w-3.5" />}
                label="Platform"
                value={`${device.label} · ${os}`}
                className="border-r border-white/15"
              />
              <HeroStat
                icon={<Globe className="h-3.5 w-3.5" />}
                label="Browser"
                value={browser}
                className="sm:border-r sm:border-white/15"
              />
              <HeroStat
                icon={<Globe className="h-3.5 w-3.5" />}
                label="Network IP"
                value={event.ipAddress || 'Unknown'}
                mono
                className="border-r border-white/15"
              />
              <HeroStat
                icon={<ShieldCheck className="h-3.5 w-3.5" />}
                label="Risk Verdict"
                value={assessment.badge}
              />
            </div>
          </div>
        </div>

        {/* Lower Identity & Copyable Identifiers Strip */}
        {(event.userEmail || event.userId) && (
          <div className="bg-[#FAF6FB] border-t border-gray-200 px-5 py-3 sm:px-7 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5 min-w-0">
              {event.userEmail && (
                <button
                  type="button"
                  onClick={() => copy('email', event.userEmail || '')}
                  className="group inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs transition-colors hover:border-[#7B2D8E]/40 cursor-pointer max-w-full"
                >
                  <Mail className="h-3.5 w-3.5 text-[#7B2D8E] shrink-0" />
                  <span className="truncate font-medium text-gray-800">{event.userEmail}</span>
                  {copied === 'email' ? (
                    <Check className="h-3.5 w-3.5 text-[#7B2D8E] shrink-0" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-gray-400 group-hover:text-[#7B2D8E] shrink-0" />
                  )}
                </button>
              )}

              {event.userId && (
                <button
                  type="button"
                  onClick={() => copy('uid', event.userId || '')}
                  className="group inline-flex items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-xs transition-colors hover:border-[#7B2D8E]/40 cursor-pointer"
                  title={event.userId}
                >
                  <Fingerprint className="h-3.5 w-3.5 text-[#7B2D8E] shrink-0" />
                  <span className="font-mono text-[11.5px] text-gray-600">
                    {event.userId.slice(0, 8)}…{event.userId.slice(-4)}
                  </span>
                  {copied === 'uid' ? (
                    <Check className="h-3.5 w-3.5 text-[#7B2D8E] shrink-0" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-gray-400 group-hover:text-[#7B2D8E] shrink-0" />
                  )}
                </button>
              )}
            </div>

            {event.userCreatedAt && (
              <span className="text-[11.5px] text-gray-500">
                Member since{' '}
                <span className="font-medium text-gray-800">
                  {new Date(event.userCreatedAt).toLocaleDateString('en-US', {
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

      {/* ─────────────── Main Two-Column Dossier Grid ─────────────── */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        {/* Left / Main Column */}
        <div className="space-y-5 min-w-0">
          {/* Device, Network & IP Signal */}
          <section className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
            <div className="border-b border-gray-100 px-5 py-4 sm:px-6 flex items-center justify-between gap-3">
              <SectionHeader
                icon={<Monitor className="w-3.5 h-3.5" />}
                label="Device & network fingerprint"
                noMargin
              />
              <span className="rounded-full bg-[#FAF6FB] border border-[#7B2D8E]/15 px-2.5 py-0.5 text-[11px] font-medium text-[#7B2D8E]">
                {newDevice ? 'First-seen signature' : 'Known signature'}
              </span>
            </div>

            <div className="p-5 sm:p-6 space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <InfoTile
                  icon={<device.Icon className="h-4 w-4" />}
                  label="Device & OS"
                  value={`${device.label} · ${os}`}
                />
                <InfoTile
                  icon={<Globe className="h-4 w-4" />}
                  label="Client Browser"
                  value={browser}
                />
                <InfoTile
                  icon={<Globe className="h-4 w-4" />}
                  label="Origin IP Address"
                  value={event.ipAddress || 'Unknown'}
                  mono
                  onCopy={event.ipAddress ? () => copy('ip', event.ipAddress || '') : undefined}
                  copied={copied === 'ip'}
                />
                <InfoTile
                  icon={<Activity className="h-4 w-4" />}
                  label="IP Ledger Volume"
                  value={`${ipInsight.total} event${ipInsight.total === 1 ? '' : 's'}${
                    ipInsight.failed ? ` · ${ipInsight.failed} failed` : ' · 0 failed'
                  }`}
                />
              </div>

              {/* Flat IP reputation bar */}
              {ipInsight.total > 0 && (
                <div className="rounded-xl border border-gray-200 bg-[#FAF6FB] px-4 py-3">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-medium text-gray-700">
                      IP health across ledger ({ipCleanPct}% clean)
                    </span>
                    <span className="font-mono text-[11px] text-gray-500 tabular-nums">
                      {ipCleanCount} ok / {ipInsight.failed} failed
                    </span>
                  </div>
                  <div className="mt-2 flex h-2 w-full overflow-hidden rounded-full bg-gray-200">
                    <div
                      className="h-full bg-[#7B2D8E]"
                      style={{ width: `${ipCleanPct}%` }}
                    />
                    {ipInsight.failed > 0 && (
                      <div
                        className="h-full bg-[#5A1D6A]/45"
                        style={{ width: `${100 - ipCleanPct}%` }}
                      />
                    )}
                  </div>
                </div>
              )}

              {/* User-Agent Signature Inspector */}
              {event.userAgent && (
                <div className="rounded-xl border border-gray-200 bg-[#FAF6FB] p-3.5">
                  <div className="flex items-center justify-between gap-2 mb-1.5">
                    <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-gray-500">
                      Raw User-Agent String
                    </span>
                    <button
                      type="button"
                      onClick={() => copy('ua', event.userAgent || '')}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7B2D8E] hover:text-[#5A1D6A] cursor-pointer"
                    >
                      {copied === 'ua' ? (
                        <>
                          <Check className="h-3 w-3" />
                          Copied
                        </>
                      ) : (
                        <>
                          <Copy className="h-3 w-3" />
                          Copy UA
                        </>
                      )}
                    </button>
                  </div>
                  <p className="break-all font-mono text-[11.5px] leading-relaxed text-gray-700">
                    {event.userAgent}
                  </p>
                </div>
              )}
            </div>
          </section>

          {/* Event Context & Payload */}
          {(methodLabel || identifier || extraData.length > 0 || newDevice) && (
            <section className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
              <div className="border-b border-gray-100 px-5 py-4 sm:px-6">
                <SectionHeader
                  icon={<Activity className="w-3.5 h-3.5" />}
                  label="Authentication context & payload"
                  noMargin
                />
              </div>
              <div className="px-5 py-2 sm:px-6">
                <dl className="divide-y divide-gray-100">
                  {methodLabel && <DataRow label="Authentication method" value={methodLabel} />}
                  {identifier && <DataRow label="Submitted identifier" value={identifier} mono />}
                  <DataRow
                    label="Device recognition"
                    value={newDevice ? 'New / unrecognized device' : 'Previously seen device'}
                  />
                  {extraData.map(([k, v]) => (
                    <DataRow
                      key={k}
                      label={formatLabel(k)}
                      value={typeof v === 'object' ? JSON.stringify(v) : String(v)}
                      mono={typeof v === 'object'}
                    />
                  ))}
                </dl>
              </div>
            </section>
          )}

          {/* Session frequency & duration timeline chart (Recharts) */}
          <SessionTimelineChart
            userId={event.userId}
            points={sessionTimeline?.points ?? []}
          />

          {/* Interactive Account Auth Timeline */}
          {timeline.length > 0 && (
            <section className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
              <div className="border-b border-gray-100 px-5 py-4 sm:px-6 flex items-center justify-between gap-2">
                <SectionHeader
                  icon={<Clock className="w-3.5 h-3.5" />}
                  label="Recent auth timeline for this account"
                  count={timeline.length}
                  noMargin
                />
                <span className="text-[11px] text-gray-400 hidden sm:inline">
                  Select any event to inspect
                </span>
              </div>

              <ul className="divide-y divide-gray-100">
                {timeline.map((t) => {
                  const tTone =
                    EVENT_COLORS[t.eventType] || 'bg-gray-100 text-gray-600 border-gray-200'
                  const tIcon = EVENT_ICONS[t.eventType] || <Activity className="h-3.5 w-3.5" />
                  const isCurrent = t.id === event.id
                  const tDevice = deviceFromUA(t.userAgent)
                  const tMethod = formatAuthMethod(
                    (t.eventData as Record<string, unknown>)?.method,
                  )
                  return (
                    <li key={t.id}>
                      <Link
                        href={`/admin/activity/${t.id}`}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={cn(
                          'flex items-center justify-between gap-3 px-5 py-3.5 sm:px-6 transition-colors',
                          isCurrent
                            ? 'bg-[#FAF6FB]'
                            : 'hover:bg-gray-50/80',
                        )}
                      >
                        <div className="flex items-start gap-3 min-w-0">
                          <span
                            className={cn(
                              'flex h-8 w-8 items-center justify-center rounded-xl border flex-shrink-0 mt-0.5',
                              tTone,
                            )}
                          >
                            {tIcon}
                          </span>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="text-sm font-semibold text-gray-900">
                                {formatLabel(t.eventType)}
                              </span>
                              <span className="font-mono text-[11px] text-gray-400">
                                #{t.id}
                              </span>
                              {tMethod && (
                                <span className="rounded-md border border-gray-200 bg-white px-1.5 py-0.5 text-[10.5px] font-medium text-gray-600">
                                  {tMethod}
                                </span>
                              )}
                              {isCurrent && (
                                <span className="rounded-full bg-[#7B2D8E] px-2 py-0.5 text-[10px] font-semibold text-white">
                                  Current
                                </span>
                              )}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-gray-500">
                              <span className="inline-flex items-center gap-1">
                                <tDevice.Icon className="h-3 w-3 text-gray-400" />
                                {tDevice.label}
                              </span>
                              {t.ipAddress && (
                                <span className="font-mono text-[11px] text-gray-500">
                                  · {t.ipAddress}
                                </span>
                              )}
                              <span>
                                · {new Date(t.createdAt).toLocaleString()}
                              </span>
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <span className="text-xs font-medium text-gray-500 tabular-nums hidden sm:inline">
                            {formatRelative(t.createdAt)}
                          </span>
                          <ChevronRight
                            className={cn(
                              'h-4 w-4',
                              isCurrent ? 'text-[#7B2D8E]' : 'text-gray-300',
                            )}
                          />
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
        </div>

        {/* ─────────────── Right Rail ─────────────── */}
        <div className="space-y-5">
          {/* Security Verdict Card */}
          <section
            className={cn(
              'rounded-2xl border overflow-hidden',
              assessment.level === 'high'
                ? 'border-[#5A1D6A]/40 bg-[#FAF6FB]'
                : assessment.level === 'watch'
                  ? 'border-[#7B2D8E]/30 bg-[#FAF6FB]'
                  : 'border-gray-200 bg-white',
            )}
          >
            <div className="border-b border-gray-200/70 px-5 py-3.5 flex items-center justify-between gap-2">
              <SectionHeader
                icon={<ShieldCheck className="w-3.5 h-3.5" />}
                label="Security assessment"
                noMargin
              />
              <span
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold border',
                  assessment.level === 'ok'
                    ? 'bg-[#7B2D8E] text-white border-[#7B2D8E]'
                    : 'bg-white text-[#5A1D6A] border-[#5A1D6A]/35',
                )}
              >
                {assessment.badge}
              </span>
            </div>

            <div className="p-5 space-y-4">
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    'flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl border',
                    assessment.level === 'ok'
                      ? 'bg-[#7B2D8E] text-white border-[#7B2D8E]'
                      : 'bg-white text-[#5A1D6A] border-[#5A1D6A]/30',
                  )}
                >
                  {assessment.level === 'ok' ? (
                    <ShieldCheck className="h-5 w-5" />
                  ) : (
                    <ShieldAlert className="h-5 w-5" />
                  )}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-gray-900">{assessment.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-gray-600">{assessment.note}</p>
                </div>
              </div>

              <div className="rounded-xl border border-gray-200 bg-white divide-y divide-gray-100 text-xs">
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
                  value={
                    ipInsight.failed === 0
                      ? '0 failed attempts'
                      : `${ipInsight.failed} failed`
                  }
                  ok={ipInsight.failed < 3}
                />
              </div>
            </div>
          </section>

          {/* Tamper-Evident Cryptographic Hash Chain Showcase */}
          <section className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
            <div className="border-b border-gray-100 px-5 py-3.5 flex items-center justify-between gap-2">
              <SectionHeader
                icon={<Fingerprint className="w-3.5 h-3.5" />}
                label="Tamper-evident chain"
                noMargin
              />
              <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#7B2D8E] bg-[#FAF6FB] border border-[#7B2D8E]/20 rounded px-1.5 py-0.5">
                SHA-256
              </span>
            </div>

            <div className="p-5">
              {/* Predecessor Hash Node */}
              <HashBlock
                icon={<Link2 className="h-3.5 w-3.5" />}
                label="Predecessor Hash (prev_hash)"
                value={event.prevHash}
                emptyLabel="GENESIS_BLOCK · Start of audit chain"
                onCopy={event.prevHash ? () => copy('prev', event.prevHash || '') : undefined}
                copied={copied === 'prev'}
              />

              {/* Visual Chain Connector */}
              <div className="flex items-center gap-2.5 pl-4 py-2">
                <div className="flex flex-col items-center">
                  <span className="h-2.5 w-px bg-[#7B2D8E]/40" />
                  <span
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded-full border text-[10px]',
                      integrity.chainLinkIntact
                        ? 'border-[#7B2D8E] bg-[#7B2D8E] text-white'
                        : 'border-[#5A1D6A] bg-white text-[#5A1D6A]',
                    )}
                  >
                    {integrity.chainLinkIntact ? (
                      <Check className="h-3 w-3" />
                    ) : (
                      <AlertCircle className="h-3 w-3" />
                    )}
                  </span>
                  <span className="h-2.5 w-px bg-[#7B2D8E]/40" />
                </div>
                <span className="text-[11px] font-medium text-gray-600">
                  {integrity.isGenesis
                    ? 'Genesis root anchor verified'
                    : integrity.chainLinkIntact
                      ? 'Matches preceding block digest'
                      : 'Digest link broken'}
                </span>
              </div>

              {/* Current Hash Node */}
              <HashBlock
                icon={<Fingerprint className="h-3.5 w-3.5" />}
                label={`Record #${event.id} Digest (this_hash)`}
                value={event.thisHash}
                emptyLabel="Not computed"
                highlight
                onCopy={event.thisHash ? () => copy('this', event.thisHash || '') : undefined}
                copied={copied === 'this'}
              />
            </div>
          </section>

          {/* Audit Record Metadata */}
          <section className="rounded-2xl border border-gray-200 bg-white overflow-hidden">
            <div className="border-b border-gray-100 px-5 py-3.5">
              <SectionHeader
                icon={<CalendarDays className="w-3.5 h-3.5" />}
                label="Record metadata"
                noMargin
              />
            </div>
            <div className="px-5 py-2">
              <dl className="divide-y divide-gray-100">
                <DataRow label="Record ID" value={`#${event.id}`} mono />
                <DataRow label="Event key" value={event.eventType} mono />
                <DataRow label="Local timestamp" value={created.toLocaleString()} />
                <DataRow label="UTC ISO-8601" value={created.toISOString()} mono />
                {event.userCreatedAt && (
                  <DataRow
                    label="Account created"
                    value={new Date(event.userCreatedAt).toLocaleDateString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                    })}
                  />
                )}
              </dl>
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

function HeroStat({
  icon,
  label,
  value,
  mono,
  className,
}: {
  icon: React.ReactNode
  label: string
  value: string
  mono?: boolean
  className?: string
}) {
  return (
    <div className={cn('min-w-0 px-3.5 py-2.5 sm:px-4', className)}>
      <span className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-[#E9D5FF]">
        {icon}
        {label}
      </span>
      <span
        className={cn(
          'mt-1 block truncate text-xs sm:text-sm font-semibold text-white',
          mono && 'font-mono text-xs',
        )}
      >
        {value}
      </span>
    </div>
  )
}

function SectionHeader({
  icon,
  label,
  count,
  noMargin,
}: {
  icon: React.ReactNode
  label: string
  count?: number
  noMargin?: boolean
}) {
  return (
    <div className={cn('flex items-center gap-2', !noMargin && 'mb-4')}>
      <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#7B2D8E]/10 text-[#7B2D8E] shrink-0">
        {icon}
      </span>
      <h2 className="text-xs font-semibold uppercase tracking-[0.14em] text-gray-700">{label}</h2>
      {typeof count === 'number' && (
        <span className="rounded-full bg-[#FAF6FB] border border-[#7B2D8E]/20 px-2 py-0.5 text-[10.5px] font-semibold text-[#7B2D8E] tabular-nums">
          {count}
        </span>
      )}
    </div>
  )
}

function InfoTile({
  icon,
  label,
  value,
  mono,
  onCopy,
  copied,
}: {
  icon: React.ReactNode
  label: string
  value: string
  mono?: boolean
  onCopy?: () => void
  copied?: boolean
}) {
  const body = (
    <>
      <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FAF6FB] border border-[#7B2D8E]/15 text-[#7B2D8E] flex-shrink-0">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[10.5px] font-semibold uppercase tracking-[0.12em] text-gray-400">
          {label}
        </span>
        <span
          className={cn(
            'mt-0.5 block truncate text-sm font-semibold text-gray-900',
            mono && 'font-mono text-[12.5px]',
          )}
        >
          {value}
        </span>
      </span>
      {onCopy &&
        (copied ? (
          <Check className="h-4 w-4 text-[#7B2D8E] shrink-0" />
        ) : (
          <Copy className="h-4 w-4 text-gray-300 group-hover:text-[#7B2D8E] shrink-0" />
        ))}
    </>
  )
  if (onCopy) {
    return (
      <button
        type="button"
        onClick={onCopy}
        className="group flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3.5 py-3 text-left transition-colors hover:border-[#7B2D8E]/40 hover:bg-[#FAF6FB] cursor-pointer"
      >
        {body}
      </button>
    )
  }
  return (
    <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3.5 py-3">
      {body}
    </div>
  )
}

function DataRow({
  label,
  value,
  mono,
}: {
  label: string
  value: string
  mono?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5">
      <dt className="text-xs text-gray-500 flex-shrink-0">{label}</dt>
      <dd
        className={cn(
          'text-xs sm:text-[13px] font-medium text-gray-900 text-right break-all min-w-0',
          mono && 'font-mono text-[11.5px] text-gray-700',
        )}
      >
        {value}
      </dd>
    </div>
  )
}

function SignalRow({
  label,
  value,
  ok,
}: {
  label: string
  value: string
  ok: boolean
}) {
  return (
    <div className="flex items-center justify-between gap-2 px-3.5 py-2.5">
      <span className="text-gray-500">{label}</span>
      <span
        className={cn(
          'inline-flex items-center gap-1.5 font-semibold',
          ok ? 'text-[#7B2D8E]' : 'text-[#5A1D6A]',
        )}
      >
        <span
          className={cn(
            'h-1.5 w-1.5 rounded-full',
            ok ? 'bg-[#7B2D8E]' : 'bg-[#5A1D6A]',
          )}
        />
        {value}
      </span>
    </div>
  )
}

function HashBlock({
  icon,
  label,
  value,
  emptyLabel,
  highlight,
  onCopy,
  copied,
}: {
  icon: React.ReactNode
  label: string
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
        highlight
          ? 'border-[#7B2D8E]/30 bg-[#FAF6FB]'
          : 'border-gray-200 bg-gray-50/60',
      )}
    >
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-gray-500">
          <span className="text-[#7B2D8E]">{icon}</span>
          {label}
        </span>
        {onCopy && (
          <button
            type="button"
            onClick={onCopy}
            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7B2D8E] hover:text-[#5A1D6A] cursor-pointer"
            aria-label={`Copy ${label}`}
          >
            {copied ? (
              <>
                <Check className="h-3 w-3" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                Copy
              </>
            )}
          </button>
        )}
      </div>
      <p className="break-all font-mono text-[11px] leading-relaxed text-gray-700">
        {value || emptyLabel}
      </p>
    </div>
  )
}
