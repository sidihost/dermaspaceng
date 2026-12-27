'use client'

import { Suspense, useEffect, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { Check, Loader2, Mail, Plus } from 'lucide-react'
import {
  AuthAlert,
  AuthField,
  AuthLead,
  AuthLinkButton,
  AuthPage,
  AuthTextArea,
} from '@/components/auth/auth-page'
import { AuthButton } from '@/components/auth/auth-shell'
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

const FORM_PAGE = {
  scene: 'appeal',
  plain: 'Appeal your',
  accentText: 'suspension',
  picture: 'slim',
  line: 'Your bookings and history stay safe while our team reads every appeal.',
} as const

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

function AppealReference({ id, createdAt }: { id: string; createdAt?: string }) {
  return (
    <dl className="mb-4 flex items-center justify-between gap-4 rounded-2xl bg-[#F6EEF9] px-4 py-3">
      <div className="min-w-0">
        <dt className="text-xs text-gray-600">Your reference</dt>
        <dd className="mt-0.5 break-all text-[15px] font-semibold tabular-nums text-[#7B2D8E]">{id}</dd>
      </div>
      {createdAt && (
        <div className="shrink-0 text-right">
          <dt className="text-xs text-gray-600">Sent</dt>
          <dd className="mt-0.5 text-[15px] font-semibold text-gray-900">
            {new Date(createdAt).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })}
          </dd>
        </div>
      )}
    </dl>
  )
}

/** Where the appeal is now: sent, being read, then answered by email. */
function AppealProgress() {
  const steps = [
    { title: 'Appeal sent', line: 'We have it safely.' },
    { title: 'Our team reads it', line: 'Together with your account history.' },
    { title: 'You get an email', line: 'If it’s approved, you can sign in straight away.' },
  ]
  return (
    <ol className="mb-5">
      {steps.map((step, i) => (
        <li key={step.title} className="relative flex gap-3 pb-3.5 last:pb-0">
          {i < 2 && (
            <span
              aria-hidden="true"
              className={`absolute bottom-0 left-[11px] top-6 w-0.5 ${i === 0 ? 'bg-[#7B2D8E]' : 'bg-[#EFE6F2]'}`}
            />
          )}
          <span
            aria-hidden="true"
            className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${
              i === 0
                ? 'bg-[#7B2D8E] text-white'
                : i === 1
                  ? 'border-2 border-[#7B2D8E] bg-white'
                  : 'bg-[#EFE6F2]'
            }`}
          >
            {i === 0 && <Check className="h-3.5 w-3.5" strokeWidth={3} />}
            {i === 1 && <span className="h-2 w-2 rounded-full bg-[#7B2D8E]" />}
          </span>
          <div className="min-w-0 pt-0.5">
            <p className="text-sm font-semibold leading-snug text-gray-900">{step.title}</p>
            <p className="text-[13px] leading-snug text-gray-600">{step.line}</p>
          </div>
        </li>
      ))}
    </ol>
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
  const [addContact, setAddContact] = useState(false)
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    // The browser's own length check counts spaces; the server doesn't.
    if (appealMessage.trim().length < APPEAL_MIN_LENGTH) {
      setError(`Please write at least ${APPEAL_MIN_LENGTH} characters so we can understand what happened.`)
      return
    }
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
          return
        }
        setError(data?.error || 'Could not submit your appeal.')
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
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }

  if (signedInUser && !token) {
    return (
      <AuthPage
        scene="welcomeIn"
        picture="tall"
        plain="Account"
        accentText="active"
        line="Nothing to appeal. Everything is right where you left it."
        showSignIn={false}
      >
        <AuthLead>
          You&apos;re signed in as{' '}
          <strong className="break-words font-semibold text-gray-900">
            {signedInUser.email || signedInUser.firstName || 'a Dermaspace member'}
          </strong>
          , and this account isn&apos;t suspended.
        </AuthLead>
        <AuthLinkButton href={resolveActiveAccountDashboardHref(signedInUser.role)}>
          {resolveActiveAccountDashboardLabel(signedInUser.role)}
        </AuthLinkButton>
        <button
          type="button"
          disabled={signingOut}
          onClick={handleSignOutToAppeal}
          className="ds-btn-plain mt-3 text-sm font-semibold text-gray-700"
        >
          {signingOut && <Loader2 className="h-4 w-4 animate-spin" />}
          Sign out to appeal another account
        </button>
      </AuthPage>
    )
  }

  if (verifying) {
    return (
      <AuthPage {...FORM_PAGE}>
        <p role="status" className="flex items-center justify-center gap-2.5 py-16 text-sm text-gray-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#7B2D8E]" />
          Checking your account…
        </p>
      </AuthPage>
    )
  }

  if (submittedAppealId) {
    return (
      <AuthPage
        scene="sent"
        plain="Appeal"
        accentText="received"
        line="Someone from our team will read it and email you the answer."
      >
        <AppealReference id={submittedAppealId} />
        <AppealProgress />
        <AuthLinkButton href="/signin">Back to sign in</AuthLinkButton>
      </AuthPage>
    )
  }

  if (tokenInfo?.status === 'reinstated') {
    return (
      <AuthPage
        scene="welcomeIn"
        picture="tall"
        plain="Account"
        accentText="active"
        line="Good to have you back."
        showSignIn={false}
      >
        <AuthLead>
          Good news: {tokenInfo.maskedEmail || 'this account'} isn&apos;t suspended, so there is nothing to appeal. You
          can sign in now.
        </AuthLead>
        <AuthLinkButton href="/signin">Sign in</AuthLinkButton>
      </AuthPage>
    )
  }

  if (
    (tokenInfo?.status === 'already_pending' || tokenInfo?.status === 'already_decided') &&
    tokenInfo.appeal
  ) {
    const { id, createdAt } = tokenInfo.appeal
    if (tokenInfo.status === 'already_decided') {
      return (
        <AuthPage
          scene="reviewed"
          picture="tall"
          plain="Appeal"
          accentText="reviewed"
          line="Our answer is in your inbox."
        >
          <AppealReference id={id} createdAt={createdAt} />
          <AuthLead>
            We emailed you our decision. Each suspension can be appealed once. If you have something new to tell us,
            send us your reference.
          </AuthLead>
          <AuthLinkButton href="/contact">Contact us</AuthLinkButton>
        </AuthPage>
      )
    }
    return (
      <AuthPage
        scene="sent"
        plain="Appeal"
        accentText="in review"
        line="Someone from our team will read it and email you the answer."
      >
        <AppealReference id={id} createdAt={createdAt} />
        <AppealProgress />
        <AuthLinkButton href="/signin">Back to sign in</AuthLinkButton>
      </AuthPage>
    )
  }

  const written = appealMessage.trim().length

  return (
    <AuthPage {...FORM_PAGE}>
      {hasValidToken && tokenInfo?.reason ? (
        <p className="mb-4 break-words rounded-xl bg-[#F6EEF9] px-3.5 py-3 text-[13px] leading-relaxed text-gray-700">
          <span className="font-semibold text-[#7B2D8E]">{isStaff ? 'Note from the team: ' : 'Why it was suspended: '}</span>
          {tokenInfo.reason}
        </p>
      ) : (
        <p className="mb-4 text-pretty text-[15px] leading-relaxed text-gray-600">
          Suspended by mistake? Tell us what happened and we&apos;ll take another look.
        </p>
      )}

      {error && <AuthAlert>{error}</AuthAlert>}

      <form onSubmit={handleSubmit} className="space-y-4">
        <AuthField
          id="appeal-email"
          label="Suspended account"
          icon={Mail}
          type="email"
          required
          autoComplete="email"
          readOnly={isEmailLocked}
          aria-readonly={isEmailLocked}
          tabIndex={isEmailLocked ? -1 : undefined}
          value={isEmailLocked ? lockedEmailValue : email}
          onChange={(e) => {
            if (!isEmailLocked) setEmail(e.target.value)
          }}
          placeholder="you@email.com"
        />

        <div>
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <label htmlFor="appeal-message" className="text-xs font-medium text-gray-700">
              What happened?
            </label>
            <span id="appeal-count" className="shrink-0 text-xs tabular-nums text-gray-500">
              {written < APPEAL_MIN_LENGTH
                ? `At least ${APPEAL_MIN_LENGTH} characters`
                : `${written}/${APPEAL_MAX_LENGTH}`}
            </span>
          </div>
          <AuthTextArea
            id="appeal-message"
            aria-describedby="appeal-count"
            required
            rows={4}
            minLength={APPEAL_MIN_LENGTH}
            maxLength={APPEAL_MAX_LENGTH}
            value={appealMessage}
            onChange={(e) => {
              setError('')
              setAppealMessage(e.target.value)
            }}
            placeholder="Anything that helps us understand"
          />
        </div>

        {addContact ? (
          <AuthField
            id="appeal-contact-email"
            label="Another email we can reach you on (optional)"
            icon={Mail}
            type="email"
            autoFocus
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            placeholder="you@email.com"
          />
        ) : (
          <button
            type="button"
            onClick={() => setAddContact(true)}
            className="!-mb-1.5 !mt-1 flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold text-[#7B2D8E] hover:underline"
          >
            <Plus className="h-4 w-4" />
            Add another email
          </button>
        )}

        <AuthButton type="submit" disabled={submitting} busy={submitting}>
          {submitting ? 'Sending…' : 'Send my appeal'}
        </AuthButton>
      </form>
    </AuthPage>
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
