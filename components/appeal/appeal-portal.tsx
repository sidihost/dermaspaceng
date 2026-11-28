'use client'

import { Suspense, useEffect, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  LogOut,
  Mail,
  ShieldAlert,
  UserCheck,
} from 'lucide-react'
import {
  APPEAL_MAX_LENGTH,
  APPEAL_MIN_LENGTH,
  extractEmailHintFromAppealToken,
  normalizePrefillEmail,
} from '@/lib/suspension-appeal-constants'
import {
  resolveActiveAccountDashboardHref,
  resolveActiveAccountDashboardLabel,
} from '@/lib/admin-email-history'
import { clearCachedUser } from '@/lib/auth-cache'
import { useNotify } from '@/components/shared/notify'

export interface SignedInAppealVisitor {
  firstName: string | null
  email: string
  role: string
}

type VerifyResponse = {
  valid: boolean
  code?: string
  error?: string
  status?: 'eligible' | 'already_pending' | 'already_decided' | 'reinstated'
  firstName?: string | null
  email?: string | null
  maskedEmail?: string | null
  role?: 'user' | 'staff' | 'admin'
  reason?: string | null
  appeal?: {
    id: string
    createdAt: string
    status?: string
  }
}

const DERMASPACE_LOGO =
  'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Dermaspace-9.png-EdcQ7u5ESh5sPzpgMsL9Sep8NnY0iu.webp'

function getSubmittedAppealStorageKey(emailAddress: string): string {
  return `ds.appeal.submitted:${emailAddress.trim().toLowerCase()}`
}

function readLocalSubmittedAppeal(
  emailAddress: string,
): { id: string; createdAt: string; status: 'already_pending' | 'already_decided' } | null {
  if (typeof window === 'undefined' || !emailAddress.trim()) return null
  try {
    const raw = window.sessionStorage.getItem(getSubmittedAppealStorageKey(emailAddress))
    if (!raw) return null
    const parsed = JSON.parse(raw) as {
      id?: string
      createdAt?: string
      status?: 'already_pending' | 'already_decided'
    }
    if (!parsed?.id) return null
    return {
      id: String(parsed.id),
      createdAt: String(parsed.createdAt || new Date().toISOString()),
      status: parsed.status === 'already_decided' ? 'already_decided' : 'already_pending',
    }
  } catch {
    return null
  }
}

function writeLocalSubmittedAppeal(
  emailAddress: string,
  record: { id: string; createdAt: string; status: 'already_pending' | 'already_decided' },
) {
  if (typeof window === 'undefined' || !emailAddress.trim()) return
  try {
    window.sessionStorage.setItem(
      getSubmittedAppealStorageKey(emailAddress),
      JSON.stringify(record),
    )
  } catch {
    // ignore storage quota errors
  }
}

function BrandSidePanel({
  eyebrow,
  title,
  description,
  points,
}: {
  eyebrow: string
  title: string
  description: string
  points: string[]
}) {
  return (
    <div className="hidden lg:flex lg:w-1/2 items-center justify-center p-10 bg-[#7B2D8E]">
      <div className="text-white max-w-md w-full">
        <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/15 flex items-center justify-center mb-6">
          <ShieldAlert className="w-6 h-6 text-white" />
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/75 mb-2">
          {eyebrow}
        </p>
        <h2 className="text-3xl font-bold mb-3 tracking-tight">{title}</h2>
        <p className="text-white/85 text-sm leading-relaxed mb-6">{description}</p>

        <ul className="space-y-2.5 border-t border-white/15 pt-5">
          {points.map((point) => (
            <li key={point} className="flex items-start gap-2.5 text-xs text-white/85 leading-relaxed">
              <CheckCircle2 className="w-4 h-4 text-white/90 shrink-0 mt-0.5" />
              <span>{point}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function AppealPortalContent({
  signedInUser: initialSignedInUser = null,
}: {
  signedInUser?: SignedInAppealVisitor | null
}) {
  const searchParams = useSearchParams()
  const notify = useNotify()
  const token = (searchParams.get('token') || '').trim()
  const queryEmail = normalizePrefillEmail(searchParams.get('email'))
  const fallbackEmail = queryEmail || extractEmailHintFromAppealToken(token)

  const [signedInUser, setSignedInUser] = useState<SignedInAppealVisitor | null>(
    initialSignedInUser,
  )
  const [signingOut, setSigningOut] = useState(false)
  const [verifying, setVerifying] = useState(Boolean(token || fallbackEmail))
  const [tokenInfo, setTokenInfo] = useState<VerifyResponse | null>(null)

  const [email, setEmail] = useState(fallbackEmail)
  const [appealMessage, setAppealMessage] = useState('')
  const [contactEmail, setContactEmail] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [submittedAppealId, setSubmittedAppealId] = useState<string | null>(null)

  const handleSignOutToAppeal = async () => {
    setSigningOut(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
      clearCachedUser()
      setSignedInUser(null)
      notify.info('Signed out', 'You can now submit an appeal for a suspended account.')
    } catch {
      notify.error('Could not sign out', 'Please try again.')
    } finally {
      setSigningOut(false)
    }
  }

  useEffect(() => {
    if (fallbackEmail) {
      setEmail(fallbackEmail)
    }
  }, [fallbackEmail])

  useEffect(() => {
    let cancelled = false
    if (!token && !fallbackEmail) {
      setVerifying(false)
      setTokenInfo(null)
      return
    }

    const verifyUrl = token
      ? `/api/appeals/verify?token=${encodeURIComponent(token)}`
      : `/api/appeals/verify?email=${encodeURIComponent(fallbackEmail)}`

    setVerifying(true)
    fetch(verifyUrl, {
      cache: 'no-store',
    })
      .then((res) => res.json())
      .then((data: VerifyResponse) => {
        if (cancelled) return
        const resolvedEmail = (data.email || fallbackEmail || '').trim().toLowerCase()
        if (resolvedEmail) {
          setEmail(resolvedEmail)
        }

        // If backend reports already_pending or already_decided, remember locally too.
        if (
          (data.status === 'already_pending' || data.status === 'already_decided') &&
          data.appeal?.id &&
          resolvedEmail
        ) {
          writeLocalSubmittedAppeal(resolvedEmail, {
            id: data.appeal.id,
            createdAt: data.appeal.createdAt,
            status: data.status,
          })
          setTokenInfo(data)
          return
        }

        // Immediate refresh guard if the visitor just submitted in this browser session.
        if (data.status === 'eligible' && resolvedEmail) {
          const cached = readLocalSubmittedAppeal(resolvedEmail)
          if (cached) {
            setTokenInfo({
              ...data,
              status: cached.status,
              appeal: { id: cached.id, createdAt: cached.createdAt },
            })
            return
          }
        }

        setTokenInfo(data)
        if (!data.valid && data.error) {
          setError(data.error)
        }
      })
      .catch(() => {
        if (cancelled) return
        if (fallbackEmail) {
          setEmail(fallbackEmail)
          const cached = readLocalSubmittedAppeal(fallbackEmail)
          if (cached) {
            setTokenInfo({
              valid: true,
              status: cached.status,
              email: fallbackEmail,
              appeal: { id: cached.id, createdAt: cached.createdAt },
            })
            return
          }
        }
        setTokenInfo({
          valid: false,
          error: 'Could not verify your account status right now. Please try again shortly.',
        })
      })
      .finally(() => {
        if (!cancelled) setVerifying(false)
      })
    return () => {
      cancelled = true
    }
  }, [token, fallbackEmail])

  const hasValidToken = Boolean(token && tokenInfo?.valid)
  const lockedEmailValue = hasValidToken
    ? tokenInfo?.email || tokenInfo?.maskedEmail || fallbackEmail || email
    : fallbackEmail || tokenInfo?.email || ''
  const isEmailLocked = Boolean(hasValidToken || fallbackEmail || tokenInfo?.email)
  const isStaff = Boolean(
    hasValidToken && (tokenInfo?.role === 'staff' || tokenInfo?.role === 'admin'),
  )

  const eyebrow = 'Dermaspace Account Security'
  const sidePoints = [
    'Your account details, history, and records remain safely preserved during review.',
    'Every reinstatement request is reviewed directly by our Dermaspace team.',
    'An email update is sent to your address on file as soon as a decision is made.',
  ]

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setSubmitting(true)
    const activeEmail = (isEmailLocked ? lockedEmailValue : email).trim().toLowerCase()
    try {
      const res = await fetch('/api/appeals', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(hasValidToken ? { token } : { email: activeEmail }),
          appealMessage: appealMessage.trim(),
          contactEmail: contactEmail.trim() || undefined,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        if (data?.existingAppealId || data?.alreadySubmitted) {
          const nextStatus =
            data?.appealStatus === 'rejected' || data?.appealStatus === 'declined'
              ? 'already_decided'
              : 'already_pending'
          const record = {
            id: String(data.existingAppealId || 'Submitted'),
            createdAt: String(data.createdAt || new Date().toISOString()),
            status: nextStatus as 'already_pending' | 'already_decided',
          }
          if (activeEmail) {
            writeLocalSubmittedAppeal(activeEmail, record)
          }
          setTokenInfo((prev) => ({
            ...(prev ?? { valid: true }),
            status: nextStatus,
            appeal: {
              id: record.id,
              createdAt: record.createdAt,
              status: data?.appealStatus,
            },
          }))
          notify.info(
            nextStatus === 'already_decided'
              ? 'Appeal already reviewed'
              : 'Appeal already under review',
            `Reference ${record.id} is already recorded for this account.`,
          )
          return
        }
        const message = data?.error || 'Could not submit your appeal.'
        setError(message)
        notify.error('Could not submit appeal', message)
        return
      }

      const refId = String(data.appealId || 'Submitted')
      if (activeEmail) {
        writeLocalSubmittedAppeal(activeEmail, {
          id: refId,
          createdAt: new Date().toISOString(),
          status: 'already_pending',
        })
      }
      setSubmittedAppealId(refId)
      notify.success(
        'Appeal received',
        `Reference ${refId} has been queued for our review team.`,
      )
    } catch {
      setError('Something went wrong. Please try again.')
      notify.error('Network error', 'Could not reach Dermaspace. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (signedInUser && !token) {
    const dashboardHref = resolveActiveAccountDashboardHref(signedInUser.role)
    const dashboardLabel = resolveActiveAccountDashboardLabel(signedInUser.role)
    return (
      <div className="min-h-screen bg-white lg:flex lg:flex-row">
        <BrandSidePanel
          eyebrow={eyebrow}
          title="Account Active"
          description="You are already signed in to an active Dermaspace account, so you do not need to submit a suspension appeal."
          points={sidePoints}
        />
        <div className="flex-1 flex items-center justify-center px-6 pt-12 pb-24 lg:p-8">
          <div className="w-full max-w-md text-center mx-auto">
            <Link href="/" className="inline-block mb-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={DERMASPACE_LOGO}
                alt="Dermaspace"
                className="h-9 w-auto mx-auto"
              />
            </Link>
            <div className="w-14 h-14 bg-[#7B2D8E]/10 border border-[#7B2D8E]/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <UserCheck className="w-7 h-7 text-[#7B2D8E]" />
            </div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">
              Your Account Is Active
            </h1>
            <p className="text-sm text-gray-600 mb-5 leading-relaxed">
              You are currently signed in{signedInUser.firstName ? ` as ${signedInUser.firstName}` : ''} and your Dermaspace account is in good standing. No suspension appeal is needed.
            </p>
            {signedInUser.email && (
              <div className="rounded-xl border border-gray-200 bg-[#FAF6FB] px-4 py-3 mb-6 text-left">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                  Signed-in account
                </p>
                <p className="mt-0.5 text-sm font-medium text-gray-900 break-all">
                  {signedInUser.email}
                </p>
              </div>
            )}
            <div className="space-y-2.5">
              <Link
                href={dashboardHref}
                className="block w-full py-2.5 bg-[#7B2D8E] text-white text-sm font-semibold rounded-xl hover:bg-[#5A1D6A] transition-colors"
              >
                {dashboardLabel}
              </Link>
              <button
                type="button"
                disabled={signingOut}
                onClick={handleSignOutToAppeal}
                className="w-full py-2.5 px-4 rounded-xl border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-[#FAF6FB] hover:border-[#7B2D8E]/30 hover:text-[#7B2D8E] transition-colors inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
              >
                {signingOut ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <LogOut className="w-4 h-4" />
                )}
                Sign out to appeal another account
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (verifying) {
    return (
      <div className="min-h-screen bg-white lg:flex lg:flex-row">
        <BrandSidePanel
          eyebrow={eyebrow}
          title="Account Appeal"
          description="We are checking your account appeal status before loading your form."
          points={sidePoints}
        />
        <div className="flex-1 flex items-center justify-center px-6 py-16">
          <div className="text-center">
            <Loader2 className="w-7 h-7 animate-spin text-[#7B2D8E] mx-auto mb-3" />
            <p className="text-sm text-gray-600">Checking your account status...</p>
          </div>
        </div>
      </div>
    )
  }

  if (submittedAppealId) {
    return (
      <div className="min-h-screen bg-white lg:flex lg:flex-row">
        <BrandSidePanel
          eyebrow={eyebrow}
          title="Appeal Received"
          description="Our team reviews every reinstatement request personally and will send an email update once your review is complete."
          points={sidePoints}
        />
        <div className="flex-1 flex items-center justify-center px-6 pt-12 pb-24 lg:p-8">
          <div className="w-full max-w-md text-center mx-auto">
            <Link href="/" className="inline-block mb-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={DERMASPACE_LOGO}
                alt="Dermaspace"
                className="h-9 w-auto mx-auto"
              />
            </Link>
            <div className="w-14 h-14 bg-[#7B2D8E]/10 border border-[#7B2D8E]/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="w-7 h-7 text-[#7B2D8E]" />
            </div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">
              Appeal Received
            </h1>
            <p className="text-sm text-gray-600 mb-5 leading-relaxed">
              Thank you for submitting your appeal. Our review team has received your request and is looking into your account. We&apos;ll send an email update to your address on file as soon as a decision is made.
            </p>
            <div className="rounded-xl border border-gray-200 bg-[#FAF6FB] p-4 mb-4 text-left">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                Appeal Reference
              </p>
              <p className="mt-1 font-mono text-sm font-semibold text-[#7B2D8E] break-all tabular-nums">
                {submittedAppealId}
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 mb-6 text-left space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                What happens next
              </p>
              <ul className="space-y-1.5 text-xs text-gray-600 leading-relaxed">
                <li>1. Our review team carefully checks your explanation and account history.</li>
                <li>2. As soon as a decision is reached, we&apos;ll email you directly with the outcome.</li>
                <li>3. If approved, your access is restored immediately and you can sign right back in.</li>
              </ul>
            </div>
            <Link
              href="/signin"
              className="block w-full py-2.5 bg-[#7B2D8E] text-white text-sm font-semibold rounded-xl hover:bg-[#5A1D6A] transition-colors"
            >
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (tokenInfo?.status === 'reinstated') {
    return (
      <div className="min-h-screen bg-white lg:flex lg:flex-row">
        <BrandSidePanel
          eyebrow={eyebrow}
          title="Account Active"
          description="Your Dermaspace access is active and ready for sign in."
          points={sidePoints}
        />
        <div className="flex-1 flex items-center justify-center px-6 pt-12 pb-24 lg:p-8">
          <div className="w-full max-w-md text-center mx-auto">
            <div className="w-14 h-14 bg-[#7B2D8E]/10 border border-[#7B2D8E]/20 rounded-full flex items-center justify-center mx-auto mb-4">
              <UserCheck className="w-7 h-7 text-[#7B2D8E]" />
            </div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">
              Your Account Is Active
            </h1>
            <p className="text-sm text-gray-600 mb-6 leading-relaxed">
              Good news — {tokenInfo.maskedEmail ? `${tokenInfo.maskedEmail} has` : 'your account has'} already been reinstated. You can sign back in now.
            </p>
            <Link
              href="/signin"
              className="block w-full py-2.5 bg-[#7B2D8E] text-white text-sm font-semibold rounded-xl hover:bg-[#5A1D6A] transition-colors"
            >
              Sign In to Dermaspace
            </Link>
          </div>
        </div>
      </div>
    )
  }

  if (
    (tokenInfo?.status === 'already_pending' || tokenInfo?.status === 'already_decided') &&
    tokenInfo.appeal
  ) {
    const isDecided = tokenInfo.status === 'already_decided'
    return (
      <div className="min-h-screen bg-white lg:flex lg:flex-row">
        <BrandSidePanel
          eyebrow={eyebrow}
          title={isDecided ? 'Appeal Reviewed' : 'Under Review'}
          description={
            isDecided
              ? 'An appeal has already been submitted and reviewed for this suspension. Our decision has been sent to your email address.'
              : 'Your reinstatement appeal is already in our queue. We will email you as soon as a decision is made.'
          }
          points={sidePoints}
        />
        <div className="flex-1 flex items-center justify-center px-6 pt-12 pb-24 lg:p-8">
          <div className="w-full max-w-md text-center mx-auto">
            <Link href="/" className="inline-block mb-6">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={DERMASPACE_LOGO}
                alt="Dermaspace"
                className="h-9 w-auto mx-auto"
              />
            </Link>
            <div className="w-14 h-14 bg-[#7B2D8E]/10 border border-[#7B2D8E]/20 rounded-full flex items-center justify-center mx-auto mb-4">
              {isDecided ? (
                <ShieldAlert className="w-7 h-7 text-[#7B2D8E]" />
              ) : (
                <Clock className="w-7 h-7 text-[#7B2D8E]" />
              )}
            </div>
            <h1 className="text-xl font-bold text-gray-900 mb-2">
              {isDecided ? 'Appeal Already Submitted' : 'Appeal Already Under Review'}
            </h1>
            <p className="text-sm text-gray-600 mb-5 leading-relaxed">
              {isDecided
                ? 'An appeal for this suspension has already been submitted and reviewed by our team. Duplicate submissions are not permitted.'
                : 'You have already submitted an appeal for this account. Our team is currently reviewing it and will notify you by email once a decision is made.'}
            </p>
            <div className="rounded-xl border border-gray-200 bg-[#FAF6FB] p-4 mb-4 text-left space-y-1">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                Reference ID
              </p>
              <p className="font-mono text-sm font-semibold text-[#7B2D8E] break-all tabular-nums">
                {tokenInfo.appeal.id}
              </p>
              <p className="text-xs text-gray-500">
                Submitted{' '}
                {new Date(tokenInfo.appeal.createdAt).toLocaleDateString('en-NG', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
            </div>
            <div className="rounded-xl border border-gray-200 bg-white p-4 mb-6 text-left space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                {isDecided ? 'Need further assistance?' : 'What happens next'}
              </p>
              {isDecided ? (
                <p className="text-xs text-gray-600 leading-relaxed">
                  Please check your inbox for our review decision email. If you have new supporting information, contact Dermaspace support directly using your reference ID.
                </p>
              ) : (
                <ul className="space-y-1.5 text-xs text-gray-600 leading-relaxed">
                  <li>1. Only one appeal can be submitted per suspension — your request is already in our review queue.</li>
                  <li>2. As soon as an admin makes a decision, we&apos;ll email you automatically.</li>
                  <li>3. If approved, your access is restored immediately and you can sign back in.</li>
                </ul>
              )}
            </div>
            <Link
              href="/signin"
              className="block w-full py-2.5 bg-[#7B2D8E] text-white text-sm font-semibold rounded-xl hover:bg-[#5A1D6A] transition-colors"
            >
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-white lg:flex lg:flex-row">
      <BrandSidePanel
        eyebrow={eyebrow}
        title="Account Appeal"
        description="If your Dermaspace account was suspended by mistake or you have resolved the issue, submit an appeal below for review."
        points={sidePoints}
      />

      <div className="px-6 pt-8 pb-24 lg:flex-1 lg:flex lg:items-center lg:justify-center lg:p-8">
        <div className="w-full max-w-md mx-auto">
          <Link
            href="/signin"
            className="inline-flex items-center gap-1.5 text-sm text-gray-600 hover:text-[#7B2D8E] mb-4 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Sign In
          </Link>

          <Link href="/" className="block mb-5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={DERMASPACE_LOGO}
              alt="Dermaspace"
              className="h-9 w-auto"
            />
          </Link>

          <h1 className="text-xl font-bold text-gray-900 mb-1">
            Appeal Account Suspension
          </h1>
          <p className="text-sm text-gray-600 mb-4 leading-relaxed">
            Tell our team why your account should be reinstated. Every appeal is reviewed personally.
          </p>

          {hasValidToken && tokenInfo?.reason && (
            <div className="mb-4 rounded-xl border border-gray-200 bg-[#FAF6FB] p-3.5">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#7B2D8E]">
                {isStaff ? 'Administrative Note' : 'Suspension Note'}
              </p>
              <p className="mt-0.5 text-xs text-gray-700 leading-relaxed break-words">
                {tokenInfo.reason}
              </p>
            </div>
          )}

          {error && (
            <div className="mb-4 p-3 bg-[#FAF6FB] border border-[#7B2D8E]/25 rounded-xl text-sm text-[#5A1D6A]">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="appeal-email"
                className="block text-xs font-medium text-gray-700 mb-1"
              >
                Suspended Account Email
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  id="appeal-email"
                  type={isEmailLocked ? 'text' : 'email'}
                  required={!isEmailLocked}
                  readOnly={isEmailLocked}
                  aria-readonly={isEmailLocked}
                  tabIndex={isEmailLocked ? -1 : undefined}
                  value={isEmailLocked ? lockedEmailValue : email}
                  onChange={(e) => {
                    if (!isEmailLocked) setEmail(e.target.value)
                  }}
                  placeholder="you@email.com"
                  className={`w-full pl-10 pr-4 py-2.5 border border-gray-200 rounded-xl text-base sm:text-sm focus:outline-none ${
                    isEmailLocked
                      ? 'bg-[#FAF6FB] text-gray-700 cursor-not-allowed select-none'
                      : 'bg-white text-gray-900 focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E]'
                  }`}
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label
                  htmlFor="appeal-message"
                  className="block text-xs font-medium text-gray-700"
                >
                  Why should your account be reinstated?
                </label>
                <span className="text-[11px] text-gray-400 tabular-nums shrink-0">
                  {appealMessage.trim().length}/{APPEAL_MAX_LENGTH}
                </span>
              </div>
              <textarea
                id="appeal-message"
                required
                rows={5}
                minLength={APPEAL_MIN_LENGTH}
                maxLength={APPEAL_MAX_LENGTH}
                value={appealMessage}
                onChange={(e) => setAppealMessage(e.target.value)}
                placeholder="Explain what happened or share any context that helps us review your account..."
                className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-base sm:text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E] resize-y"
              />
              <p className="mt-1 text-[11px] text-gray-500">
                Minimum {APPEAL_MIN_LENGTH} characters.
              </p>
            </div>

            <div>
              <label
                htmlFor="appeal-contact-email"
                className="block text-xs font-medium text-gray-700 mb-1"
              >
                Preferred Notification Email{' '}
                <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <input
                id="appeal-contact-email"
                type="email"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="Defaults to your account email"
                className="w-full px-3.5 py-2.5 border border-gray-200 rounded-xl text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting || appealMessage.trim().length < APPEAL_MIN_LENGTH}
              className="w-full py-2.5 bg-[#7B2D8E] text-white text-sm font-semibold rounded-xl hover:bg-[#5A1D6A] transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Submitting appeal...
                </>
              ) : (
                'Submit Account Appeal'
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}

export function AppealPortal({
  signedInUser = null,
}: {
  signedInUser?: SignedInAppealVisitor | null
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-white flex items-center justify-center">
          <Loader2 className="w-6 h-6 animate-spin text-[#7B2D8E]" />
        </div>
      }
    >
      <AppealPortalContent signedInUser={signedInUser} />
    </Suspense>
  )
}
