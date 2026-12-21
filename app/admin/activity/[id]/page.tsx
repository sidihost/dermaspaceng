'use client'

/**
 * Admin login-activity detail page.
 *
 * Inspects a single authentication event from the tamper-evident ledger,
 * opened from /admin/activity (Login activity tab).
 *
 * Design system:
 *   • Crisp white architectural surfaces on gray-50 canvas, 1px hairline
 *     dividers, high-contrast ink typography, and surgical Dermaspace
 *     brand purple (#7B2D8E), deep plum (#5A1D6A), and soft lilac (#FAF6FB).
 *   • Zero gradients, zero drop shadows, zero Sparkles/Zap icons, zero
 *     decorative pill clutter, zero over-nested boxes.
 *
 * Read path: GET /api/admin/activity/logins/[id]
 */

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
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
  User as UserIcon,
  ChevronLeft,
  ChevronRight,
  Code2,
  SlidersHorizontal,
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

type InspectorTab = 'details' | 'json'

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
  const map: Record<string, string> = {
    signin: 'Sign-in succeeded',
    signin_failed: 'Failed sign-in attempt',
    signup: 'Account created',
    logout: 'Signed out',
    password_change: 'Password changed',
    password_reset_requested: 'Password reset requested',
    role_change: 'Role updated',
    '2fa_enabled': 'Two-factor enabled',
    '2fa_disabled': 'Two-factor disabled',
  }
  return map[s] || s.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatAuthMethod(raw: unknown): string | null {
  if (typeof raw !== 'string' || !raw.trim()) return null
  const normalized = raw.trim().toLowerCase()
  const map: Record<string, string> = {
    password: 'Password',
    email: 'Email & Password',
    google: 'Google OAuth',
    microsoft: 'Microsoft OAuth',
    x: 'X OAuth',
    passkey: 'WebAuthn Passkey',
    totp: 'Authenticator 2FA',
    '2fa': 'Two-Factor Auth',
    backup_code: '2FA Backup Code',
    otp: 'Email Verification Code',
  }
  return map[normalized] || normalized.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())
}

function deviceFromUA(ua: string | null): { label: string; Icon: typeof Monitor } {
  if (!ua) return { label: 'Unknown device', Icon: Globe }
  const lower = ua.toLowerCase()
  if (/ipad|tablet/.test(lower)) return { label: 'Tablet', Icon: Tablet }
  if (/iphone|android|mobile/.test(lower)) return { label: 'Mobile', Icon: Smartphone }
  return { label: 'Desktop', Icon: Monitor }
}

function browserFromUA(ua: string | null): string {
  if (!ua) return 'Unknown browser'
  if (/edg\//i.test(ua)) return 'Edge'
  if (/opr\/|opera/i.test(ua)) return 'Opera'
  if (/chrome|crios/i.test(ua) && !/edg\//i.test(ua)) return 'Chrome'
  if (/firefox|fxios/i.test(ua)) return 'Firefox'
  if (/safari/i.test(ua) && !/chrome|crios/i.test(ua)) return 'Safari'
  return 'Browser'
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

function shortenHash(hash: string | null): string {
  if (!hash) return '—'
  if (hash.length <= 24) return hash
  return `${hash.slice(0, 14)}…${hash.slice(-10)}`
}

export default function LoginEventDetailPage() {
  const params = useParams<{ id: string }>()
  const id = params?.id

  const [data, setData] = useState<DetailResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [copied, setCopied] = useState<string | null>(null)
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('details')

  useEffect(() => {
    if (!id) return
    let cancelled = false
    ;(async () => {
      setLoading(true)
      setError(null)
      try {
        const res = await fetch(`/api/admin/activity/logins/${id}`, {
          cache: 'no-store',
          credentials: 'include',
        })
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
    return <LoginDetailSkeleton />
  }

  if (error || !data) {
    return (
      <div className="max-w-md mx-auto mt-14 rounded-2xl border border-gray-200/80 bg-white p-8 text-center">
        <div className="w-11 h-11 rounded-xl bg-[#FAF6FB] border border-[#7B2D8E]/15 flex items-center justify-center mx-auto mb-3.5">
          <AlertCircle className="w-5 h-5 text-[#7B2D8E]" />
        </div>
        <h2 className="text-base font-semibold text-gray-900 mb-1">Unable to load event</h2>
        <p className="text-xs text-gray-500 mb-5 leading-relaxed">{error || 'Unknown error'}</p>
        <Link
          href="/admin/activity?tab=logins"
          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-xl bg-[#7B2D8E] text-white text-xs font-semibold hover:bg-[#5A1D6A] transition-colors"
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
        label: 'Integrity mismatch',
        summary: 'Chain link mismatch',
        note: 'This record digest link does not match the preceding block in the security ledger. Audit surrounding events immediately.',
      }
    }
    if (isFailure && ipInsight.failed >= 3) {
      return {
        level: 'high' as const,
        label: 'Elevated risk',
        summary: `${ipInsight.failed} failed attempts on IP`,
        note: `${ipInsight.failed} failed sign-in events originate from this IP address. Monitor for automated credential attempts.`,
      }
    }
    if (isFailure) {
      return {
        level: 'watch' as const,
        label: 'Unsuccessful attempt',
        summary: 'No session established',
        note: 'Authentication did not complete. Check the timeline below to confirm whether the user signed in cleanly afterward.',
      }
    }
    if (newDevice) {
      return {
        level: 'watch' as const,
        label: 'First-seen device',
        summary: 'New browser or OS signature',
        note: 'First sign-in recorded from this client signature. Verified accounts receive an automatic device alert.',
      }
    }
    return {
      level: 'ok' as const,
      label: 'Verified',
      summary: 'Routine authentication',
      note: 'Recognized client behavior with an intact SHA-256 ledger link and clean IP reputation.',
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
  const jsonLines = auditJsonPayload.split('\n')

  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-12">
      {/* ─────────────── Top Navigation & Actions Bar ─────────────── */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs">
          <Link
            href="/admin/activity?tab=logins"
            className="inline-flex items-center gap-1.5 h-8 px-2.5 -ml-2.5 rounded-lg font-medium text-gray-600 hover:bg-white hover:text-[#7B2D8E] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Login activity</span>
          </Link>
          <span className="text-gray-300 select-none">/</span>
          <span className="font-mono text-gray-900 font-medium tabular-nums">
            Event #{event.id}
          </span>
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          {(adjacentEvents.newerId || adjacentEvents.olderId) && (
            <div className="inline-flex items-center rounded-xl border border-gray-200/80 bg-white p-0.5">
              {adjacentEvents.newerId ? (
                <Link
                  href={`/admin/activity/${adjacentEvents.newerId}`}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-medium text-gray-700 hover:bg-[#FAF6FB] hover:text-[#7B2D8E] transition-colors"
                  title={`Newer event #${adjacentEvents.newerId}`}
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Newer</span>
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-gray-300 select-none">
                  <ChevronLeft className="w-3.5 h-3.5" />
                  <span>Newer</span>
                </span>
              )}
              <span className="h-3.5 w-px bg-gray-100" aria-hidden="true" />
              {adjacentEvents.olderId ? (
                <Link
                  href={`/admin/activity/${adjacentEvents.olderId}`}
                  className="inline-flex items-center gap-1 h-7 px-2.5 rounded-lg text-xs font-medium text-gray-700 hover:bg-[#FAF6FB] hover:text-[#7B2D8E] transition-colors"
                  title={`Older event #${adjacentEvents.olderId}`}
                >
                  <span>Older</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              ) : (
                <span className="inline-flex items-center gap-1 h-7 px-2.5 text-xs font-medium text-gray-300 select-none">
                  <span>Older</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={() => copy('json', auditJsonPayload)}
            className="inline-flex items-center gap-1.5 h-8 px-3 rounded-xl border border-gray-200/80 bg-white text-xs font-medium text-gray-700 hover:border-[#7B2D8E]/40 hover:text-[#7B2D8E] transition-colors cursor-pointer"
          >
            {copied === 'json' ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#7B2D8E]" />
                <span className="text-[#7B2D8E]">Copied JSON</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy JSON</span>
              </>
            )}
          </button>

          {profileHref && (
            <Link
              href={profileHref}
              className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-xl bg-[#7B2D8E] text-white text-xs font-medium hover:bg-[#5A1D6A] transition-colors"
            >
              <UserIcon className="w-3.5 h-3.5" />
              <span>
                {event.userRole === 'staff' || event.userRole === 'admin'
                  ? 'Staff profile'
                  : 'Client profile'}
              </span>
              <ArrowUpRight className="w-3.5 h-3.5 opacity-85" />
            </Link>
          )}
        </div>
      </div>

      {/* ─────────────── Crisp Architectural Overview Header ─────────────── */}
      <section className="overflow-hidden rounded-2xl border border-gray-200/80 bg-white">
        {/* Top 2px solid brand accent rule */}
        <div
          className={cn(
            'h-0.5 w-full',
            assessment.level === 'ok' ? 'bg-[#7B2D8E]' : 'bg-[#5A1D6A]',
          )}
        />

        <div className="px-5 py-5 sm:px-7 sm:py-6">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
            {/* Actor + Event Identity */}
            <div className="flex items-start gap-4 min-w-0">
              <div className="relative shrink-0">
                <div className="h-13 w-13 sm:h-14 sm:w-14 rounded-2xl bg-[#FAF6FB] border border-[#7B2D8E]/15 flex items-center justify-center text-base font-semibold text-[#7B2D8E] overflow-hidden">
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
                    'absolute -bottom-1 -right-1 flex h-6 w-6 items-center justify-center rounded-lg ring-2 ring-white',
                    isFailure
                      ? 'bg-[#5A1D6A] text-white'
                      : 'bg-[#7B2D8E] text-white',
                  )}
                  title={formatLabel(event.eventType)}
                >
                  {eventIcon}
                </span>
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7B2D8E]">
                  <span>{formatLabel(event.eventType)}</span>
                  <span className="text-gray-300 font-normal">·</span>
                  <span className="font-mono text-gray-500 normal-case tracking-normal font-medium">
                    #{event.id}
                  </span>
                </div>

                <h1 className="mt-1 text-xl sm:text-[22px] font-semibold text-gray-950 tracking-tight leading-snug break-words">
                  {event.userName}
                </h1>

                {/* Subtle inline identity bar — zero pill clutter */}
                <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                  {event.userRole && (
                    <span className="capitalize font-medium text-gray-700">
                      {event.userRole === 'user' ? 'Client' : event.userRole}
                    </span>
                  )}

                  {event.userEmail && (
                    <button
                      type="button"
                      onClick={() => copy('email', event.userEmail || '')}
                      className="group inline-flex items-center gap-1.5 text-gray-600 hover:text-[#7B2D8E] transition-colors cursor-pointer max-w-full"
                      title="Copy email address"
                    >
                      <Mail className="h-3.5 w-3.5 text-gray-400 group-hover:text-[#7B2D8E] shrink-0" />
                      <span className="truncate">{event.userEmail}</span>
                      {copied === 'email' ? (
                        <Check className="h-3 w-3 text-[#7B2D8E] shrink-0" />
                      ) : (
                        <Copy className="h-3 w-3 text-gray-300 group-hover:text-[#7B2D8E] shrink-0" />
                      )}
                    </button>
                  )}

                  {event.userId && (
                    <button
                      type="button"
                      onClick={() => copy('uid', event.userId || '')}
                      className="group inline-flex items-center gap-1 font-mono text-[11.5px] text-gray-500 hover:text-[#7B2D8E] transition-colors cursor-pointer"
                      title={`Copy user ID (${event.userId})`}
                    >
                      <span>
                        {event.userId.slice(0, 8)}…{event.userId.slice(-4)}
                      </span>
                      {copied === 'uid' ? (
                        <Check className="h-3 w-3 text-[#7B2D8E] shrink-0" />
                      ) : (
                        <Copy className="h-3 w-3 text-gray-300 group-hover:text-[#7B2D8E] shrink-0" />
                      )}
                    </button>
                  )}

                  {event.userCreatedAt && (
                    <span className="text-gray-400 hidden sm:inline">
                      Joined{' '}
                      {new Date(event.userCreatedAt).toLocaleDateString('en-US', {
                        month: 'short',
                        year: 'numeric',
                      })}
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Clean Right-Aligned Timestamp */}
            <div className="sm:text-right shrink-0 pl-17 sm:pl-0">
              <p className="text-sm font-semibold text-gray-950 tabular-nums">
                {formatRelative(event.createdAt)}
              </p>
              <p className="mt-0.5 text-xs text-gray-500 tabular-nums">
                {createdDate} · {createdTime}
              </p>
              <p className="mt-0.5 font-mono text-[11px] text-gray-400 tabular-nums">
                UTC {created.toISOString().slice(11, 19)}
              </p>
            </div>
          </div>
        </div>

        {/* 4-Column Hairline Telemetry Strip (Zero Redundant Boxes Below) */}
        <div className="grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-gray-100 border-t border-gray-100 bg-[#FAF6FB]/55">
          <TelemetryCell
            icon={
              assessment.level === 'ok' ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <ShieldAlert className="h-3.5 w-3.5" />
              )
            }
            label="Security Verdict"
            value={assessment.label}
            sub={assessment.summary}
            dotTone={assessment.level === 'ok' ? 'purple' : 'plum'}
            className="border-r border-gray-100"
          />

          <TelemetryCell
            icon={<device.Icon className="h-3.5 w-3.5" />}
            label="Client & Platform"
            value={`${browser} on ${os}`}
            sub={`${device.label} · ${newDevice ? 'First-seen device' : 'Recognized device'}`}
            className="lg:border-r lg:border-gray-100"
          />

          <TelemetryCell
            icon={<Globe className="h-3.5 w-3.5" />}
            label="Origin IP"
            value={event.ipAddress || 'Unknown'}
            sub={
              ipInsight.total > 0
                ? `${ipCleanPct}% clean · ${ipInsight.total} event${ipInsight.total === 1 ? '' : 's'}`
                : 'No prior IP history'
            }
            mono
            onCopy={event.ipAddress ? () => copy('ip', event.ipAddress || '') : undefined}
            copied={copied === 'ip'}
            className="border-r border-gray-100"
          />

          <TelemetryCell
            icon={<Fingerprint className="h-3.5 w-3.5" />}
            label="Auth & Ledger"
            value={methodLabel || formatLabel(event.eventType)}
            sub={
              integrity.isGenesis
                ? 'Genesis block · Intact'
                : integrity.chainLinkIntact
                  ? 'SHA-256 link verified'
                  : 'Chain link mismatch'
            }
          />
        </div>
      </section>

      {/* ─────────────── Main Two-Column Inspection Workspace ─────────────── */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
        {/* Left / Primary Column */}
        <div className="space-y-5 min-w-0">
          {/* Session Frequency & Duration Chart */}
          <SessionTimelineChart
            userId={event.userId}
            points={sessionTimeline?.points ?? []}
          />

          {/* Modern Tabbed Event & Payload Inspector */}
          <section className="rounded-2xl border border-gray-200/80 bg-white overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 px-5 sm:px-6">
              <div role="tablist" aria-label="Event inspector" className="flex items-center gap-5">
                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectorTab === 'details'}
                  onClick={() => setInspectorTab('details')}
                  className={cn(
                    'relative inline-flex items-center gap-1.5 py-3.5 text-xs font-semibold transition-colors cursor-pointer',
                    inspectorTab === 'details'
                      ? 'text-[#7B2D8E]'
                      : 'text-gray-500 hover:text-gray-900',
                  )}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  <span>Event Specifications</span>
                  {inspectorTab === 'details' && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#7B2D8E]" />
                  )}
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={inspectorTab === 'json'}
                  onClick={() => setInspectorTab('json')}
                  className={cn(
                    'relative inline-flex items-center gap-1.5 py-3.5 text-xs font-semibold transition-colors cursor-pointer',
                    inspectorTab === 'json'
                      ? 'text-[#7B2D8E]'
                      : 'text-gray-500 hover:text-gray-900',
                  )}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>Raw Audit JSON</span>
                  {inspectorTab === 'json' && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#7B2D8E]" />
                  )}
                </button>
              </div>

              {inspectorTab === 'json' && (
                <button
                  type="button"
                  onClick={() => copy('json-tab', auditJsonPayload)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#7B2D8E] hover:text-[#5A1D6A] cursor-pointer py-2"
                >
                  {copied === 'json-tab' ? (
                    <>
                      <Check className="h-3.5 w-3.5" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy payload</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {inspectorTab === 'details' ? (
              <div className="divide-y divide-gray-100">
                <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-gray-100">
                  <SpecField label="Event key" value={event.eventType} mono />
                  <SpecField
                    label="Authentication method"
                    value={methodLabel || 'Standard session'}
                  />
                </div>

                <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-gray-100">
                  <SpecField
                    label="Device recognition"
                    value={newDevice ? 'First-seen client signature' : 'Previously recognized device'}
                  />
                  <SpecField
                    label="Submitted identifier"
                    value={identifier || event.userEmail || '—'}
                    mono={Boolean(identifier)}
                  />
                </div>

                <div className="grid sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-gray-100">
                  <SpecField label="Local timestamp" value={created.toLocaleString()} />
                  <SpecField
                    label="UTC ISO-8601"
                    value={created.toISOString()}
                    mono
                    onCopy={() => copy('iso', created.toISOString())}
                    copied={copied === 'iso'}
                  />
                </div>

                {extraData.length > 0 && (
                  <div className="divide-y divide-gray-100">
                    {extraData.map(([k, v]) => (
                      <SpecField
                        key={k}
                        label={k.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                        value={typeof v === 'object' ? JSON.stringify(v) : String(v)}
                        mono={typeof v === 'object'}
                      />
                    ))}
                  </div>
                )}

                {event.userAgent && (
                  <div className="px-5 py-4 sm:px-6 bg-[#FAF6FB]/40">
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-[11px] font-medium text-gray-500">
                        User-Agent signature
                      </span>
                      <button
                        type="button"
                        onClick={() => copy('ua', event.userAgent || '')}
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7B2D8E] hover:text-[#5A1D6A] cursor-pointer"
                      >
                        {copied === 'ua' ? (
                          <>
                            <Check className="h-3 w-3" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy UA</span>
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
            ) : (
              <div className="p-4 sm:p-5 bg-[#FAF6FB]/45 overflow-x-auto">
                <pre className="font-mono text-[11.5px] leading-6 text-gray-800">
                  {jsonLines.map((line, i) => (
                    <div key={i} className="flex">
                      <span className="w-8 shrink-0 select-none pr-3 text-right text-gray-400 tabular-nums">
                        {i + 1}
                      </span>
                      <span className="whitespace-pre">{line}</span>
                    </div>
                  ))}
                </pre>
              </div>
            )}
          </section>

          {/* Connected Vertical Account Activity Timeline */}
          {timeline.length > 0 && (
            <section className="rounded-2xl border border-gray-200/80 bg-white overflow-hidden">
              <div className="border-b border-gray-100 px-5 py-4 sm:px-6 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Clock className="w-4 h-4 text-[#7B2D8E]" />
                  <h2 className="text-sm font-semibold text-gray-900">
                    Account authentication stream
                  </h2>
                  <span className="text-xs text-gray-400 tabular-nums">
                    ({timeline.length})
                  </span>
                </div>
                <span className="text-[11px] text-gray-400 hidden sm:inline">
                  Click any entry to inspect
                </span>
              </div>

              <ol className="relative divide-y divide-gray-100">
                {timeline.map((t, index) => {
                  const isCurrent = t.id === event.id
                  const isLast = index === timeline.length - 1
                  const tFailed =
                    t.eventType === 'signin_failed' || t.eventType === '2fa_disabled'
                  const tIcon = EVENT_ICONS[t.eventType] || <Activity className="h-3.5 w-3.5" />
                  const tDevice = deviceFromUA(t.userAgent)
                  const tBrowser = browserFromUA(t.userAgent)
                  const tMethod = formatAuthMethod(
                    (t.eventData as Record<string, unknown>)?.method,
                  )

                  return (
                    <li key={t.id} className="relative">
                      {/* Continuous vertical connector rail */}
                      {!isLast && (
                        <span
                          aria-hidden="true"
                          className="pointer-events-none absolute left-[33px] sm:left-[37px] top-10 -bottom-3 w-px bg-gray-200"
                        />
                      )}

                      <Link
                        href={`/admin/activity/${t.id}`}
                        aria-current={isCurrent ? 'page' : undefined}
                        className={cn(
                          'group relative flex items-center justify-between gap-3 px-5 py-3.5 sm:px-6 transition-colors',
                          isCurrent ? 'bg-[#FAF6FB]/85' : 'hover:bg-gray-50/75',
                        )}
                      >
                        {isCurrent && (
                          <span
                            aria-hidden="true"
                            className="absolute inset-y-0 left-0 w-0.5 bg-[#7B2D8E]"
                          />
                        )}

                        <div className="flex items-start gap-3.5 min-w-0">
                          <span
                            className={cn(
                              'relative z-10 flex h-7 w-7 items-center justify-center rounded-lg border shrink-0 mt-0.5 transition-colors',
                              isCurrent
                                ? 'bg-[#7B2D8E] text-white border-[#7B2D8E]'
                                : tFailed
                                  ? 'bg-white text-[#5A1D6A] border-[#5A1D6A]/35 group-hover:border-[#5A1D6A]'
                                  : 'bg-white text-gray-600 border-gray-200 group-hover:border-[#7B2D8E]/40 group-hover:text-[#7B2D8E]',
                            )}
                          >
                            {tIcon}
                          </span>

                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              <span
                                className={cn(
                                  'text-[13.5px] font-semibold',
                                  isCurrent ? 'text-[#7B2D8E]' : 'text-gray-900',
                                )}
                              >
                                {formatLabel(t.eventType)}
                              </span>
                              <span className="font-mono text-[11px] text-gray-400 tabular-nums">
                                #{t.id}
                              </span>
                              {tMethod && (
                                <span className="text-xs text-gray-500">· {tMethod}</span>
                              )}
                            </div>

                            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-gray-500">
                              <span className="inline-flex items-center gap-1">
                                <tDevice.Icon className="h-3 w-3 text-gray-400" />
                                {tBrowser} · {tDevice.label}
                              </span>
                              {t.ipAddress && (
                                <>
                                  <span className="text-gray-300">·</span>
                                  <span className="font-mono text-[11px] text-gray-500">
                                    {t.ipAddress}
                                  </span>
                                </>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right hidden sm:block">
                            <p className="text-xs font-medium text-gray-700 tabular-nums">
                              {formatRelative(t.createdAt)}
                            </p>
                            <p className="text-[11px] text-gray-400 tabular-nums">
                              {new Date(t.createdAt).toLocaleTimeString('en-US', {
                                hour: 'numeric',
                                minute: '2-digit',
                              })}
                            </p>
                          </div>
                          <ChevronRight
                            className={cn(
                              'h-4 w-4 transition-transform group-hover:translate-x-0.5',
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

        {/* ─────────────── Right Rail (Security & Cryptographic Proof) ─────────────── */}
        <aside className="space-y-5">
          {/* Security Assessment */}
          <section className="rounded-2xl border border-gray-200/80 bg-white overflow-hidden">
            <div className="border-b border-gray-100 px-5 py-4 flex items-center gap-2">
              {assessment.level === 'ok' ? (
                <ShieldCheck className="w-4 h-4 text-[#7B2D8E]" />
              ) : (
                <ShieldAlert className="w-4 h-4 text-[#5A1D6A]" />
              )}
              <h2 className="text-sm font-semibold text-gray-900">Security posture</h2>
            </div>

            <div className="p-5 space-y-4">
              <div
                className={cn(
                  'rounded-xl border p-3.5',
                  assessment.level === 'ok'
                    ? 'border-[#7B2D8E]/15 bg-[#FAF6FB]/70'
                    : 'border-[#5A1D6A]/25 bg-[#FAF6FB]',
                )}
              >
                <p className="text-xs font-semibold text-gray-900">{assessment.summary}</p>
                <p className="mt-1 text-xs leading-relaxed text-gray-600">{assessment.note}</p>
              </div>

              <div className="divide-y divide-gray-100 text-xs">
                <SignalRow
                  label="Ledger chain"
                  value={
                    integrity.isGenesis
                      ? 'Genesis anchor'
                      : integrity.chainLinkIntact
                        ? 'Intact'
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
                  label="IP failures"
                  value={
                    ipInsight.failed === 0
                      ? '0 failed'
                      : `${ipInsight.failed} failed`
                  }
                  ok={ipInsight.failed < 3}
                />
              </div>

              {ipInsight.total > 0 && (
                <div className="pt-1">
                  <div className="flex items-center justify-between text-[11px] text-gray-500 mb-1.5">
                    <span>IP success ratio</span>
                    <span className="font-mono font-medium text-gray-700 tabular-nums">
                      {ipCleanCount}/{ipInsight.total} ({ipCleanPct}%)
                    </span>
                  </div>
                  <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-gray-100">
                    <div
                      className="h-full bg-[#7B2D8E]"
                      style={{ width: `${ipCleanPct}%` }}
                    />
                    {ipInsight.failed > 0 && (
                      <div
                        className="h-full bg-[#5A1D6A]/40"
                        style={{ width: `${100 - ipCleanPct}%` }}
                      />
                    )}
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Tamper-Evident Cryptographic Hash Chain */}
          <section className="rounded-2xl border border-gray-200/80 bg-white overflow-hidden">
            <div className="border-b border-gray-100 px-5 py-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Fingerprint className="w-4 h-4 text-[#7B2D8E]" />
                <h2 className="text-sm font-semibold text-gray-900">Cryptographic proof</h2>
              </div>
              <span className="font-mono text-[10.5px] text-gray-400">SHA-256</span>
            </div>

            <div className="p-5">
              <DigestNode
                icon={<Link2 className="h-3.5 w-3.5" />}
                label="Parent block digest"
                hash={event.prevHash}
                fallback="GENESIS_ROOT"
                onCopy={event.prevHash ? () => copy('prev', event.prevHash || '') : undefined}
                copied={copied === 'prev'}
              />

              {/* Sleek vertical chain link connector */}
              <div className="flex items-center gap-2.5 pl-3.5 py-2.5">
                <div className="flex flex-col items-center">
                  <span className="h-2.5 w-px bg-gray-200" />
                  <span
                    className={cn(
                      'flex h-5 w-5 items-center justify-center rounded-full border',
                      integrity.chainLinkIntact
                        ? 'border-[#7B2D8E] bg-[#7B2D8E] text-white'
                        : 'border-[#5A1D6A] bg-white text-[#5A1D6A]',
                    )}
                  >
                    {integrity.chainLinkIntact ? (
                      <Check className="h-2.5 w-2.5" />
                    ) : (
                      <AlertCircle className="h-2.5 w-2.5" />
                    )}
                  </span>
                  <span className="h-2.5 w-px bg-gray-200" />
                </div>
                <span className="text-[11px] font-medium text-gray-500">
                  {integrity.isGenesis
                    ? 'Genesis anchor verified'
                    : integrity.chainLinkIntact
                      ? 'Parent digest link verified'
                      : 'Digest link broken'}
                </span>
              </div>

              <DigestNode
                icon={<Fingerprint className="h-3.5 w-3.5" />}
                label={`Block #${event.id} digest`}
                hash={event.thisHash}
                fallback="Uncomputed"
                active
                onCopy={event.thisHash ? () => copy('this', event.thisHash || '') : undefined}
                copied={copied === 'this'}
              />
            </div>
          </section>
        </aside>
      </div>
    </div>
  )
}

function TelemetryCell({
  icon,
  label,
  value,
  sub,
  mono,
  dotTone,
  onCopy,
  copied,
  className,
}: {
  icon: React.ReactNode
  label: string
  value: string
  sub: string
  mono?: boolean
  dotTone?: 'purple' | 'plum'
  onCopy?: () => void
  copied?: boolean
  className?: string
}) {
  return (
    <div className={cn('min-w-0 px-4 py-3.5 sm:px-6 sm:py-4', className)}>
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
          <span className="text-[#7B2D8E] shrink-0">{icon}</span>
          <span className="truncate">{label}</span>
        </span>
        {onCopy && (
          <button
            type="button"
            onClick={onCopy}
            className="text-gray-400 hover:text-[#7B2D8E] transition-colors cursor-pointer"
            aria-label={`Copy ${label}`}
            title={`Copy ${value}`}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#7B2D8E]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </div>

      <div className="mt-1 flex items-center gap-1.5 min-w-0">
        {dotTone && (
          <span
            className={cn(
              'h-2 w-2 rounded-full shrink-0',
              dotTone === 'purple' ? 'bg-[#7B2D8E]' : 'bg-[#5A1D6A]',
            )}
          />
        )}
        <p
          className={cn(
            'truncate text-sm font-semibold text-gray-950',
            mono && 'font-mono text-[13px]',
          )}
        >
          {value}
        </p>
      </div>

      <p className="mt-0.5 truncate text-[11.5px] text-gray-500">{sub}</p>
    </div>
  )
}

function SpecField({
  label,
  value,
  mono,
  onCopy,
  copied,
}: {
  label: string
  value: string
  mono?: boolean
  onCopy?: () => void
  copied?: boolean
}) {
  return (
    <div className="px-5 py-3.5 sm:px-6 flex items-center justify-between gap-4 min-w-0">
      <span className="text-xs text-gray-500 shrink-0">{label}</span>
      <span className="inline-flex items-center gap-1.5 min-w-0">
        <span
          className={cn(
            'truncate text-xs sm:text-[13px] font-medium text-gray-900',
            mono && 'font-mono text-[12px] text-gray-800',
          )}
          title={value}
        >
          {value}
        </span>
        {onCopy && (
          <button
            type="button"
            onClick={onCopy}
            className="text-gray-400 hover:text-[#7B2D8E] transition-colors cursor-pointer shrink-0"
            aria-label={`Copy ${label}`}
          >
            {copied ? (
              <Check className="h-3.5 w-3.5 text-[#7B2D8E]" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        )}
      </span>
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
    <div className="flex items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0">
      <span className="text-gray-500">{label}</span>
      <span
        className={cn(
          'inline-flex items-center gap-1.5 font-semibold',
          ok ? 'text-gray-900' : 'text-[#5A1D6A]',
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

function DigestNode({
  icon,
  label,
  hash,
  fallback,
  active,
  onCopy,
  copied,
}: {
  icon: React.ReactNode
  label: string
  hash: string | null
  fallback: string
  active?: boolean
  onCopy?: () => void
  copied?: boolean
}) {
  return (
    <div
      className={cn(
        'rounded-xl border px-3.5 py-3',
        active
          ? 'border-[#7B2D8E]/25 bg-[#FAF6FB]/75'
          : 'border-gray-200/80 bg-white',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
          <span className="text-[#7B2D8E]">{icon}</span>
          <span>{label}</span>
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
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy</span>
              </>
            )}
          </button>
        )}
      </div>
      <p
        className="mt-1 font-mono text-xs font-medium text-gray-800 truncate"
        title={hash || fallback}
      >
        {hash ? shortenHash(hash) : fallback}
      </p>
    </div>
  )
}

function LoginDetailSkeleton() {
  return (
    <div className="max-w-6xl mx-auto space-y-5 pb-12 animate-pulse">
      <div className="flex items-center justify-between gap-3">
        <div className="h-7 w-40 rounded-lg bg-gray-200/70" />
        <div className="flex items-center gap-2">
          <div className="h-8 w-28 rounded-xl bg-gray-200/70" />
          <div className="h-8 w-28 rounded-xl bg-[#7B2D8E]/15" />
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200/80 bg-white overflow-hidden">
        <div className="h-0.5 w-full bg-[#7B2D8E]/30" />
        <div className="p-6 flex items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="h-14 w-14 rounded-2xl bg-[#FAF6FB]" />
            <div className="space-y-2 pt-0.5">
              <div className="h-3 w-32 rounded bg-[#7B2D8E]/15" />
              <div className="h-6 w-48 rounded bg-gray-200/80" />
              <div className="h-3.5 w-64 rounded bg-gray-100" />
            </div>
          </div>
          <div className="hidden sm:block space-y-1.5 text-right">
            <div className="h-4 w-20 rounded bg-gray-200/80 ml-auto" />
            <div className="h-3 w-36 rounded bg-gray-100" />
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 border-t border-gray-100 bg-[#FAF6FB]/50 divide-x divide-gray-100">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="px-6 py-4 space-y-2">
              <div className="h-3 w-24 rounded bg-gray-200/60" />
              <div className="h-4 w-28 rounded bg-gray-200/90" />
              <div className="h-3 w-20 rounded bg-gray-100" />
            </div>
          ))}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="space-y-5">
          <div className="h-72 rounded-2xl border border-gray-200/80 bg-white" />
          <div className="h-56 rounded-2xl border border-gray-200/80 bg-white" />
        </div>
        <div className="space-y-5">
          <div className="h-52 rounded-2xl border border-gray-200/80 bg-white" />
          <div className="h-56 rounded-2xl border border-gray-200/80 bg-white" />
        </div>
      </div>
    </div>
  )
}
