'use client'

import { useEffect, useState, useCallback } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowLeft, Mail, Phone, Shield, ShieldOff,
  Calendar, UserCheck, UserX, MailCheck, MailWarning,
  MessageSquare, Ticket, BellRing, Monitor,
  ChevronRight, Loader2, AlertCircle,
  Bot, Activity, KeyRound, Smartphone,
  LogIn, Eye, RotateCcw, Copy, Check, Pencil,
  Wallet as WalletIcon, Cake, CalendarCheck, Gift, Heart,
  BadgeCheck, BarChart3, Send, Archive, ArchiveRestore,
} from 'lucide-react'
import { UserAnalyticsCharts } from '@/components/shared/user-analytics-charts'
import { IdentityAuditPanel } from '@/components/admin/identity-audit-panel'
import { AiTextToolbar } from '@/components/admin/ai-text-toolbar'
import { useNotify } from '@/components/shared/notify'
import { isPlaceholderEmail } from '@/lib/auth-onboarding'
import { clearCachedUser, commitAuthenticatedUser } from '@/lib/auth-cache'
import { UserAvatar } from '@/components/shared/user-avatar'
import { paymentStatusTone } from '@/lib/payment-status-tone'
import { describeBirthdayWish, getLagosDateParts } from '@/lib/birthday-cron'

interface UserDetail {
  id: string
  email: string
  username: string | null
  first_name: string
  last_name: string
  phone: string | null
  email_verified: boolean
  role: string
  is_active: boolean
  created_at: string
  // Soft-delete (archive) state — script 650. `deleted_at` is non-null
  // when the client has been archived; `deletion_reason` is the optional
  // note the admin left. Both drive the archived banner + Restore action.
  deleted_at?: string | null
  deletion_reason?: string | null
  // `last_login_at` and `bio` are not on the real users table in any
  // migration, so we don't fetch or render them anymore.
  avatar_url: string | null
  date_of_birth?: string | null
  last_birthday_email_sent_at?: string | null
  // Onboarding progress — populated by the admin user-detail API. The
  // wizard records 0..4 (see /api/auth/signup-progress) and we mirror
  // those values 1:1 here so the detail page can render an "Onboarding"
  // card without needing a second derived state.
  profile_complete?: boolean
  signup_step?: number
  // Signup method — derived server-side from password_hash + OAuth ids.
  // `signup_method` is the *primary* method shown on the account chip;
  // `signup_methods` lists every linked credential the user has so the
  // admin can see a Google account that later set a password as
  // ["google", "email"].
  signup_method?: 'email' | 'google' | 'x' | string
  signup_methods?: string[]
  // Membership snapshot — every column is nullable so legacy
  // customer rows that never subscribed still load cleanly. The
  // detail page renders a "Membership" card only when
  // `membership_tier` is non-null.
  membership_tier?: 'silver' | 'gold' | 'platinum' | null
  membership_status?: 'active' | 'expired' | 'cancelled' | null
  membership_started_at?: string | null
  membership_expires_at?: string | null
  membership_funded_amount?: string | number | null
  membership_balance?: string | number | null
  is_member_active?: boolean
}

interface TicketRow { id: number; ticket_id: string; subject: string; status: string; priority: string; category: string; created_at: string }
interface ConsultationRow { id: number; location: string; status: string; created_at: string }
// Membership tier → label + chip color tokens. Kept at module
// scope (it's a constant) and intentionally matches the same map
// used in the admin clients list so a user's tier always looks
// identical between the list view and the detail view: Silver =
// neutral gray, Gold = brand-purple tint, Platinum = solid brand.
const TIER_META: Record<
  'silver' | 'gold' | 'platinum',
  { label: string; chip: string }
> = {
  silver: {
    label: 'Silver',
    chip: 'bg-gray-100 text-gray-700 ring-1 ring-gray-200',
  },
  gold: {
    label: 'Gold',
    chip: 'bg-[#7B2D8E]/10 text-[#7B2D8E] ring-1 ring-[#7B2D8E]/20',
  },
  platinum: {
    label: 'Platinum',
    chip: 'bg-[#7B2D8E] text-white ring-1 ring-[#7B2D8E]',
  },
}

interface ComplaintRow { id: number; subject: string | null; status: string; priority: string; created_at: string }
interface NotificationRow { id: number; title: string; type: string; is_read: boolean; created_at: string }
interface SessionRow { id: string; device_info: string; ip_address: string; created_at: string; expires_at: string }
interface PageViewRow { id: number; path: string; title: string | null; referrer: string | null; created_at: string }
interface AiChatRow { id: string; prompt_preview: string | null; message_count: number; created_at: string }

interface SecurityInfo {
  totpEnabled: boolean
  passkeyEnabled: boolean
  passkeyCount: number
  backupCodesGeneratedAt: string | null
  twoFactorEnabled: boolean
}

interface BookingRow {
  id: string
  booking_reference: string
  location_name: string | null
  appointment_date: string | null
  appointment_time: string | null
  total_price_kobo: number | null
  status: string
  payment_status: string
  created_at: string
}

interface WalletInfo {
  balance: number
  currency: string
  monthlyBudget: number | null
  alertThreshold: number
  isActive: boolean
  updatedAt: string | null
}

interface PreferencesInfo {
  skinType: string | null
  concerns: string[]
  allergies: string[]
}

interface ClientErrorRow {
  id: number
  source: string | null
  message: string
  url: string | null
  user_agent: string | null
  created_at: string
}

interface ApiResponse {
  user: UserDetail
  stats: { tickets: number; consultations: number; complaints: number }
  tickets: TicketRow[]
  consultations: ConsultationRow[]
  complaints: ComplaintRow[]
  notifications: NotificationRow[]
  sessions: SessionRow[]
  pageViews: PageViewRow[]
  aiChats: AiChatRow[]
  security: SecurityInfo
  activity: {
    aiChats: { total: number; this_week: number }
    pageViews: { total: number; unique_paths: number; last_visit: string | null }
  }
  wallet: WalletInfo | null
  bookings: BookingRow[]
  bookingTotals: {
    total: number
    completed: number
    cancelled: number
    spentKobo: number
  }
  transactionTotals: {
    successful: number
    toppedUp: number
    spent: number
  }
  counts: {
    vouchersUsed: number
    giftCardsSent: number
    favorites: number
  }
  preferences: PreferencesInfo | null
  clientErrors: ClientErrorRow[]
  // Identity & lifecycle surfaces — populated by script 221 (legal
  // acceptance) + script 650 (profile change log + soft-delete +
  // data-export workflows). These power the new
  // <IdentityAuditPanel /> at the bottom of the detail page so the
  // admin can audit every consent / rename / deletion decision in
  // one place. All four are optional so older API responses still
  // render the page.
  profileChanges?: Array<{
    id: number
    field: string
    old_value: string | null
    new_value: string | null
    surface: string
    changed_by: string | null
    ip_address: string | null
    created_at: string
  }>
  legal?: {
    acceptedVersion: string | null
    acceptedAt: string | null
    history: Array<{
      version: string
      surface: string
      accepted_at: string
      ip_address: string | null
    }>
  }
  accountDeletion?: {
    pending: {
      id: number
      status: string
      reason: string | null
      requested_at: string
      deletion_scheduled_for: string | null
      cancelled_at: string | null
      completed_at: string | null
    } | null
    history: Array<{
      id: number
      status: string
      reason: string | null
      requested_at: string
      deletion_scheduled_for: string | null
      cancelled_at: string | null
      completed_at: string | null
    }>
  }
  dataExport?: {
    pending: {
      id: number
      status: string
      requested_at: string
      ready_at: string | null
      expires_at: string | null
      download_url: string | null
    } | null
    history: Array<{
      id: number
      status: string
      requested_at: string
      ready_at: string | null
      expires_at: string | null
      download_url: string | null
    }>
  }
}

const statusTone: Record<string, string> = {
  open: 'bg-derma-100 text-derma-900 border-derma-400 font-semibold',
  in_progress: 'bg-[#7B2D8E]/10 text-[#7B2D8E] border-[#7B2D8E]/20',
  resolved: 'bg-[#7B2D8E] text-white border-[#7B2D8E]',
  closed: 'bg-gray-100 text-gray-600 border-gray-200',
  pending: 'bg-derma-100 text-derma-900 border-derma-400 font-semibold',
  confirmed: 'bg-[#7B2D8E]/10 text-[#7B2D8E] border-[#7B2D8E]/20',
  completed: 'bg-[#7B2D8E] text-white border-[#7B2D8E]',
  cancelled: 'bg-gray-100 text-gray-600 border-gray-200',
}

function StatusPill({ status }: { status: string }) {
  const tone = statusTone[status] || 'bg-gray-100 text-gray-600 border-gray-200'
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${tone}`}>
      {status.replace(/_/g, ' ')}
    </span>
  )
}

export default function AdminUserDetailPage() {
  const params = useParams()
  const router = useRouter()
  const userId = params.userId as string
  const notify = useNotify()
  const [data, setData] = useState<ApiResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [acting, setActing] = useState(false)

  // Edit-profile modal. `editForm` holds the in-flight values; it's
  // seeded from the loaded user each time the modal opens so cancelling
  // discards changes cleanly. `editError` surfaces server-side validation
  // (bad email, duplicate email/username) inline in the dialog.
  const [editOpen, setEditOpen] = useState(false)
  const [editForm, setEditForm] = useState({
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    username: '',
    email_verified: false,
  })
  const [editError, setEditError] = useState('')

  const fetchUser = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch(`/api/admin/users/${userId}`)
      if (!res.ok) {
        const body = await res.json().catch(() => ({}))
        throw new Error(body?.error || 'Failed to load user')
      }
      const body = (await res.json()) as ApiResponse
      setData(body)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load user')
    } finally {
      setLoading(false)
    }
  }, [userId])

  useEffect(() => {
    fetchUser()
  }, [fetchUser])

  const [suspendPrompt, setSuspendPrompt] = useState(false)
  const [suspendReason, setSuspendReason] = useState('')
  const [suspendError, setSuspendError] = useState('')
  const [reactivatePrompt, setReactivatePrompt] = useState(false)
  const [reactivateReason, setReactivateReason] = useState('')
  const [reactivateError, setReactivateError] = useState('')

  const handleAction = async (action: string, value: unknown, reason?: string) => {
    setActing(true)
    const targetName = data?.user
      ? `${data.user.first_name} ${data.user.last_name}`.trim() || data.user.email || 'Account'
      : 'Account'
    const isTeamAccount = data?.user?.role === 'staff' || data?.user?.role === 'admin'
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId,
          action,
          value,
          ...(action === 'toggle_active' && reason?.trim()
            ? { reason: reason.trim() }
            : {}),
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (res.ok) {
        if (action === 'toggle_active' && value === false) {
          setSuspendPrompt(false)
          setSuspendReason('')
          setSuspendError('')
        } else if (action === 'toggle_active' && value === true) {
          setReactivatePrompt(false)
          setReactivateReason('')
          setReactivateError('')
        }
        await fetchUser()
        if (action === 'restore_user') {
          notify.success('Client restored', 'They can sign in again and are back in the clients list.')
        } else if (action === 'change_role' && value === 'staff') {
          notify.success(
            'Promoted to Staff',
            `${targetName} now has Staff workspace access and was notified by email.`,
          )
        } else if (action === 'change_role' && value === 'admin') {
          notify.success(
            'Promoted to Admin',
            `${targetName} now has full Admin access and was notified by email.`,
          )
        } else if (action === 'change_role' && value === 'user') {
          notify.info(
            'Staff access revoked',
            `${targetName} has been returned to a regular client account.`,
          )
        } else if (action === 'toggle_active' && value === false) {
          notify.success(
            isTeamAccount ? 'Staff account suspended' : 'Account suspended',
            isTeamAccount
              ? `${targetName} was signed out and emailed a dedicated staff appeal link.`
              : `${targetName} was signed out and emailed an account appeal link.`,
          )
        } else if (action === 'toggle_active' && value === true) {
          notify.success(
            'Account reactivated',
            `${targetName} can sign back in and was notified by email.`,
          )
        }
      } else {
        const errMsg = body?.error || 'Please try again.'
        if (action === 'toggle_active' && value === false) {
          setSuspendError(errMsg)
        } else if (action === 'toggle_active' && value === true) {
          setReactivateError(errMsg)
        }
        notify.error('Action failed', errMsg)
      }
    } catch {
      if (action === 'toggle_active' && value === false) {
        setSuspendError('Network error. Please try again.')
      } else if (action === 'toggle_active' && value === true) {
        setReactivateError('Network error. Please try again.')
      }
      notify.error('Network error', 'Could not reach the server. Please try again.')
    } finally {
      setActing(false)
    }
  }

  // ── Resend email verification ─────────────────────────────────
  // Re-issues a fresh OTP and emails it (with the "Enter my code"
  // button → /verify-email). Fires a branded success/error toast via
  // useNotify() so the result matches the rest of the admin area.
  const [resending, setResending] = useState(false)

  const handleResendVerification = async () => {
    setResending(true)
    try {
      const res = await fetch(`/api/admin/users/${userId}/resend-verification`, {
        method: 'POST',
      })
      const body = await res.json().catch(() => ({}))
      if (res.ok) {
        notify.success(
          'Verification email sent',
          body.message || `A verification link was emailed to ${data?.user?.email ?? 'the client'}.`,
        )
      } else {
        notify.error('Could not send email', body.error || 'Please try again.')
      }
    } catch {
      notify.error('Could not send email', 'Please try again.')
    } finally {
      setResending(false)
    }
  }

  // ── Birthday email ────────────────────────────────────────────
  // Goes out by itself on the day. This is for the ones it missed, such
  // as someone who joined that afternoon, so we ask first and say where
  // things stand.
  const [birthdayPrompt, setBirthdayPrompt] = useState(false)
  const [sendingBirthday, setSendingBirthday] = useState(false)

  const handleSendBirthdayEmail = async (resend: boolean) => {
    setSendingBirthday(true)
    try {
      const res = await fetch(`/api/admin/users/${encodeURIComponent(userId)}/send-birthday`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ resend }),
      })
      const body = await res.json().catch(() => ({}))
      if (res.ok) {
        notify.success(
          'Birthday email sent',
          body.message || `A birthday wish was emailed to ${data?.user?.email ?? 'the client'}.`,
        )
        setBirthdayPrompt(false)
        await fetchUser()
      } else {
        notify.error('Could not send birthday email', body.error || 'Please try again.')
      }
    } catch {
      notify.error('Could not send birthday email', 'Please try again.')
    } finally {
      setSendingBirthday(false)
    }
  }

  // ── Archive / restore (recoverable soft-delete) ───────────────
  // `archivePrompt` opens an in-page confirmation that collects an
  // optional reason. Restore is a one-tap reverse with no prompt.
  const [archivePrompt, setArchivePrompt] = useState(false)
  const [archiveReason, setArchiveReason] = useState('')
  const [archiveError, setArchiveError] = useState('')

  const handleArchive = async () => {
    setActing(true)
    setArchiveError('')
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, action: 'archive_user', value: archiveReason || null }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setArchiveError(body?.error || 'Could not archive this client.')
        return
      }
      setArchivePrompt(false)
      setArchiveReason('')
      await fetchUser()
      notify.success('Client archived', 'They are hidden from the clients list and can\u2019t sign in until restored.')
    } catch (err) {
      setArchiveError(err instanceof Error ? err.message : 'Could not archive this client.')
    } finally {
      setActing(false)
    }
  }

  // Open the edit modal, seeding the form from the currently-loaded user.
  const openEdit = (u: UserDetail) => {
    setEditForm({
      first_name: u.first_name ?? '',
      last_name: u.last_name ?? '',
      email: u.email ?? '',
      phone: u.phone ?? '',
      username: u.username ?? '',
      email_verified: Boolean(u.email_verified),
    })
    setEditError('')
    setEditOpen(true)
  }

  // Persist profile edits. Reads the error body so duplicate-email /
  // invalid-email failures show inline instead of silently no-op'ing.
  const handleSaveProfile = async () => {
    setActing(true)
    setEditError('')
    try {
      const res = await fetch('/api/admin/users', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, action: 'update_profile', value: editForm }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setEditError(body?.error || 'Could not save changes.')
        return
      }
      setEditOpen(false)
      await fetchUser()
      notify.success(
        'Profile updated',
        `Saved account details for ${editForm.first_name} ${editForm.last_name}.`,
      )
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Could not save changes.')
    } finally {
      setActing(false)
    }
  }

  // Admin-side 2FA reset. We confirm in-page (not via window.confirm)
  // so the destructive prompt feels native to the dashboard. The
  // confirmation text changes per action so admins know exactly what
  // they're about to do.
  const [resetPrompt, setResetPrompt] = useState<null | 'remove_totp' | 'remove_passkeys' | 'remove_all'>(null)

  // Impersonation prompt — same in-page confirmation pattern as the
  // 2FA reset above. We collect an optional "reason" so the audit log
  // captures *why* a staffer signed in as a customer (e.g. "Cannot
  // see booking they paid for"). The prompt also doubles as a
  // friction step so the admin can't impersonate by accident.
  const [impersonatePrompt, setImpersonatePrompt] = useState(false)
  const [impersonateReason, setImpersonateReason] = useState('')
  const [impersonateError, setImpersonateError] = useState('')

  // Password reset prompt + result. Two paths:
  //   • send_link  → emails the user a /reset-password link (default,
  //                  recommended).
  //   • set_temp   → mints a one-shot temp password we surface to the
  //                  admin so they can read it to the customer over
  //                  the phone.
  // After a successful call we keep the result around (resetResult)
  // so the cleartext temp password can be displayed exactly once.
  const [resetPwdPrompt, setResetPwdPrompt] = useState(false)
  const [resetPwdMode, setResetPwdMode] = useState<'send_link' | 'set_temp'>('send_link')
  const [resetPwdError, setResetPwdError] = useState('')
  const [resetResult, setResetResult] = useState<
    | { mode: 'send_link'; resetUrl: string }
    | { mode: 'set_temp'; tempPassword: string }
    | null
  >(null)
  const [resetCopied, setResetCopied] = useState(false)

  const handleResetPassword = async () => {
    setActing(true)
    setResetPwdError('')
    setResetResult(null)
    try {
      const res = await fetch(`/api/admin/users/${userId}/reset-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ mode: resetPwdMode }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setResetPwdError(body?.error || 'Could not reset password.')
        return
      }
      if (body.mode === 'set_temp' && body.tempPassword) {
        setResetResult({ mode: 'set_temp', tempPassword: body.tempPassword })
        notify.success('Temporary password ready', 'Share it with the client so they can sign in.')
      } else if (body.resetUrl) {
        setResetResult({ mode: 'send_link', resetUrl: body.resetUrl })
        notify.success('Password reset link sent', 'A fresh reset link was generated and emailed.')
      }
    } catch (err) {
      setResetPwdError(
        err instanceof Error ? err.message : 'Could not reset password.',
      )
    } finally {
      setActing(false)
    }
  }

  const copyResetSecret = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value)
      setResetCopied(true)
      setTimeout(() => setResetCopied(false), 1800)
    } catch {
      // Best effort — older browsers without clipboard API will just
      // not flash the "Copied" state. The cleartext is still visible
      // so the admin can copy by hand.
    }
  }

  const handleImpersonate = async () => {
    setActing(true)
    setImpersonateError('')
    let navigating = false
    try {
      const res = await fetch(`/api/admin/users/${userId}/impersonate`, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: impersonateReason || undefined }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        setImpersonateError(body?.error || 'Could not start impersonation.')
        return
      }
      if (body?.target) {
        commitAuthenticatedUser(body.target)
      }
      navigating = true
      // Hard navigation so every cookie/auth read picks up the new
      // session — including the global ImpersonationBanner which
      // mounts via ClientShell.
      window.location.href = body?.target?.role === 'staff' ? '/staff' : '/dashboard'
    } catch (err) {
      setImpersonateError(
        err instanceof Error ? err.message : 'Could not start impersonation.',
      )
    } finally {
      if (!navigating) {
        setActing(false)
      }
    }
  }

  const handleSecurityAction = async (
    action: 'remove_totp' | 'remove_passkeys' | 'remove_all',
  ) => {
    setActing(true)
    try {
      const res = await fetch(`/api/admin/users/${userId}/security`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      if (res.ok) {
        await fetchUser()
        const labels: Record<'remove_totp' | 'remove_passkeys' | 'remove_all', string> = {
          remove_totp: 'Authenticator 2FA removed',
          remove_passkeys: 'Passkeys removed',
          remove_all: 'All 2FA methods reset',
        }
        notify.success(labels[action], 'The user can now sign in and reconfigure security.')
      } else {
        const body = await res.json().catch(() => ({}))
        notify.error('Security reset failed', body?.error || 'Could not update security settings.')
      }
    } finally {
      setActing(false)
      setResetPrompt(null)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[50vh]">
        <Loader2 className="w-6 h-6 text-[#7B2D8E] animate-spin" />
      </div>
    )
  }

  if (error || !data) {
    return (
      <div className="max-w-md mx-auto mt-16 rounded-2xl border border-gray-200 bg-white p-8 text-center">
        <div className="w-12 h-12 rounded-full bg-[#7B2D8E]/10 flex items-center justify-center mx-auto mb-3">
          <AlertCircle className="w-5 h-5 text-[#7B2D8E]" />
        </div>
          <h2 className="text-base font-semibold text-gray-900 mb-1">Unable to load client</h2>
        <p className="text-sm text-gray-500 mb-4">{error || 'Unknown error'}</p>
        <button
          onClick={() => router.push('/admin/users')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7B2D8E] text-white text-sm font-medium hover:bg-[#5A1D6A]"
        >
          <ArrowLeft className="w-4 h-4" />
            Back to clients
        </button>
      </div>
    )
  }

  const {
    user, stats, tickets, consultations, complaints, notifications,
    sessions, pageViews, aiChats, security, activity,
    wallet, bookings, bookingTotals, transactionTotals, counts, preferences,
    clientErrors,
    profileChanges, legal, accountDeletion, dataExport,
  } = data
  const birthdayWish = describeBirthdayWish({
    dobIso: user.date_of_birth,
    lastSentIso: user.last_birthday_email_sent_at,
    today: getLagosDateParts(),
  })
  const initials = `${user.first_name?.[0] || ''}${user.last_name?.[0] || ''}`.toUpperCase()

  // Lifetime spend in kobo across paid bookings — formatted as
  // ₦x,xxx for the hero stat tiles. Falls back to "—" if zero.
  const totalSpendKobo = bookingTotals.spentKobo || 0
  const formatNgn = (kobo: number) =>
    `₦${Math.round(kobo / 100).toLocaleString()}`
  const formatNaira = (naira: number) =>
    `₦${Math.round(naira).toLocaleString()}`

  return (
    <div className="space-y-6">
      {/* Top breadcrumb */}
      <div className="flex items-center gap-2 text-sm">
        <Link
          href="/admin/users"
          className="inline-flex items-center gap-1 text-gray-500 hover:text-[#7B2D8E] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
            All clients
        </Link>
        <span className="text-gray-300">/</span>
        <span className="text-gray-900 font-medium truncate">
          {user.first_name} {user.last_name}
        </span>
      </div>

      {/* Archived banner — shown when the client has been soft-deleted.
          Makes the archive state impossible to miss and offers a one-tap
          Restore right where the admin is looking. */}
      {user.deleted_at && (
        <div className="rounded-xl border border-[#7B2D8E]/20 bg-[#7B2D8E]/5 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <Archive className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#7B2D8E]" />
            <p className="text-sm text-[#5A1D6A] leading-snug">
              <span className="font-semibold">This client is archived.</span>{' '}
              Archived {new Date(user.deleted_at).toLocaleDateString()} — hidden from the clients list and can&apos;t sign in until restored.
              {user.deletion_reason ? ` Reason: ${user.deletion_reason}` : ''}
            </p>
          </div>
          <button
            disabled={acting}
            onClick={() => handleAction('restore_user', null)}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7B2D8E] text-white text-sm font-medium hover:bg-[#5A1D6A] disabled:opacity-50 flex-shrink-0"
          >
            <ArchiveRestore className="w-4 h-4" />
            Restore client
          </button>
        </div>
      )}

      {/* Hero / profile card — premium redesign.
          The card now opens with a 4px brand-purple gradient strip
          that visually anchors it as the "primary" surface of the
          page, then a subtle radial wash of brand purple behind the
          avatar so the human anchors the eye. The avatar grows from
          64px to 72px and gets a brand-shadowed gradient fill so
          the initials pop. Email + phone become tap-targets
          (mailto/tel + WhatsApp deep link) so the admin can reach
          out without leaving the page. */}
      <section className="relative rounded-2xl border border-gray-200 bg-white overflow-hidden">
        <div className="h-1 bg-[#7B2D8E]" aria-hidden="true" />
        <div className="relative p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-5">
          <div className="flex items-start gap-4">
            <div className="relative flex-shrink-0">
              <div className="w-16 h-16 sm:w-[72px] sm:h-[72px] rounded-2xl bg-[#7B2D8E] flex items-center justify-center overflow-hidden ring-1 ring-[#7B2D8E]/15 text-xl sm:text-[22px] font-semibold text-white">
                <UserAvatar
                  avatarUrl={user.avatar_url}
                  firstName={user.first_name}
                  lastName={user.last_name}
                  role={user.role}
                  sizePx={144}
                  alt={`${user.first_name} ${user.last_name}`}
                  fallback={initials || 'U'}
                />
              </div>
              {user.is_active !== false ? (
                <span
                  className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-[#7B2D8E] ring-2 ring-white"
                  title="Active"
                  aria-label="Active"
                >
                  <UserCheck className="h-3 w-3 text-white" />
                </span>
              ) : (
                <span
                  className="absolute -bottom-1 -right-1 grid h-5 w-5 place-items-center rounded-full bg-gray-400 ring-2 ring-white"
                  title="Suspended"
                  aria-label="Suspended"
                >
                  <UserX className="h-3 w-3 text-white" />
                </span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                {/* 22px/semibold for hero title — same scale as the
                    booking detail hero. */}
                <h1 className="text-[22px] font-semibold text-gray-900 tracking-tight leading-tight">
                  {user.first_name} {user.last_name}
                </h1>
                {user.username && (
                  <span
                    className="inline-flex items-center rounded-full bg-gray-100 text-gray-700 px-2 py-0.5 text-[11px] font-medium font-mono ring-1 ring-gray-200"
                    title="Username chosen by the user"
                  >
                    @{user.username}
                  </span>
                )}
                <span className="inline-flex items-center rounded-full bg-[#7B2D8E] text-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em]">
                  {user.role}
                </span>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${
                    user.is_active !== false
                      ? 'bg-[#7B2D8E]/10 text-[#7B2D8E] ring-1 ring-[#7B2D8E]/20'
                      : 'bg-gray-100 text-gray-600 ring-1 ring-gray-200'
                  }`}
                >
                  {user.is_active !== false ? 'Active' : 'Suspended'}
                </span>
                {/* Email-verification badge — a SEPARATE truth from the
                    account status above. "Active" means the account is
                    enabled; this tells you whether they've confirmed their
                    email. Distinct mail icons keep it from being confused
                    with the Active/Suspended (User) icons. */}
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.1em] ${
                    user.email_verified
                      ? 'bg-[#7B2D8E]/10 text-[#7B2D8E] ring-1 ring-[#7B2D8E]/20'
                      : 'bg-derma-100 text-derma-900 ring-1 ring-derma-400 font-semibold'
                  }`}
                  title={
                    user.email_verified
                      ? 'This user has confirmed their email address'
                      : 'This user has not confirmed their email address yet'
                  }
                >
                  {user.email_verified ? (
                    <MailCheck className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <MailWarning className="h-3 w-3" aria-hidden="true" />
                  )}
                  {user.email_verified ? 'Email verified' : 'Email unverified'}
                </span>
              </div>
              <div className="mt-2.5 flex flex-wrap gap-1.5">
                <a
                  href={`mailto:${user.email}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11.5px] text-gray-700 hover:border-[#7B2D8E]/40 hover:bg-[#7B2D8E]/5 hover:text-[#7B2D8E] transition-colors max-w-[260px]"
                >
                  <Mail className="w-3 h-3 flex-shrink-0" />
                  <span className="truncate">{user.email}</span>
                </a>
                {user.phone && (
                  <>
                    <a
                      href={`tel:${user.phone}`}
                      className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-white px-2.5 py-1 text-[11.5px] text-gray-700 hover:border-[#7B2D8E]/40 hover:bg-[#7B2D8E]/5 hover:text-[#7B2D8E] transition-colors"
                    >
                      <Phone className="w-3 h-3 flex-shrink-0" />
                      {user.phone}
                    </a>
                    {/* WhatsApp deep-link.
                        Uses the official WhatsApp glyph (a phone
                        receiver tucked into a chat bubble) rendered
                        as inline SVG so we don't add an icon
                        dependency. The chip is themed in brand
                        purple — the previous emerald palette read as
                        a generic "success" state and clashed with
                        the rest of the admin's purple chip set. */}
                    <a
                      href={`https://wa.me/${user.phone.replace(/[^\d]/g, '')}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#7B2D8E]/20 bg-[#7B2D8E]/10 px-2.5 py-1 text-[11.5px] font-medium text-[#7B2D8E] hover:bg-[#7B2D8E]/15 transition-colors"
                    >
                      <svg
                        viewBox="0 0 24 24"
                        className="w-3 h-3 flex-shrink-0"
                        fill="currentColor"
                        aria-hidden="true"
                      >
                        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.149-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.077 4.487.71.306 1.262.489 1.694.626.712.226 1.36.194 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347zM12.057 21.785h-.005a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.889-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884zm8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.82 11.82 0 0 0-3.473-8.413z"/>
                      </svg>
                      WhatsApp
                    </a>
                  </>
                )}
                <span className="inline-flex items-center gap-1.5 rounded-full border border-gray-200 bg-gray-50 px-2.5 py-1 text-[11.5px] text-gray-600">
                  <Calendar className="w-3 h-3 flex-shrink-0" />
                  Joined {new Date(user.created_at).toLocaleDateString()}
                </span>
              </div>
              {/* Sign-in methods.
                  Promoted from a row of muted grey chips into a
                  small "Login methods" card with one tile per linked
                  credential. Each tile is a hairline-bordered pill
                  with the provider's true brand mark, the provider
                  name, and a one-word badge ("Active") so the admin
                  can see at a glance how this person actually gets
                  in. The previous chips were pill-shaped grey blobs
                  that didn't honour the colour rules of the design
                  brief and didn't communicate hierarchy. */}
              {(user.signup_methods?.length ?? 0) > 0 && (
                <div className="mt-3">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-gray-500 mb-1.5">
                    Sign-in methods
                  </p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {user.signup_methods!.map((method) => {
                      const meta =
                        method === 'google'
                          ? { name: 'Google', sub: 'OAuth' }
                          : method === 'x'
                          ? { name: 'X', sub: 'OAuth' }
                          : { name: 'Email', sub: 'Password' }
                      return (
                        <span
                          key={method}
                          className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-[11.5px] font-medium text-gray-800 hover:border-[#7B2D8E]/40 transition-colors"
                          title={`Linked ${meta.name} login`}
                        >
                          <span className="grid h-6 w-6 place-items-center rounded-lg bg-gray-50 ring-1 ring-gray-200">
                            {method === 'google' && (
                              <svg viewBox="0 0 24 24" className="h-3.5 w-3.5" aria-hidden="true">
                                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"/>
                                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84A10.99 10.99 0 0 0 12 23z"/>
                                <path fill="#FBBC05" d="M5.84 14.1A6.6 6.6 0 0 1 5.5 12c0-.73.13-1.43.34-2.1V7.07H2.18A10.99 10.99 0 0 0 1 12c0 1.77.43 3.45 1.18 4.93l3.66-2.83z"/>
                                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.83C6.71 7.31 9.14 5.38 12 5.38z"/>
                              </svg>
                            )}
                            {method === 'x' && (
                              <svg viewBox="0 0 24 24" className="h-3 w-3 text-gray-900" fill="currentColor" aria-hidden="true">
                                <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z"/>
                              </svg>
                            )}
                            {method === 'email' && (
                              <KeyRound className="h-3 w-3 text-[#7B2D8E]" />
                            )}
                          </span>
                          <span className="flex flex-col leading-tight">
                            <span className="text-gray-900">{meta.name}</span>
                            <span className="text-[10px] uppercase tracking-[0.1em] text-gray-500">
                              {meta.sub}
                            </span>
                          </span>
                          <span className="ml-1 inline-flex items-center gap-1 rounded-full bg-[#7B2D8E]/10 px-1.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[#7B2D8E]">
                            <span className="h-1.5 w-1.5 rounded-full bg-[#7B2D8E]" aria-hidden="true" />
                            Active
                          </span>
                        </span>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Quick actions */}
          <div className="flex flex-wrap gap-2">
            {/* Edit profile — lets an admin correct the customer's name,
                email, phone, username, and verification status. */}
            <button
              disabled={acting}
              onClick={() => openEdit(user)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#7B2D8E]/30 text-sm font-medium text-[#7B2D8E] hover:bg-[#7B2D8E]/5 disabled:opacity-50"
            >
              <Pencil className="w-4 h-4" />
              Edit profile
            </button>
            {user.email && !isPlaceholderEmail(user.email) && (
              <>
                <Link
                  href={`/admin/users/${encodeURIComponent(userId)}/email`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#7B2D8E]/30 text-sm font-medium text-[#7B2D8E] hover:bg-[#7B2D8E]/5"
                >
                  <Mail className="w-4 h-4" />
                  Email client
                </Link>
                <button
                  type="button"
                  onClick={() => setBirthdayPrompt(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#7B2D8E]/30 text-sm font-medium text-[#7B2D8E] hover:bg-[#7B2D8E]/5"
                >
                  <Cake className="w-4 h-4" />
                  Send birthday email
                </button>
              </>
            )}
            {/* Resend verification — only when the email is still
                unverified. Re-issues a fresh OTP and emails it with a
                button to /verify-email so the customer can finish. */}
            {!user.email_verified && (
              <button
                disabled={resending}
                onClick={handleResendVerification}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#7B2D8E]/30 text-sm font-medium text-[#7B2D8E] hover:bg-[#7B2D8E]/5 disabled:opacity-50"
              >
                {resending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                Resend verification
              </button>
            )}
            {/* Login-as / impersonate — only shown for non-admin
                accounts. Admins cannot impersonate other admins (the
                API enforces this too). Disabled for suspended users
                because the auth stack rejects suspended sessions. */}
            {user.role !== 'admin' && user.is_active !== false && (
              <button
                disabled={acting}
                onClick={() => {
                  setImpersonateError('')
                  setImpersonateReason('')
                  setImpersonatePrompt(true)
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7B2D8E] text-white text-sm font-medium hover:bg-[#5A1D6A] disabled:opacity-50"
              >
                <LogIn className="w-4 h-4" />
                Login as client
              </button>
            )}
            {user.is_active !== false ? (
              <button
                disabled={acting}
                onClick={() => {
                  setSuspendError('')
                  setSuspendReason('')
                  setSuspendPrompt(true)
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                <ShieldOff className="w-4 h-4" />
                Suspend
              </button>
            ) : (
              <button
                disabled={acting}
                onClick={() => {
                  setReactivateError('')
                  setReactivateReason('')
                  setReactivatePrompt(true)
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#7B2D8E]/30 text-sm text-[#7B2D8E] hover:bg-[#7B2D8E]/5 disabled:opacity-50 cursor-pointer"
              >
                <Shield className="w-4 h-4" />
                Reactivate
              </button>
            )}

            {user.role === 'user' && (
              <button
                disabled={acting}
                onClick={() => handleAction('change_role', 'staff')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7B2D8E] text-white text-sm hover:bg-[#5A1D6A] disabled:opacity-50"
              >
                Promote to staff
              </button>
            )}
            {user.role === 'staff' && (
              <>
                <button
                  disabled={acting}
                  onClick={() => handleAction('change_role', 'admin')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#7B2D8E] text-white text-sm hover:bg-[#5A1D6A] disabled:opacity-50"
                >
                  Promote to admin
                </button>
                <button
                  disabled={acting}
                  onClick={() => handleAction('change_role', 'user')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                >
                  Revoke staff
                </button>
              </>
            )}

            {/* Archive / Restore — recoverable soft-delete. Archive is
                a destructive-looking action so it sits last and opens a
                confirmation; Restore is a one-tap reverse. Hidden for
                admins (the API blocks archiving super admins too). */}
            {user.role !== 'admin' && (
              user.deleted_at ? (
                <button
                  disabled={acting}
                  onClick={() => handleAction('restore_user', null)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#7B2D8E]/30 text-sm font-medium text-[#7B2D8E] hover:bg-[#7B2D8E]/5 disabled:opacity-50"
                >
                  <ArchiveRestore className="w-4 h-4" />
                  Restore client
                </button>
              ) : (
                <button
                  disabled={acting}
                  onClick={() => {
                    setArchiveError('')
                    setArchiveReason('')
                    setArchivePrompt(true)
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-derma-500 text-sm font-semibold text-derma-950 hover:bg-derma-200 disabled:opacity-50"
                >
                  <Archive className="w-4 h-4" />
                  Archive client
                </button>
              )
            )}
          </div>
        </div>

        {/*
          Cross-product stat strip — segmented into three labeled
          groups (Money & visits / Engagement / Account) so the eye
          can scan a category at a time. Each group is preceded by a
          tiny uppercase caption with a brand-purple bullet so the
          dashboard reads like a structured report instead of an
          undifferentiated wall of stat tiles.
        */}
        <div className="mt-6 space-y-4">
          <StatGroup label="Money & visits">
            <StatCell
              label="Wallet"
              value={wallet ? formatNaira(wallet.balance) : 'Not set up'}
              accent={Boolean(wallet && wallet.balance > 0)}
            />
            <StatCell
              label="Lifetime spend"
              value={totalSpendKobo > 0 ? formatNgn(totalSpendKobo) : '—'}
              accent={totalSpendKobo > 0}
            />
            <StatCell
              label="Bookings"
              value={`${bookingTotals.total}`}
              accent={bookingTotals.total > 0}
            />
            <StatCell
              label="Completed visits"
              value={bookingTotals.completed.toString()}
              accent={bookingTotals.completed > 0}
            />
          </StatGroup>

          <StatGroup label="Engagement">
            <StatCell
              label="Vouchers used"
              value={counts.vouchersUsed.toString()}
              accent={counts.vouchersUsed > 0}
            />
            <StatCell
              label="Gift cards sent"
              value={counts.giftCardsSent.toString()}
              accent={counts.giftCardsSent > 0}
            />
            <StatCell
              label="Favorites"
              value={counts.favorites.toString()}
              accent={counts.favorites > 0}
            />
            <StatCell
              label="Derma AI chats"
              value={activity.aiChats.total.toLocaleString()}
              accent={activity.aiChats.total > 0}
            />
          </StatGroup>

          <StatGroup label="Account">
            <StatCell
              label="2-step login"
              value={security.twoFactorEnabled ? 'Enabled' : 'Off'}
              accent={security.twoFactorEnabled}
            />
            <StatCell
              label="Email"
              value={user.email_verified ? 'Verified' : 'Unverified'}
              accent={user.email_verified}
            />
            <StatCell label="Tickets" value={stats.tickets.toString()} />
            <StatCell
              label="Pages visited"
              value={activity.pageViews.total.toLocaleString()}
            />
          </StatGroup>
        </div>

        </div>
      </section>

      {/* Impersonation confirmation modal.
          ---------------------------------------------------
          Used to live as an inline panel under the stat grid,
          but inline confirmations on a long admin page are easy
          to miss — the admin would tap "Sign in as user" at the
          top of the page and the prompt would render below the
          fold. Promoting it to a centred modal makes the
          confirmation unmissable, gives the admin one screen of
          undivided attention to capture *why* they're
          impersonating, and matches the destructive-action
          pattern used elsewhere in the dashboard.

          Behaviour:
            • Backdrop click & Escape both cancel.
            • Body scroll is locked while open so the page
              behind doesn't drift.
            • Submit button auto-focuses for keyboard users.
            • Reason input is preserved between open/close so a
              partially-typed note isn't lost if the admin
              tabs away. */}
      {impersonatePrompt && (
        <ImpersonateModal
          firstName={user.first_name}
          lastName={user.last_name}
          reason={impersonateReason}
          onReasonChange={setImpersonateReason}
          error={impersonateError}
          acting={acting}
          onConfirm={handleImpersonate}
          onCancel={() => setImpersonatePrompt(false)}
        />
      )}

      {editOpen && (
        <EditProfileModal
          form={editForm}
          onChange={(patch) => setEditForm((prev) => ({ ...prev, ...patch }))}
          error={editError}
          acting={acting}
          onConfirm={handleSaveProfile}
          onCancel={() => setEditOpen(false)}
        />
      )}

      {suspendPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-[#FAF6FB] border border-[#7B2D8E]/20">
                <ShieldOff className="h-5 w-5 text-[#7B2D8E]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-gray-900">
                  Suspend {user.first_name} {user.last_name}?
                </h3>
                <p className="mt-1 text-sm text-gray-600 leading-relaxed">
                  {user.role === 'staff' || user.role === 'admin'
                    ? 'They will be signed out of all active sessions immediately and emailed a dedicated Staff Appeal link.'
                    : 'They will be signed out immediately and emailed a Client Account Appeal link. Bookings and wallet history remain preserved.'}
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <label
                htmlFor="suspend-account-reason"
                className="block text-xs font-semibold uppercase tracking-[0.1em] text-gray-500"
              >
                Reason (optional, included in suspension email)
              </label>
              <span className="text-[11px] text-gray-400 tabular-nums">
                {suspendReason.length}/500
              </span>
            </div>
            <div className="mt-1.5 rounded-xl border border-gray-200 bg-white overflow-hidden focus-within:border-[#7B2D8E] transition-colors">
              <textarea
                id="suspend-account-reason"
                value={suspendReason}
                onChange={(e) => setSuspendReason(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="e.g. Policy review, unusual account activity..."
                className="block w-full px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none resize-none leading-relaxed"
              />
              <AiTextToolbar
                value={suspendReason}
                onChange={setSuspendReason}
                context={`Account suspension notice note for ${user.role === 'staff' || user.role === 'admin' ? 'staff member' : 'client'} ${user.first_name || ''} ${user.last_name || ''}`.trim()}
                maxLength={500}
                disabled={acting}
                compact
              />
            </div>

            {suspendError && (
              <p className="mt-3 text-sm text-[#5A1D6A]" role="alert">
                {suspendError}
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={acting}
                onClick={() => {
                  setSuspendPrompt(false)
                  setSuspendReason('')
                  setSuspendError('')
                }}
                className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={acting}
                onClick={() => void handleAction('toggle_active', false, suspendReason)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7B2D8E] text-white text-sm font-medium hover:bg-[#5A1D6A] disabled:opacity-50 cursor-pointer"
              >
                {acting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <ShieldOff className="w-4 h-4" />
                )}
                Suspend account
              </button>
            </div>
          </div>
        </div>
      )}

      {reactivatePrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-5 sm:p-6 max-h-[90dvh] overflow-y-auto">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-[#FAF6FB] border border-[#7B2D8E]/20">
                <UserCheck className="h-5 w-5 text-[#7B2D8E]" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-gray-900">
                  Reactivate {user.first_name} {user.last_name}?
                </h3>
                <p className="mt-1 text-sm text-gray-600 leading-relaxed">
                  {user.role === 'staff' || user.role === 'admin'
                    ? 'Their staff access will be restored immediately and they will receive a reactivation email.'
                    : 'Their client account will be restored immediately so they can sign back in, and they will receive a confirmation email.'}
                </p>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between gap-2">
              <label
                htmlFor="reactivate-account-reason"
                className="block text-xs font-semibold uppercase tracking-[0.1em] text-gray-500"
              >
                Reason / note (optional, included in email)
              </label>
              <span className="text-[11px] text-gray-400 tabular-nums">
                {reactivateReason.length}/500
              </span>
            </div>
            <div className="mt-1.5 rounded-xl border border-gray-200 bg-white overflow-hidden focus-within:border-[#7B2D8E] transition-colors">
              <textarea
                id="reactivate-account-reason"
                value={reactivateReason}
                onChange={(e) => setReactivateReason(e.target.value)}
                rows={3}
                maxLength={500}
                placeholder="e.g. Account review completed, welcome back to Dermaspace..."
                className="block w-full px-3 py-2.5 text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none resize-none leading-relaxed"
              />
              <AiTextToolbar
                value={reactivateReason}
                onChange={setReactivateReason}
                context={`Account reactivation welcome note for ${user.role === 'staff' || user.role === 'admin' ? 'staff member' : 'client'} ${user.first_name || ''} ${user.last_name || ''} whose Dermaspace account is being reinstated`.trim()}
                maxLength={500}
                disabled={acting}
                compact
              />
            </div>

            {reactivateError && (
              <p className="mt-3 text-sm text-[#5A1D6A]" role="alert">
                {reactivateError}
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={acting}
                onClick={() => {
                  setReactivatePrompt(false)
                  setReactivateReason('')
                  setReactivateError('')
                }}
                className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={acting}
                onClick={() => void handleAction('toggle_active', true, reactivateReason)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7B2D8E] text-white text-sm font-medium hover:bg-[#5A1D6A] disabled:opacity-50 cursor-pointer"
              >
                {acting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <UserCheck className="w-4 h-4" />
                )}
                Reactivate account
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Birthday email — says whether it is the right day and whether they
          already got one, before anything goes out. */}
      {birthdayPrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="birthday-email-title"
            className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-5 sm:p-6"
          >
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-[#7B2D8E]/10">
                <Cake className="h-5 w-5 text-[#7B2D8E]" />
              </div>
              <div className="min-w-0">
                <h3 id="birthday-email-title" className="text-base font-semibold text-gray-900">
                  {birthdayWish.action === 'resend'
                    ? `Send ${user.first_name} the birthday email again?`
                    : `Send ${user.first_name} a birthday email?`}
                </h3>
                <p className="mt-1 text-sm text-gray-600">{birthdayWish.text}</p>
                {birthdayWish.action && (
                  <p className="mt-1 break-words text-sm text-gray-500">It goes to {user.email}.</p>
                )}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={sendingBirthday}
                onClick={() => setBirthdayPrompt(false)}
                className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                {birthdayWish.action ? 'Cancel' : 'Close'}
              </button>
              {birthdayWish.action && (
                <button
                  type="button"
                  disabled={sendingBirthday}
                  onClick={() => handleSendBirthdayEmail(birthdayWish.action === 'resend')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#7B2D8E] text-white text-sm font-medium hover:bg-[#5A1D6A] disabled:opacity-50"
                >
                  {sendingBirthday ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Send className="w-4 h-4" />
                  )}
                  {birthdayWish.action === 'resend' ? 'Send again' : 'Send email'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Archive confirmation — recoverable. We spell out exactly what
          archiving does (hidden + signed out + blocked, data kept) and
          collect an optional reason that shows up on the archived banner. */}
      {archivePrompt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40">
          <div className="w-full max-w-md rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full bg-derma-200">
                <Archive className="h-5 w-5 text-derma-950 font-semibold" />
              </div>
              <div className="min-w-0">
                <h3 className="text-base font-semibold text-gray-900">
                  Archive {user.first_name} {user.last_name}?
                </h3>
                <p className="mt-1 text-sm text-gray-600">
                  They&apos;ll be hidden from the clients list, signed out, and
                  blocked from signing in. Their bookings, transactions, and
                  history are kept and you can restore them anytime.
                </p>
              </div>
            </div>

            <label className="mt-4 block text-xs font-semibold uppercase tracking-[0.1em] text-gray-500">
              Reason (optional)
            </label>
            <textarea
              value={archiveReason}
              onChange={(e) => setArchiveReason(e.target.value)}
              rows={2}
              placeholder="e.g. Duplicate account, requested by customer…"
              className="mt-1.5 w-full rounded-xl border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E] resize-none"
            />

            {archiveError && (
              <p className="mt-3 text-sm text-derma-950 font-semibold" role="alert">
                {archiveError}
              </p>
            )}

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={acting}
                onClick={() => setArchivePrompt(false)}
                className="px-4 py-2 rounded-lg border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={acting}
                onClick={handleArchive}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-derma-900 text-white text-sm font-medium hover:bg-derma-950 disabled:opacity-50"
              >
                {acting ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Archive className="w-4 h-4" />
                )}
                Archive client
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Security & 2FA breakdown — now front and centre so admins can
          confirm at a glance whether the user is protected, and can
          reset 2FA / passkeys / password if the customer is locked out. */}
      <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-[#7B2D8E]" />
            <h2 className="text-sm font-semibold text-gray-900">Account security</h2>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {/* Reset password — always available to the admin so we
                can recover any account, regardless of whether the
                user has 2FA enabled. Sits before the destructive
                "Reset all 2FA" so the safer option is the easier
                one to reach. */}
            <button
              type="button"
              disabled={acting}
              onClick={() => {
                setResetPwdMode('send_link')
                setResetPwdError('')
                setResetResult(null)
                setResetPwdPrompt(true)
              }}
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#7B2D8E]/30 text-xs text-[#7B2D8E] hover:bg-[#7B2D8E]/5 disabled:opacity-50 transition-colors"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset password
            </button>
          </div>
          {/* Disabled until something is actually enabled — there's no
              point pressing "Reset all" on an account that has nothing
              to reset. */}
          {(security.totpEnabled || security.passkeyCount > 0) && (
            <div className="flex flex-wrap items-center gap-1.5 w-full">
              {security.totpEnabled && (
                <button
                  type="button"
                  disabled={acting}
                  onClick={() => setResetPrompt('remove_totp')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-gray-200 text-xs text-gray-700 hover:border-derma-500 hover:text-derma-950 hover:bg-derma-200 disabled:opacity-50 transition-colors font-semibold"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  Remove TOTP
                </button>
              )}
              {security.passkeyCount > 0 && (
                <button
                  type="button"
                  disabled={acting}
                  onClick={() => setResetPrompt('remove_passkeys')}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-gray-200 text-xs text-gray-700 hover:border-derma-500 hover:text-derma-950 hover:bg-derma-200 disabled:opacity-50 transition-colors font-semibold"
                >
                  <KeyRound className="w-3.5 h-3.5" />
                  Remove passkeys
                </button>
              )}
              <button
                type="button"
                disabled={acting}
                onClick={() => setResetPrompt('remove_all')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md bg-derma-900 text-white text-xs font-medium hover:bg-derma-950 disabled:opacity-50 transition-colors"
              >
                <ShieldOff className="w-3.5 h-3.5" />
                Reset all 2FA
              </button>
            </div>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <SecurityChip
            label="Authenticator (TOTP)"
            on={security.totpEnabled}
            icon={<Smartphone className="w-3.5 h-3.5" />}
            sub={security.totpEnabled ? 'Enabled' : 'Not set up'}
          />
          <SecurityChip
            label="Passkey"
            on={security.passkeyCount > 0}
            icon={<KeyRound className="w-3.5 h-3.5" />}
            sub={
              security.passkeyCount > 0
                ? `${security.passkeyCount} registered`
                : 'None registered'
            }
          />
          <SecurityChip
            label="Backup codes"
            on={Boolean(security.backupCodesGeneratedAt)}
            icon={<Shield className="w-3.5 h-3.5" />}
            sub={
              security.backupCodesGeneratedAt
                ? `Generated ${new Date(security.backupCodesGeneratedAt).toLocaleDateString()}`
                : 'Not generated'
            }
          />
        </div>

        {/* Inline confirmation footer — preferred over window.confirm
            so it matches the dashboard's visual language. */}
        {resetPrompt && (
          <div className="mt-4 rounded-xl border border-derma-500 bg-derma-200 p-3 sm:p-4">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-derma-950 mt-0.5 flex-shrink-0 font-semibold" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-derma-950">
                  {resetPrompt === 'remove_totp' && 'Remove the user’s authenticator app?'}
                  {resetPrompt === 'remove_passkeys' && 'Remove every registered passkey?'}
                  {resetPrompt === 'remove_all' && 'Reset all 2-step protection?'}
                </p>
                <p className="text-xs text-derma-950 mt-1 font-semibold">
                  {resetPrompt === 'remove_all'
                    ? 'TOTP, passkeys, and backup codes will all be wiped. The user will sign in with email + password until they re-enrol. This action is logged.'
                    : 'The user will need to set this up again on their next sign-in. This action is logged.'}
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => handleSecurityAction(resetPrompt)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-derma-900 text-white text-xs font-medium hover:bg-derma-950 disabled:opacity-50"
                  >
                    {acting ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldOff className="w-3.5 h-3.5" />
                    )}
                    Yes, reset
                  </button>
                  <button
                    type="button"
                    disabled={acting}
                    onClick={() => setResetPrompt(null)}
                    className="inline-flex items-center px-3 py-1.5 rounded-md border border-derma-500 bg-white text-xs text-derma-950 hover:bg-derma-200 disabled:opacity-50 font-semibold"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Password reset prompt + result.
            Two-step UX:
              1. Pick the mode (email a link, or set a temp password
                 the admin reads to the customer).
              2. Confirm — we POST, and if mode = set_temp we surface
                 the cleartext exactly once with a "Copy" button. */}
        {resetPwdPrompt && (
          <div className="mt-4 rounded-xl border border-[#7B2D8E]/20 bg-[#7B2D8E]/[0.04] p-3 sm:p-4">
            <div className="flex items-start gap-2">
              <RotateCcw className="w-4 h-4 text-[#7B2D8E] mt-0.5 flex-shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-gray-900">
                  Reset password for {user.first_name} {user.last_name}
                </p>
                <p className="text-xs text-gray-600 mt-1">
                  Pick how the user should regain access. Both options
                  are recorded in the audit log.
                </p>

                {!resetResult && (
                  <div className="mt-3 flex flex-col gap-2">
                    <label className="flex items-start gap-2 rounded-lg border border-gray-200 bg-white p-2.5 cursor-pointer hover:border-[#7B2D8E]/40 transition-colors">
                      <input
                        type="radio"
                        name="reset-mode"
                        value="send_link"
                        checked={resetPwdMode === 'send_link'}
                        onChange={() => setResetPwdMode('send_link')}
                        className="mt-0.5 accent-[#7B2D8E]"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-gray-900">
                          Email a reset link (recommended)
                        </span>
                        <span className="block text-[11px] text-gray-500 mt-0.5">
                          Sends the customer a secure link. The admin
                          never sees the new password.
                        </span>
                      </span>
                    </label>
                    <label className="flex items-start gap-2 rounded-lg border border-gray-200 bg-white p-2.5 cursor-pointer hover:border-[#7B2D8E]/40 transition-colors">
                      <input
                        type="radio"
                        name="reset-mode"
                        value="set_temp"
                        checked={resetPwdMode === 'set_temp'}
                        onChange={() => setResetPwdMode('set_temp')}
                        className="mt-0.5 accent-[#7B2D8E]"
                      />
                      <span className="min-w-0">
                        <span className="block text-xs font-semibold text-gray-900">
                          Set a temporary password
                        </span>
                        <span className="block text-[11px] text-gray-500 mt-0.5">
                          Generates a one-shot password we&apos;ll show
                          you once. Read it to the customer over the
                          phone — they&apos;ll be forced to change it
                          on next sign-in.
                        </span>
                      </span>
                    </label>
                  </div>
                )}

                {resetResult?.mode === 'set_temp' && (
                  <div className="mt-3 rounded-lg border border-derma-400 bg-derma-100 p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-derma-900">
                      Temporary password — shown only once
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <code className="flex-1 min-w-0 rounded-md bg-white border border-derma-400 px-2.5 py-1.5 font-mono text-sm text-gray-900 break-all">
                        {resetResult.tempPassword}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyResetSecret(resetResult.tempPassword)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-[#7B2D8E] text-white text-xs font-medium hover:bg-[#5A1D6A]"
                      >
                        {resetCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy
                          </>
                        )}
                      </button>
                    </div>
                    <p className="mt-2 text-[11px] text-derma-900 font-semibold">
                      Read this to the customer. They&apos;ll be
                      prompted to change it on first sign-in.
                    </p>
                  </div>
                )}

                {resetResult?.mode === 'send_link' && (
                  <div className="mt-3 rounded-lg border border-[#7B2D8E]/20 bg-white p-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7B2D8E]">
                      Reset email sent
                    </p>
                    <p className="mt-1 text-xs text-gray-700">
                      We&apos;ve emailed a one-hour reset link to{' '}
                      <span className="font-semibold">{user.email}</span>.
                    </p>
                    <div className="mt-2 flex items-center gap-2">
                      <code className="flex-1 min-w-0 rounded-md bg-gray-50 border border-gray-200 px-2.5 py-1.5 font-mono text-[11px] text-gray-700 break-all">
                        {resetResult.resetUrl}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyResetSecret(resetResult.resetUrl)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-gray-200 text-xs font-medium hover:bg-gray-50"
                      >
                        {resetCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            Copy link
                          </>
                        )}
                      </button>
                    </div>
                    <p className="mt-1.5 text-[11px] text-gray-500">
                      If the email doesn&apos;t arrive, share this link
                      with the customer directly.
                    </p>
                  </div>
                )}

                {resetPwdError && (
                  <p className="mt-2 text-xs text-derma-950 font-semibold">{resetPwdError}</p>
                )}

                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {!resetResult ? (
                    <>
                      <button
                        type="button"
                        disabled={acting}
                        onClick={handleResetPassword}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#7B2D8E] text-white text-xs font-semibold hover:bg-[#5A1D6A] disabled:opacity-50"
                      >
                        {acting ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="w-3.5 h-3.5" />
                        )}
                        {resetPwdMode === 'send_link' ? 'Send reset email' : 'Generate temp password'}
                      </button>
                      <button
                        type="button"
                        disabled={acting}
                        onClick={() => setResetPwdPrompt(false)}
                        className="inline-flex items-center px-3 py-1.5 rounded-md border border-gray-200 bg-white text-xs text-gray-700 hover:bg-gray-50 disabled:opacity-50"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setResetPwdPrompt(false)
                        setResetResult(null)
                      }}
                      className="inline-flex items-center px-3 py-1.5 rounded-md bg-[#7B2D8E] text-white text-xs font-medium hover:bg-[#5A1D6A]"
                    >
                      Done
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>

      {/*
        Membership card — surfaces the customer's paid-tier state to
        admins. Renders only when `membership_tier` is non-null;
        free customers don't see this block, keeping the layout
        clean for the long tail of unsubscribed users. The card
        intentionally mirrors the visual language of the customer's
        own dashboard membership block (BadgeCheck eyebrow, calm
        meta rows, no shadows / gradients) so admin and customer
        are looking at the same data model. */}
      {user.membership_tier ? (
        <section className="rounded-2xl border border-[#7B2D8E]/15 bg-white p-5 sm:p-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#7B2D8E] text-white flex items-center justify-center flex-shrink-0">
              <BadgeCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-gray-900">Membership</h2>
              <p className="text-xs text-gray-500 truncate">
                {user.is_member_active
                  ? `${TIER_META[user.membership_tier].label} member — active`
                  : `${TIER_META[user.membership_tier].label} member — ${user.membership_status ?? 'expired'}`}
              </p>
            </div>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide ${
                user.is_member_active
                  ? TIER_META[user.membership_tier].chip
                  : 'bg-gray-100 text-gray-500 ring-1 ring-gray-200'
              }`}
            >
              {TIER_META[user.membership_tier].label}
            </span>
          </div>

          {/* 4-up meta grid: started, expires, funded amount, balance.
              The first two read straight from the user row; the last
              two are the running ledger of how much of the bonus
              wallet credit they've already spent. */}
          <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl border border-gray-100 bg-white px-3 py-3">
              <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                Started
              </p>
              <p className="mt-1 text-sm font-semibold text-gray-900">
                {user.membership_started_at
                  ? new Date(user.membership_started_at).toLocaleDateString('en-NG', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })
                  : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-gray-100 bg-white px-3 py-3">
              <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                {user.is_member_active ? 'Renews' : 'Expired'}
              </p>
              <p className="mt-1 text-sm font-semibold text-gray-900">
                {user.membership_expires_at
                  ? new Date(user.membership_expires_at).toLocaleDateString('en-NG', {
                      day: 'numeric',
                      month: 'short',
                      year: 'numeric',
                    })
                  : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-[#7B2D8E]/15 bg-white px-3 py-3">
              <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                Funded
              </p>
              <p className="mt-1 text-sm font-semibold text-[#7B2D8E]">
                {user.membership_funded_amount != null
                  ? formatNaira(Number(user.membership_funded_amount))
                  : '—'}
              </p>
            </div>
            <div className="rounded-xl border border-gray-100 bg-white px-3 py-3">
              <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                Balance
              </p>
              <p className="mt-1 text-sm font-semibold text-gray-900">
                {user.membership_balance != null
                  ? formatNaira(Number(user.membership_balance))
                  : '—'}
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/*
        Money & loyalty row — wallet card on the left, lifetime
        spend / top-ups on the right. The wallet is the single most
        important "Google-style" addition the team asked for, so we
        promote it to its own row above the support-related grid.
      */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        <section
          className={`lg:col-span-2 rounded-2xl border p-5 sm:p-6 ${
            wallet
              ? 'border-[#7B2D8E]/20 bg-[#7B2D8E]/[0.03]'
              : 'border-gray-200 bg-white'
          }`}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 ${
                wallet
                  ? 'bg-[#7B2D8E] text-white'
                  : 'bg-gray-100 text-gray-500'
              }`}
            >
              <WalletIcon className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="text-sm font-semibold text-gray-900">Wallet</h2>
              <p className="text-xs text-gray-500 truncate">
                {wallet
                  ? wallet.isActive
                    ? 'Active and ready to spend'
                    : 'Suspended — top-ups and spend are paused'
                  : 'No wallet has been opened yet'}
              </p>
            </div>
            {wallet && wallet.isActive && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#7B2D8E]/10 text-[#7B2D8E] px-2 py-0.5 text-[11px] font-medium">
                <BadgeCheck className="w-3 h-3" />
                {wallet.currency}
              </span>
            )}
          </div>

          {wallet ? (
            <div className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border border-[#7B2D8E]/15 bg-white px-3 py-3">
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                  Balance
                </p>
                <p className="mt-1 text-lg font-semibold text-[#7B2D8E]">
                  {formatNaira(wallet.balance)}
                </p>
              </div>
              <div className="rounded-xl border border-gray-100 bg-white px-3 py-3">
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                  Topped up
                </p>
                <p className="mt-1 text-lg font-semibold text-gray-900">
                  {transactionTotals.toppedUp > 0
                    ? formatNaira(transactionTotals.toppedUp)
                    : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-gray-100 bg-white px-3 py-3">
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                  Wallet spend
                </p>
                <p className="mt-1 text-lg font-semibold text-gray-900">
                  {transactionTotals.spent > 0
                    ? formatNaira(transactionTotals.spent)
                    : '—'}
                </p>
              </div>
              <div className="rounded-xl border border-gray-100 bg-white px-3 py-3">
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                  Monthly budget
                </p>
                <p className="mt-1 text-lg font-semibold text-gray-900">
                  {wallet.monthlyBudget != null && wallet.monthlyBudget > 0
                    ? formatNaira(wallet.monthlyBudget)
                    : 'Unset'}
                </p>
              </div>
            </div>
          ) : (
            <div className="mt-5 rounded-xl border border-dashed border-gray-200 bg-gray-50/60 p-4 text-center">
              <p className="text-xs text-gray-500">
                The customer hasn&apos;t topped up yet. Their first top-up
                or refund will create a wallet automatically.
              </p>
            </div>
          )}
        </section>

        {/*
          Skin profile card. Shows what the customer reported during
          onboarding so the admin or therapist can prep for a visit
          without bouncing between screens.
        */}
        <section className="rounded-2xl border border-gray-200 bg-white p-5 sm:p-6">
          <div className="flex items-center gap-2">
            <Heart className="w-4 h-4 text-[#7B2D8E]" />
            <h2 className="text-sm font-semibold text-gray-900">Skin profile</h2>
          </div>

          {preferences && (preferences.skinType || preferences.concerns.length > 0 || preferences.allergies.length > 0) ? (
            <div className="mt-4 space-y-3">
              <div>
                <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                  Skin type
                </p>
                <p className="mt-1 text-sm text-gray-900">
                  {preferences.skinType
                    ? preferences.skinType.charAt(0).toUpperCase() + preferences.skinType.slice(1)
                    : 'Not specified'}
                </p>
              </div>
              {preferences.concerns.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                    Concerns
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {preferences.concerns.map((c) => (
                      <span
                        key={c}
                        className="inline-flex items-center rounded-full bg-[#7B2D8E]/10 text-[#7B2D8E] px-2 py-0.5 text-[11px] font-medium capitalize"
                      >
                        {c.replace(/[-_]/g, ' ')}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {preferences.allergies.length > 0 && (
                <div>
                  <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">
                    Allergies / sensitivities
                  </p>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {preferences.allergies.map((a) => (
                      <span
                        key={a}
                        className="inline-flex items-center rounded-full border border-derma-400 bg-derma-100 text-derma-900 px-2 py-0.5 text-[11px] font-semibold"
                      >
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-dashed border-gray-200 bg-gray-50/60 p-4 text-center">
              <p className="text-xs text-gray-500">
                Customer hasn&apos;t shared a skin profile yet.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Analytics — shared chart panel. Replaces the previous flat
          "stats grid" reading of this customer's history with four
          tightly-themed charts (bookings cadence, cumulative spend,
          status mix, platform activity). Identical component is
          mounted in the staff client drawer so an admin and a
          staffer looking at the same person see exactly the same
          story. */}
      <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-5">
        <div className="flex items-center gap-2 mb-3 sm:mb-4">
          <BarChart3 className="w-4 h-4 text-[#7B2D8E]" />
          <h2 className="text-sm font-semibold text-gray-900">
            Customer analytics
          </h2>
        </div>
        <UserAnalyticsCharts
          bookings={bookings}
          pageViews={pageViews.map((p) => ({ created_at: p.created_at }))}
        />
      </section>

      {/* Body grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-5">
        {/*
          Bookings panel — full lifecycle list, hovers link to the
          existing /admin/bookings detail page so the admin can
          drill in without losing this overview.
        */}
        <Panel
          title={`Bookings · ${bookingTotals.total}`}
          icon={<CalendarCheck className="w-4 h-4 text-[#7B2D8E]" />}
          empty={bookings.length === 0 ? 'No bookings yet' : null}
          className="lg:col-span-2"
        >
          {bookings.map((b) => (
            <Link
              key={b.id}
              href={`/admin/bookings/${b.id}`}
              className="group flex items-start justify-between gap-3 rounded-xl border border-gray-100 hover:border-[#7B2D8E]/30 hover:bg-[#7B2D8E]/5 transition-colors px-3 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-mono text-[#7B2D8E]">
                    {b.booking_reference}
                  </span>
                  <StatusPill status={b.status} />
                  <span
                    className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium capitalize ${
                      paymentStatusTone(b.payment_status)
                    }`}
                  >
                    {b.payment_status}
                  </span>
                </div>
                <p className="mt-1 text-sm text-gray-900 truncate">
                  {b.location_name || 'Unknown location'}
                </p>
                <p className="text-[11px] text-gray-500">
                  {b.appointment_date
                    ? `${new Date(b.appointment_date).toLocaleDateString()}${b.appointment_time ? ` · ${b.appointment_time}` : ''}`
                    : new Date(b.created_at).toLocaleString()}
                </p>
              </div>
              <div className="text-right flex-shrink-0">
                <p className="text-sm font-semibold text-gray-900">
                  {b.total_price_kobo
                    ? formatNgn(b.total_price_kobo)
                    : '—'}
                </p>
                <ChevronRight className="ml-auto w-4 h-4 text-gray-300 group-hover:text-[#7B2D8E]" />
              </div>
            </Link>
          ))}
        </Panel>

        {/*
          Loyalty / gifting panel. Counts already live on the hero
          stat strip — this card spells out what each number links
          to so admins can jump straight to the right inventory.
        */}
        <Panel
          title="Loyalty & gifting"
          icon={<Gift className="w-4 h-4 text-[#7B2D8E]" />}
          empty={null}
        >
          <Link
            href={`/admin/vouchers`}
            className="group flex items-start justify-between gap-3 rounded-xl border border-gray-100 hover:border-[#7B2D8E]/30 hover:bg-[#7B2D8E]/5 transition-colors px-3 py-2.5"
          >
            <div>
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">
                Vouchers used
              </p>
              <p className="mt-0.5 text-sm font-semibold text-gray-900">
                {counts.vouchersUsed} redeemed
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-[#7B2D8E]" />
          </Link>
          <Link
            href={`/admin/gift-cards`}
            className="group flex items-start justify-between gap-3 rounded-xl border border-gray-100 hover:border-[#7B2D8E]/30 hover:bg-[#7B2D8E]/5 transition-colors px-3 py-2.5"
          >
            <div>
              <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">
                Gift cards sent
              </p>
              <p className="mt-0.5 text-sm font-semibold text-gray-900">
                {counts.giftCardsSent} purchased
              </p>
            </div>
            <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-[#7B2D8E]" />
          </Link>
          <div className="flex items-start justify-between gap-3 rounded-xl border border-gray-100 px-3 py-2.5">
            <div className="flex items-center gap-2">
              <Heart className="w-4 h-4 text-[#7B2D8E]" />
              <div>
                <p className="text-[11px] font-semibold text-gray-500 uppercase tracking-wide">
                  Favorites
                </p>
                <p className="mt-0.5 text-sm font-semibold text-gray-900">
                  {counts.favorites} saved
                </p>
              </div>
            </div>
          </div>
        </Panel>
        {/* Tickets */}
        <Panel
          title="Support tickets"
          icon={<Ticket className="w-4 h-4 text-[#7B2D8E]" />}
          empty={tickets.length === 0 ? 'No tickets yet' : null}
        >
          {tickets.map((t) => (
            <Link
              key={t.id}
              href={`/admin/complaints?ticket=${t.ticket_id}`}
              className="group flex items-start justify-between gap-3 rounded-xl border border-gray-100 hover:border-[#7B2D8E]/30 hover:bg-[#7B2D8E]/5 transition-colors px-3 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono text-[#7B2D8E]">{t.ticket_id}</span>
                  <StatusPill status={t.status} />
                </div>
                <p className="mt-1 text-sm text-gray-900 truncate">{t.subject}</p>
                <p className="text-[11px] text-gray-500">{new Date(t.created_at).toLocaleString()}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-[#7B2D8E]" />
            </Link>
          ))}
        </Panel>

        {/* Consultations */}
        <Panel
          title="Consultations"
          icon={<Calendar className="w-4 h-4 text-[#7B2D8E]" />}
          empty={consultations.length === 0 ? 'No consultations yet' : null}
        >
          {consultations.map((c) => (
            <Link
              key={c.id}
              href={`/admin/consultations`}
              className="group flex items-start justify-between gap-3 rounded-xl border border-gray-100 hover:border-[#7B2D8E]/30 hover:bg-[#7B2D8E]/5 transition-colors px-3 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <StatusPill status={c.status} />
                </div>
                <p className="mt-1 text-sm text-gray-900 truncate">{c.location}</p>
                <p className="text-[11px] text-gray-500">{new Date(c.created_at).toLocaleString()}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-[#7B2D8E]" />
            </Link>
          ))}
        </Panel>

        {/* Complaints / contact messages */}
        <Panel
          title="Support inbox"
          icon={<MessageSquare className="w-4 h-4 text-[#7B2D8E]" />}
          empty={complaints.length === 0 ? 'No complaints yet' : null}
        >
          {complaints.map((c) => (
            <Link
              key={c.id}
              href={`/admin/complaints`}
              className="group flex items-start justify-between gap-3 rounded-xl border border-gray-100 hover:border-[#7B2D8E]/30 hover:bg-[#7B2D8E]/5 transition-colors px-3 py-2.5"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <StatusPill status={c.status} />
                </div>
                <p className="mt-1 text-sm text-gray-900 truncate">
                  {c.subject || 'No subject'}
                </p>
                <p className="text-[11px] text-gray-500">{new Date(c.created_at).toLocaleString()}</p>
              </div>
              <ChevronRight className="w-4 h-4 text-gray-300 group-hover:text-[#7B2D8E]" />
            </Link>
          ))}
        </Panel>

        {/* Recent notifications */}
        <Panel
          title="Recent notifications"
          icon={<BellRing className="w-4 h-4 text-[#7B2D8E]" />}
          empty={notifications.length === 0 ? 'No notifications yet' : null}
        >
          {notifications.map((n) => (
            <div
              key={n.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-gray-100 px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-sm text-gray-900 truncate">{n.title}</p>
                <p className="text-[11px] text-gray-500">
                  {new Date(n.created_at).toLocaleString()} • {n.type}
                </p>
              </div>
              {!n.is_read && (
                <span className="mt-1 w-2 h-2 rounded-full bg-[#7B2D8E]" aria-label="Unread" />
              )}
            </div>
          ))}
        </Panel>

        {/* Active sessions */}
        <Panel
          title="Active sessions"
          icon={<Monitor className="w-4 h-4 text-[#7B2D8E]" />}
          empty={sessions.length === 0 ? 'No active sessions' : null}
        >
          {sessions.map((s) => (
            <div
              key={s.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-gray-100 px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-sm text-gray-900 truncate">{s.device_info || 'Unknown device'}</p>
                <p className="text-[11px] text-gray-500">
                  {s.ip_address} • Signed in {new Date(s.created_at).toLocaleString()}
                </p>
              </div>
              <span className="text-[11px] text-gray-500">
                Expires {new Date(s.expires_at).toLocaleDateString()}
              </span>
            </div>
          ))}
        </Panel>

        {/* Derma AI chat history — the prompts the user kicked off
            with the assistant. Counts feed the snapshot card above. */}
        <Panel
          title={`Derma AI chats · ${activity.aiChats.this_week} this week`}
                // Bot replaces the previous Sparkles glyph here —
                // the team is dropping Sparkles everywhere because
                // it had been overloaded as a generic "AI / magic"
                // decoration. Bot says "automated assistant" much
                // more directly for the Derma AI chats panel.
                icon={<Bot className="w-4 h-4 text-[#7B2D8E]" />}
          empty={aiChats.length === 0 ? 'No AI chats yet' : null}
        >
          {aiChats.map((c) => (
            <div
              key={c.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-gray-100 px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-sm text-gray-900 truncate">
                  {c.prompt_preview || 'No prompt captured'}
                </p>
                <p className="text-[11px] text-gray-500">
                  {new Date(c.created_at).toLocaleString()}
                </p>
              </div>
              <span className="text-[11px] text-gray-400 whitespace-nowrap">
                {c.message_count} msg
              </span>
            </div>
          ))}
        </Panel>

        {/* Page activity — recent routes the user landed on.
            `unique_paths` and `last_visit` come from the count query. */}
        <Panel
          title={`Pages visited · ${activity.pageViews.unique_paths} unique`}
          icon={<Activity className="w-4 h-4 text-[#7B2D8E]" />}
          empty={pageViews.length === 0 ? 'No tracked page views yet' : null}
          className="lg:col-span-2"
        >
          {pageViews.map((p) => (
            <div
              key={p.id}
              className="flex items-start justify-between gap-3 rounded-xl border border-gray-100 px-3 py-2.5"
            >
              <div className="min-w-0">
                <p className="text-sm text-gray-900 truncate">
                  {p.title || p.path}
                </p>
                <p className="text-[11px] text-gray-500 truncate">
                  {p.path}
                  {p.referrer ? ` • from ${shortenReferrer(p.referrer)}` : ''}
                </p>
              </div>
              <span className="text-[11px] text-gray-500 whitespace-nowrap">
                {new Date(p.created_at).toLocaleString()}
              </span>
            </div>
          ))}
        </Panel>

        {/* Errors this user has hit on the client. Sourced from
            client_errors via /api/client-errors. Surfacing this
            inline means support staff can confirm a customer's
            "the page broke" report without asking for a screenshot. */}
        <Panel
          title={`Recent errors · ${clientErrors.length}`}
          icon={<AlertCircle className="w-4 h-4 text-[#7B2D8E]" />}
          empty={
            clientErrors.length === 0
              ? 'No client-side errors recorded for this user'
              : null
          }
          className="lg:col-span-2"
        >
          {clientErrors.map((err) => (
            <div
              key={err.id}
              className="rounded-xl border border-gray-100 px-3 py-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="text-sm font-medium text-gray-900 break-words">
                  {err.message}
                </p>
                <span className="text-[11px] text-gray-500 whitespace-nowrap">
                  {new Date(err.created_at).toLocaleString()}
                </span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-gray-500">
                {err.source && (
                  <span className="inline-flex items-center rounded-full bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] text-gray-700">
                    {err.source}
                  </span>
                )}
                {err.url && (
                  <span className="truncate max-w-[280px]" title={err.url}>
                    {err.url}
                  </span>
                )}
              </div>
            </div>
          ))}
        </Panel>
      </div>
    </div>
  )
}

// Trim long URLs in the page-activity panel to just the host so the
// row stays readable on narrow screens.
function shortenReferrer(ref: string): string {
  try {
    return new URL(ref).host
  } catch {
    return ref.length > 40 ? ref.slice(0, 40) + '…' : ref
  }
}

// Compact chip used inside the Account Security card.
function SecurityChip({
  label,
  sub,
  on,
  icon,
}: {
  label: string
  sub: string
  on: boolean
  icon: React.ReactNode
}) {
  return (
    <div
      className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 ${
        on
          ? 'border-[#7B2D8E]/25 bg-[#7B2D8E]/5'
          : 'border-gray-200 bg-gray-50'
      }`}
    >
      <div
        className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${
          on ? 'bg-[#7B2D8E] text-white' : 'bg-gray-200 text-gray-500'
        }`}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <p className="text-xs font-semibold text-gray-900 truncate">{label}</p>
        <p className={`text-[11px] truncate ${on ? 'text-[#7B2D8E]' : 'text-gray-500'}`}>
          {sub}
        </p>
      </div>
    </div>
  )
}

function StatCell({ label, value, accent = false }: { label: string; value: string; accent?: boolean }) {
  return (
    <div
      className={`rounded-xl border px-3 py-2.5 transition-colors ${
        accent
          ? 'border-[#7B2D8E]/20 bg-[#7B2D8E]/[0.04]'
          : 'border-gray-100 bg-gray-50/60'
      }`}
    >
      <p className="text-[10px] font-semibold text-gray-500 uppercase tracking-wide">{label}</p>
      <p className={`mt-0.5 text-base font-semibold ${accent ? 'text-[#7B2D8E]' : 'text-gray-900'}`}>
        {value}
      </p>
    </div>
  )
}

// Labeled wrapper around a row of StatCells. The label sits in
// uppercase micro-caps with a brand-purple bullet, so the dashboard
// reads like a structured report instead of an undifferentiated
// stat strip. Uses the standard 2/4-col responsive grid.
function StatGroup({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-gray-500">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#7B2D8E]" aria-hidden="true" />
        {label}
      </p>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">{children}</div>
    </div>
  )
}

function Panel({
  title,
  icon,
  empty,
  children,
  className,
}: {
  title: string
  icon: React.ReactNode
  empty: string | null
  children: React.ReactNode
  className?: string
}) {
  return (
    <section
      className={`rounded-2xl border border-gray-200 bg-white overflow-hidden ${className || ''}`}
    >
      <header className="flex items-center gap-2 px-4 py-3 border-b border-gray-100">
        {icon}
        <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
      </header>
      <div className="p-3 space-y-2">
        {empty ? (
          <p className="text-xs text-gray-400 px-1 py-4 text-center">{empty}</p>
        ) : (
          children
        )}
      </div>
    </section>
  )
}

/**
 * Centred confirmation modal for the "Sign in as user" flow.
 *
 * The whole admin app is otherwise modal-free, so this is a
 * deliberately small implementation:
 *   • A fixed full-screen overlay with a translucent backdrop and
 *     a card dialog. No focus trap library — the confirm button
 *     auto-focuses on open and Escape closes the modal, which
 *     covers the keyboard-driven path well enough for an internal
 *     admin tool.
 *   • Body scroll is locked while the modal is open so the page
 *     behind doesn't drift while the admin reads the warning copy.
 *   • Reason text is owned by the parent and forwarded down via
 *     props, so partially-typed notes survive a close-and-reopen.
 */
function ImpersonateModal({
  firstName,
  lastName,
  reason,
  onReasonChange,
  error,
  acting,
  onConfirm,
  onCancel,
}: {
  firstName: string
  lastName: string
  reason: string
  onReasonChange: (next: string) => void
  error: string
  acting: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  // Lock body scroll + wire up Escape to close. The cleanup
  // reverses both so navigation away from the page leaves the
  // document in a clean state.
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !acting) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [acting, onCancel])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="impersonate-title"
      className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6"
    >
      {/* Backdrop — click to dismiss (unless a request is in
          flight, in which case the parent's `acting` flag will
          ignore the cancel anyway). */}
      <button
        type="button"
        aria-label="Close"
        onClick={() => {
          if (!acting) onCancel()
        }}
        className="absolute inset-0 bg-gray-900/40 backdrop-blur-[2px]"
      />

      {/* Dialog body */}
      <div className="relative w-full max-w-md rounded-2xl border border-[#7B2D8E]/20 bg-white">
        <div className="p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#7B2D8E]/10 text-[#7B2D8E]">
              <Eye className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h2
                id="impersonate-title"
                className="text-base font-semibold text-gray-900"
              >
                Sign in as {firstName} {lastName}?
              </h2>
              <p className="mt-1 text-[12.5px] text-gray-600 leading-relaxed">
                You&apos;ll see exactly what this customer sees. Your admin
                session is preserved — tap &quot;Stop&quot; on the banner at
                the top to switch back. This action is recorded in the audit
                log.
              </p>
            </div>
          </div>

          <label className="block mt-4">
            <span className="text-[11px] font-medium text-gray-600">
              Reason (optional)
            </span>
            <input
              type="text"
              value={reason}
              onChange={(e) => onReasonChange(e.target.value)}
              maxLength={500}
              placeholder="e.g. Investigating a missing booking"
              className="mt-1 w-full h-9 px-3 text-sm rounded-md border border-gray-200 bg-white focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/20 outline-none"
            />
          </label>

          {error && (
            <p className="mt-2 flex items-center gap-1.5 text-xs text-[#7B2D8E]">
              <AlertCircle className="w-3.5 h-3.5" />
              {error}
            </p>
          )}

          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={acting}
              onClick={onCancel}
              className="inline-flex items-center px-3.5 py-2 rounded-md border border-gray-200 bg-white text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              autoFocus
              disabled={acting}
              onClick={onConfirm}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#7B2D8E] text-white text-sm font-semibold hover:bg-[#5A1D6A] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {acting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <LogIn className="w-4 h-4" />
              )}
              Sign in as client
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
// EditProfileModal
//
// Lets an admin correct a customer's core profile: name, email, phone,
// username, and email-verification status. Mirrors the ImpersonateModal
// shell (backdrop, scroll-lock, Escape-to-close) so the dashboard's
// dialogs feel consistent. All validation is enforced server-side; this
// surfaces any returned error inline beneath the form.
// ---------------------------------------------------------------------------
function EditProfileModal({
  form,
  onChange,
  error,
  acting,
  onConfirm,
  onCancel,
}: {
  form: {
    first_name: string
    last_name: string
    email: string
    phone: string
    username: string
    email_verified: boolean
  }
  onChange: (patch: Partial<EditProfileModalProps['form']>) => void
  error: string
  acting: boolean
  onConfirm: () => void
  onCancel: () => void
}) {
  useEffect(() => {
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !acting) onCancel()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = previousOverflow
      window.removeEventListener('keydown', onKey)
    }
  }, [acting, onCancel])

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-profile-title"
      className="fixed inset-0 z-50 flex items-center justify-center px-4 py-6"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={() => {
          if (!acting) onCancel()
        }}
        className="absolute inset-0 bg-gray-900/40 backdrop-blur-[2px]"
      />

      <div className="relative w-full max-w-md rounded-2xl border border-[#7B2D8E]/20 bg-white">
        <div className="p-5">
          <div className="flex items-start gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#7B2D8E]/10 text-[#7B2D8E]">
              <Pencil className="h-4 w-4" />
            </span>
            <div className="min-w-0 flex-1">
              <h2
                id="edit-profile-title"
                className="text-base font-semibold text-gray-900"
              >
                Edit profile
              </h2>
              <p className="mt-1 text-[12.5px] text-gray-600 leading-relaxed">
                Update this customer&apos;s details. Changing the email here
                updates the address they sign in with.
              </p>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[11px] font-medium text-gray-600">
                First name
              </span>
              <input
                type="text"
                value={form.first_name}
                onChange={(e) => onChange({ first_name: e.target.value })}
                maxLength={120}
                className="mt-1 w-full h-9 px-3 text-sm rounded-md border border-gray-200 bg-white focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/20 outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-gray-600">
                Last name
              </span>
              <input
                type="text"
                value={form.last_name}
                onChange={(e) => onChange({ last_name: e.target.value })}
                maxLength={120}
                className="mt-1 w-full h-9 px-3 text-sm rounded-md border border-gray-200 bg-white focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/20 outline-none"
              />
            </label>
          </div>

          <label className="block mt-3">
            <span className="text-[11px] font-medium text-gray-600">Email</span>
            <input
              type="email"
              value={form.email}
              onChange={(e) => onChange({ email: e.target.value })}
              maxLength={255}
              className="mt-1 w-full h-9 px-3 text-sm rounded-md border border-gray-200 bg-white focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/20 outline-none"
            />
          </label>

          <div className="mt-3 grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-[11px] font-medium text-gray-600">
                Phone
              </span>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => onChange({ phone: e.target.value })}
                maxLength={32}
                placeholder="Optional"
                className="mt-1 w-full h-9 px-3 text-sm rounded-md border border-gray-200 bg-white focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/20 outline-none"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-medium text-gray-600">
                Username
              </span>
              <input
                type="text"
                value={form.username}
                onChange={(e) => onChange({ username: e.target.value })}
                maxLength={60}
                placeholder="Optional"
                className="mt-1 w-full h-9 px-3 text-sm rounded-md border border-gray-200 bg-white focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/20 outline-none"
              />
            </label>
          </div>

          {/* Verification override — lets the admin manually confirm an
              email the customer never clicked through, or revoke it. */}
          <label className="mt-4 flex items-center gap-2.5 rounded-lg border border-gray-200 bg-gray-50 px-3 py-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={form.email_verified}
              onChange={(e) => onChange({ email_verified: e.target.checked })}
              className="h-4 w-4 rounded border-gray-300 text-[#7B2D8E] focus:ring-[#7B2D8E]/30"
            />
            <span className="text-[12.5px] text-gray-700">
              Email verified
              <span className="block text-[11px] text-gray-500">
                Mark this address as confirmed without the user clicking a link.
              </span>
            </span>
          </label>

          {error && (
            <p className="mt-3 flex items-center gap-1.5 text-xs text-derma-950 font-semibold">
              <AlertCircle className="w-3.5 h-3.5" />
              {error}
            </p>
          )}

          <div className="mt-5 flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={acting}
              onClick={onCancel}
              className="inline-flex items-center px-3.5 py-2 rounded-md border border-gray-200 bg-white text-sm text-gray-700 hover:bg-gray-50 disabled:opacity-50"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={acting}
              onClick={onConfirm}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-md bg-[#7B2D8E] text-white text-sm font-semibold hover:bg-[#5A1D6A] disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {acting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Check className="w-4 h-4" />
              )}
              Save changes
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// Helper type so the modal's `onChange` patch stays in sync with `form`.
type EditProfileModalProps = {
  form: {
    first_name: string
    last_name: string
    email: string
    phone: string
    username: string
    email_verified: boolean
  }
}
