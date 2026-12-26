'use client'

import { useState, useEffect, Suspense, useRef } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Eye, EyeOff, Mail, Lock, User, ArrowLeft, Check, ChevronDown, type LucideIcon } from 'lucide-react'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import { DatePicker } from '@/components/ui/date-picker'
import HCaptcha, { type HCaptchaRef } from '@/components/shared/hcaptcha'
import PageLoader from '@/components/shared/page-loader'
import PasswordStrengthMeter from '@/components/shared/password-strength-meter'
import Header from '@/components/layout/header'
import { AuthMethods } from '@/components/auth/auth-methods'
import { evaluatePassword } from '@/lib/password-strength'
import { resolvePostAuthRedirect, sanitizeSafeInternalPath } from '@/lib/auth-onboarding'
import {
  AccentTitle,
  AuthBand,
  AuthButton,
  AuthButtonDisc,
  AuthPanel,
  AuthSideArt,
} from '@/components/auth/auth-shell'
import type { AuthSceneName } from '@/components/auth/auth-art'
import { CURRENT_LEGAL_VERSION } from '@/lib/legal'
import { commitAuthenticatedUser, getCookieAuthUid } from '@/lib/auth-cache'
import type { SignupEventType, SignupStep } from '@/lib/signup-journey-helpers'

/** Short screens instead of one long form. The picture and the sign-up log follow along. */
const STEPS = [
  { key: 'email', scene: 'details', logged: 'details' },
  { key: 'name', scene: 'name', logged: 'details' },
  { key: 'password', scene: 'code', logged: 'details' },
  { key: 'about', scene: 'about', logged: 'gender' },
  { key: 'terms', scene: 'terms', logged: 'terms' },
] as const satisfies readonly { key: string; scene: AuthSceneName; logged: SignupStep }[]

type Step = 1 | 2 | 3 | 4 | 5

/** Which step a refusal from the server is about, so the person lands where they can fix it. */
function stepForServerError(message: string): Step | null {
  if (/password/i.test(message)) return 3
  if (/birth|years old/i.test(message)) return 4
  if (/email/i.test(message)) return 1
  return null
}

const SIGNUP_ATTEMPT_STORAGE_KEY = 'dermaspace_signup_attempt_id'

function getOrCreateSignupAttemptId(): string {
  if (typeof window === 'undefined') return ''
  try {
    const existing = window.sessionStorage.getItem(SIGNUP_ATTEMPT_STORAGE_KEY)
    if (existing && /^[a-zA-Z0-9_-]{8,80}$/.test(existing)) return existing
    const nextId =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? crypto.randomUUID().replace(/-/g, '')
        : `sg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`
    window.sessionStorage.setItem(SIGNUP_ATTEMPT_STORAGE_KEY, nextId)
    return nextId
  } catch {
    return `sg_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 12)}`
  }
}

const COUNTRY_CODES = [
  { code: 'NG', dial: '+234', flag: '🇳🇬', name: 'Nigeria' },
  { code: 'US', dial: '+1', flag: '🇺🇸', name: 'United States' },
  { code: 'GB', dial: '+44', flag: '🇬🇧', name: 'United Kingdom' },
  { code: 'AE', dial: '+971', flag: '🇦🇪', name: 'UAE' },
  { code: 'GH', dial: '+233', flag: '🇬🇭', name: 'Ghana' },
  { code: 'ZA', dial: '+27', flag: '🇿🇦', name: 'South Africa' },
  { code: 'CA', dial: '+1', flag: '🇨🇦', name: 'Canada' },
  { code: 'DE', dial: '+49', flag: '🇩🇪', name: 'Germany' },
  { code: 'FR', dial: '+33', flag: '🇫🇷', name: 'France' },
  { code: 'KE', dial: '+254', flag: '🇰🇪', name: 'Kenya' },
  { code: 'AU', dial: '+61', flag: '🇦🇺', name: 'Australia' },
  { code: 'IN', dial: '+91', flag: '🇮🇳', name: 'India' },
]

function TextField({
  label,
  icon: Icon,
  action,
  ...input
}: React.InputHTMLAttributes<HTMLInputElement> & {
  label: string
  icon: LucideIcon
  action?: React.ReactNode
}) {
  const id = `signup-${input.name}`
  return (
    <div>
      <label htmlFor={id} className="block text-xs font-medium text-gray-700 mb-1.5">
        {label}
      </label>
      <div className="group relative">
        <Icon className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 transition-colors group-focus-within:text-[#7B2D8E]" />
        <input
          id={id}
          {...input}
          className={`w-full pl-10 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E] ${action ? 'pr-12' : 'pr-3'}`}
        />
        {action}
      </div>
    </div>
  )
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="ds-btn-plain !w-auto !min-h-[48px] !gap-1.5 text-sm font-medium text-gray-700"
    >
      <ArrowLeft className="w-4 h-4" />
      Back
    </button>
  )
}

function SignUpForm() {
  const searchParams = useSearchParams()
  const rawRedirectParam = searchParams.get('redirect') || searchParams.get('next')
  const explicitRedirect = rawRedirectParam
    ? sanitizeSafeInternalPath(rawRedirectParam, '')
    : ''
  const captchaRef = useRef<HCaptchaRef>(null)

  const [isLoading, setIsLoading] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [captchaToken, setCaptchaToken] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState(false)
  const [showCountryDropdown, setShowCountryDropdown] = useState(false)
  const [selectedCountry, setSelectedCountry] = useState(COUNTRY_CODES[0])
  const [showToast, setShowToast] = useState(false)
  const [isCheckingAuth, setIsCheckingAuth] = useState(true)
  // Email, name, password, about you, terms. The account is only created on the last one.
  const [step, setStep] = useState<Step>(1)
  const [slide, setSlide] = useState(28)
  const stepRef = useRef<Step>(1)
  const reachedRef = useRef<Step>(1)
  const errorAfterBackRef = useRef('')
  const createdRef = useRef(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [legalAccepted, setLegalAccepted] = useState(false)
  const [optOutMarketing, setOptOutMarketing] = useState(false)
  const [shareDataForMarketing, setShareDataForMarketing] = useState(false)

  // ── Email-verification OTP step ───────────────────────────────────
  const [otp, setOtp] = useState('')
  const [otpError, setOtpError] = useState('')
  const [otpVerifying, setOtpVerifying] = useState(false)
  const [emailVerified, setEmailVerified] = useState(false)
  const [verifiedTarget, setVerifiedTarget] = useState(explicitRedirect || '/dashboard')
  const [resending, setResending] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [resendNotice, setResendNotice] = useState('')

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    dateOfBirth: '',
    gender: '' as '' | 'male' | 'female',
    password: '',
    confirmPassword: ''
  })

  // Lightweight signup journey tracking (never sends passwords, OTPs, or captcha tokens)
  const attemptIdRef = useRef<string>('')
  const openedTrackedRef = useRef(false)
  const socialRedirectingRef = useRef(false)
  const abandonSentRef = useRef(false)
  const latestStateRef = useRef({
    step: 1 as Step,
    success: false,
    emailVerified: false,
    email: '',
    fullName: '',
  })

  latestStateRef.current = {
    step,
    success,
    emailVerified,
    email: formData.email.trim(),
    fullName: [formData.firstName.trim(), formData.lastName.trim()].filter(Boolean).join(' '),
  }

  const getAttemptId = () => {
    if (!attemptIdRef.current) {
      attemptIdRef.current = getOrCreateSignupAttemptId()
    }
    return attemptIdRef.current
  }

  const trackSignupEvent = (
    payload: {
      step: SignupStep
      eventType: SignupEventType
      errorCode?: string
      errorMessage?: string
      metadata?: Record<string, string | number | boolean>
    },
    opts?: { beacon?: boolean },
  ) => {
    if (typeof window === 'undefined') return
    const attemptId = getAttemptId()
    if (!attemptId) return
    const body = JSON.stringify({
      attemptId,
      email: latestStateRef.current.email || undefined,
      fullName: latestStateRef.current.fullName || undefined,
      step: payload.step,
      eventType: payload.eventType,
      errorCode: payload.errorCode,
      errorMessage: payload.errorMessage,
      metadata: payload.metadata,
    })
    try {
      if (opts?.beacon && typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
        navigator.sendBeacon(
          '/api/auth/signup-journey',
          new Blob([body], { type: 'application/json' }),
        )
        return
      }
      void fetch('/api/auth/signup-journey', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {})
    } catch {
      // Never interfere with signup UI
    }
  }

  const showStep = (to: Step) => {
    setSlide(to < stepRef.current ? -28 : 28)
    stepRef.current = to
    reachedRef.current = Math.max(reachedRef.current, to) as Step
    setStep(to)
  }

  const nextStep = () => {
    const from = stepRef.current
    const to = (from + 1) as Step
    trackSignupEvent({
      step: STEPS[to - 1].logged,
      eventType: 'step_completed',
      metadata: {
        fromStep: STEPS[from - 1].key,
        toStep: STEPS[to - 1].key,
        countryCode: selectedCountry.code,
        hasPhone: Boolean(formData.phone.trim()),
        hasDob: Boolean(formData.dateOfBirth),
      },
    })
    setError('')
    window.history.pushState({ ...window.history.state, dsStep: to }, '')
    showStep(to)
  }

  const backTo = (to: Step, message = '') => {
    if (to >= stepRef.current) {
      setError(message)
      return
    }
    errorAfterBackRef.current = message
    window.history.go(to - stepRef.current)
  }

  useEffect(() => {
    let cancelled = false
    // No account cookie means nobody is signed in here: show the form at once
    // and let the check finish in the background.
    if (!getCookieAuthUid()) setIsCheckingAuth(false)
    const checkAuth = async () => {
      try {
        const res = await fetch('/api/auth/me', {
          credentials: 'include',
          cache: 'no-store',
        })
        if (cancelled) return
        if (res.ok) {
          const data = await res.json()
          if (data.user) {
            commitAuthenticatedUser(data.user)
            const target = resolvePostAuthRedirect(explicitRedirect || null, data.user)
            setShowToast(true)
            setIsCheckingAuth(false)
            setTimeout(() => {
              window.location.replace(target)
            }, 350)
            return
          }
        }
        if (!cancelled) setIsCheckingAuth(false)
      } catch {
        if (!cancelled) setIsCheckingAuth(false)
      }
    }
    void checkAuth()
    return () => {
      cancelled = true
    }
  }, [explicitRedirect])

  useEffect(() => {
    if (!isCheckingAuth && !showToast) {
      const detectCountry = async () => {
        try {
          const res = await fetch('https://ipapi.co/json/')
          const data = await res.json()
          const detected = COUNTRY_CODES.find(c => c.code === data.country_code)
          if (detected) {
            setSelectedCountry(detected)
          }
        } catch {
          // ignore
        }
      }
      detectCountry()
    }
  }, [isCheckingAuth, showToast])

  // Tick down the resend cooldown once per second whenever it's active.
  useEffect(() => {
    if (resendCooldown <= 0) return
    const t = setTimeout(() => setResendCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [resendCooldown])

  // Track page open once auth check confirms visitor is signing up, and track drop-off on leave.
  useEffect(() => {
    if (isCheckingAuth || showToast) return
    if (!openedTrackedRef.current) {
      openedTrackedRef.current = true
      trackSignupEvent({ step: 'details', eventType: 'page_opened' })
    }

    const handleLeave = () => {
      const s = latestStateRef.current
      if (s.emailVerified || socialRedirectingRef.current || abandonSentRef.current) return
      abandonSentRef.current = true
      const currentStep: SignupStep = s.success
        ? 'verify_email'
        : STEPS[s.step - 1].logged
      trackSignupEvent(
        {
          step: currentStep,
          eventType: 'abandoned',
          metadata: s.success ? undefined : { field: STEPS[s.step - 1].key },
        },
        { beacon: true },
      )
    }

    window.addEventListener('pagehide', handleLeave)
    return () => {
      window.removeEventListener('pagehide', handleLeave)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCheckingAuth, showToast])

  // Each step is a browser history entry, so the phone's Back button goes back one
  // step with everything still filled in, instead of leaving the page.
  useEffect(() => {
    window.history.replaceState({ ...window.history.state, dsStep: 1 }, '')
    const onPop = (e: PopStateEvent) => {
      const wanted = e.state?.dsStep
      if (typeof wanted !== 'number') return
      const to = Math.min(wanted, reachedRef.current) as Step
      const from = stepRef.current
      if (to < from && !createdRef.current) {
        trackSignupEvent({
          step: STEPS[to - 1].logged,
          eventType: 'step_back',
          metadata: { fromStep: STEPS[from - 1].key, toStep: STEPS[to - 1].key },
        })
      }
      setError(errorAfterBackRef.current)
      errorAfterBackRef.current = ''
      showStep(to)
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Put the cursor in the first empty field on a computer. On a touch screen only
  // the heading takes focus, so the keyboard does not jump up over the new step.
  const firstStepRender = useRef(true)
  useEffect(() => {
    if (firstStepRender.current) {
      firstStepRender.current = false
      return
    }
    const form = headingRef.current?.closest('[data-signup-step]')
    const empty = window.matchMedia('(hover: hover)').matches
      ? Array.from(form?.querySelectorAll<HTMLInputElement>('input:not([tabindex="-1"])') ?? []).find((i) => !i.value)
      : null
    ;(empty ?? headingRef.current)?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }, [step])

  if (isCheckingAuth) {
    return <PageLoader />
  }

  if (showToast) {
    return (
      <div className="min-h-svh flex items-center justify-center bg-white">
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-3 px-6 py-4 bg-white rounded-2xl border border-[#7B2D8E]/20 mb-4">
            <div className="w-10 h-10 rounded-full bg-[#7B2D8E]/10 flex items-center justify-center">
              <Check className="w-5 h-5 text-[#7B2D8E]" />
            </div>
            <div>
              <p className="font-semibold text-gray-900">Already Signed In</p>
              <p className="text-sm text-gray-500">Redirecting you now...</p>
            </div>
          </div>
          <div className="w-8 h-8 border-2 border-[#7B2D8E] border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    )
  }

  const personalTerms = [formData.firstName, formData.lastName, formData.email.split('@')[0]].filter(Boolean)

  const reject = (errorCode: string, field: string, message: string) => {
    setError(message)
    trackSignupEvent({
      step: STEPS[step - 1].logged,
      eventType: 'validation_error',
      errorCode,
      errorMessage: message,
      metadata: { field },
    })
  }

  // Checks the step on screen, then moves on. Nothing is sent until the last step.
  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (step === 1 && !formData.email.trim()) {
      return reject('missing_email', 'email', 'Please enter your email.')
    }
    if (step === 2 && (!formData.firstName.trim() || !formData.lastName.trim())) {
      return reject('missing_name', 'name', 'Please enter your first and last name.')
    }
    if (step === 3) {
      if (formData.password.length < 8) {
        return reject('password_too_short', 'password', 'Password must be at least 8 characters')
      }
      if (formData.password !== formData.confirmPassword) {
        return reject('password_mismatch', 'confirmPassword', 'Passwords do not match')
      }
      // The same rule the server applies, said here rather than two steps later.
      const strength = evaluatePassword(formData.password, personalTerms)
      if (strength.score < 2 || strength.failedRequirements.length > 0) {
        return reject(
          'weak_password',
          'password',
          strength.failedRequirements[0] || 'Please choose a stronger password (at least Fair strength).',
        )
      }
    }
    if (step === 4 && formData.gender !== 'male' && formData.gender !== 'female') {
      return reject(
        'missing_gender',
        'gender',
        'Please select your gender so we can personalize your profile.',
      )
    }
    nextStep()
  }

  const handleSubmit = async (
    e: React.FormEvent,
    opts?: { accepted?: boolean }
  ) => {
    e.preventDefault()
    setError('')

    const accepted = opts?.accepted ?? legalAccepted

    if (formData.password !== formData.confirmPassword) {
      const msg = 'Passwords do not match'
      setError(msg)
      trackSignupEvent({
        step: 'terms',
        eventType: 'validation_error',
        errorCode: 'password_mismatch',
        errorMessage: msg,
      })
      return
    }

    if (formData.password.length < 8) {
      const msg = 'Password must be at least 8 characters'
      setError(msg)
      trackSignupEvent({
        step: 'terms',
        eventType: 'validation_error',
        errorCode: 'password_too_short',
        errorMessage: msg,
      })
      return
    }

    if (formData.gender !== 'male' && formData.gender !== 'female') {
      const msg = 'Please select your gender so we can personalize your profile.'
      setError(msg)
      trackSignupEvent({
        step: 'terms',
        eventType: 'validation_error',
        errorCode: 'missing_gender',
        errorMessage: msg,
      })
      return
    }

    if (!captchaToken) {
      const msg = 'Please complete the captcha'
      setError(msg)
      trackSignupEvent({
        step: 'terms',
        eventType: 'validation_error',
        errorCode: 'missing_captcha',
        errorMessage: msg,
      })
      return
    }

    if (!accepted) {
      const msg = 'Please review and accept our Terms, Privacy Policy and Derma AI Terms.'
      setError(msg)
      trackSignupEvent({
        step: 'terms',
        eventType: 'validation_error',
        errorCode: 'legal_not_accepted',
        errorMessage: msg,
      })
      return
    }

    setIsLoading(true)

    try {
      const res = await fetch('/api/auth/signup', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          phone: formData.phone ? `${selectedCountry.dial}${formData.phone}` : '',
          countryCode: selectedCountry.code,
          captchaToken,
          acceptedLegalVersion: CURRENT_LEGAL_VERSION,
          optOutMarketing,
          attemptId: getAttemptId(),
        })
      })

      const data = await res.json()

      if (!res.ok) {
        const message = data.error || 'Something went wrong'
        setCaptchaToken('')
        captchaRef.current?.reset()
        backTo(stepForServerError(message) ?? stepRef.current, message)
        return
      }

      setSuccess(true)
      // Fold the steps away, so Back from the next page is one tap, not five.
      createdRef.current = true
      backTo(1)
      setResendCooldown(30)
    } catch {
      const msg = 'Something went wrong. Please try again.'
      setError(msg)
      trackSignupEvent({
        step: 'terms',
        eventType: 'validation_error',
        errorCode: 'network_error',
        errorMessage: 'Network error while submitting sign-up form.',
      })
      setCaptchaToken('')
      captchaRef.current?.reset()
    } finally {
      setIsLoading(false)
    }
  }

  const handleVerifyOtp = async (codeOverride?: string) => {
    const code = (codeOverride ?? otp).trim()
    setOtpError('')

    if (code.length !== 6) {
      const msg = 'Enter the 6-digit code from your email.'
      setOtpError(msg)
      trackSignupEvent({
        step: 'verify_email',
        eventType: 'validation_error',
        errorCode: 'otp_incomplete',
        errorMessage: msg,
      })
      return
    }

    setOtpVerifying(true)
    try {
      const res = await fetch('/api/auth/verify-email', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: formData.email,
          code,
          attemptId: getAttemptId(),
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        setOtpError(data.error || 'That code is incorrect. Please try again.')
        setOtp('')
        return
      }

      commitAuthenticatedUser(data.user)
      setVerifiedTarget(resolvePostAuthRedirect(explicitRedirect || null, data.user))
      setEmailVerified(true)
      try {
        window.sessionStorage.removeItem(SIGNUP_ATTEMPT_STORAGE_KEY)
      } catch {
        // ignore
      }
    } catch {
      setOtpError('Something went wrong. Please try again.')
    } finally {
      setOtpVerifying(false)
    }
  }

  const handleResendOtp = async () => {
    if (resendCooldown > 0 || resending) return
    setResending(true)
    setOtpError('')
    setResendNotice('')
    try {
      const res = await fetch('/api/auth/resend-otp', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: formData.email,
          attemptId: getAttemptId(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setOtpError(data.error || 'Could not resend the code. Please try again.')
        return
      }
      setResendNotice('A new code is on its way to your inbox.')
      setResendCooldown(30)
      setOtp('')
    } catch {
      setOtpError('Could not resend the code. Please try again.')
    } finally {
      setResending(false)
    }
  }

  if (success) {
    if (emailVerified) {
      return (
        <div className="relative min-h-svh bg-white">
          <AuthSideArt scene="signIn" />
          <AuthBand scene="signIn" />
          <div className="flex justify-center px-4 pb-6 pt-8 lg:mr-[50%] lg:min-h-svh lg:items-center">
          <div className="max-w-sm w-full text-center">
            <Link href="/" className="mb-6 hidden lg:inline-block" aria-label="Dermaspace home">
              <img
                src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Dermaspace-9.png-EdcQ7u5ESh5sPzpgMsL9Sep8NnY0iu.webp"
                alt="Dermaspace"
                className="h-9 w-auto mx-auto"
              />
            </Link>
            <div className="ds-pop w-16 h-16 rounded-full bg-[#7B2D8E]/10 flex items-center justify-center mx-auto mb-6">
              <Check className="w-8 h-8 text-[#7B2D8E]" strokeWidth={2.5} />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-3"><AccentTitle plain="Email" accentText="verified" /></h1>
            <p className="text-gray-600 mb-8">
              <strong>{formData.email}</strong> has been confirmed. Your account is ready.
            </p>
            <a
              href={verifiedTarget}
              className="ds-btn text-sm font-semibold"
            >
              Continue to dashboard
              <AuthButtonDisc />
            </a>
          </div>
          </div>
        </div>
      )
    }

    return (
      <div className="relative min-h-svh bg-white">
        <AuthSideArt scene="code" />
          <AuthBand scene="code" />
        <div className="flex justify-center px-4 pb-6 pt-8 lg:mr-[50%] lg:min-h-svh lg:items-center">
        <div className="max-w-sm w-full">
          <div className="text-center">
            <Link href="/" className="mb-6 hidden lg:inline-block" aria-label="Dermaspace home">
              <img
                src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Dermaspace-9.png-EdcQ7u5ESh5sPzpgMsL9Sep8NnY0iu.webp"
                alt="Dermaspace"
                className="h-9 w-auto mx-auto"
              />
            </Link>
            <div className="ds-pop w-16 h-16 rounded-full bg-[#7B2D8E]/10 flex items-center justify-center mx-auto mb-6">
              <Mail className="w-8 h-8 text-[#7B2D8E]" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-3"><AccentTitle plain="Enter your" accentText="code" /></h1>
            <p className="text-gray-600 mb-8">
              We sent a 6-digit code to <strong>{formData.email}</strong>.
              Enter it below to verify and finish signing in.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault()
              handleVerifyOtp()
            }}
            className="flex flex-col items-center"
          >
            <InputOTP
              maxLength={6}
              value={otp}
              onChange={(value) => {
                setOtp(value)
                setOtpError('')
                // Auto-submit the moment all six digits are present.
                if (value.length === 6) {
                  handleVerifyOtp(value)
                }
              }}
              disabled={otpVerifying}
              containerClassName="justify-center gap-2"
            >
              <InputOTPGroup className="gap-2">
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <InputOTPSlot
                    key={i}
                    index={i}
                    className="h-12 w-11 rounded-xl border border-gray-200 shadow-none text-lg font-semibold first:rounded-l-xl last:rounded-r-xl data-[active=true]:border-[#7B2D8E] data-[active=true]:ring-[#7B2D8E]/20"
                  />
                ))}
              </InputOTPGroup>
            </InputOTP>

            {otpError && (
              <p className="mt-4 text-sm text-red-600 text-center" role="alert">
                {otpError}
              </p>
            )}

            {resendNotice && !otpError && (
              <p className="mt-4 text-sm text-[#7B2D8E] text-center">
                {resendNotice}
              </p>
            )}

            <AuthButton
              type="submit"
              disabled={otpVerifying || otp.length !== 6}
              busy={otpVerifying}
              className="mt-6"
            >
              {otpVerifying ? 'Verifying…' : 'Verify and continue'}
            </AuthButton>
          </form>

          <div className="mt-6 text-center text-sm text-gray-600">
            Didn&apos;t get a code?{' '}
            <button
              type="button"
              onClick={handleResendOtp}
              disabled={resendCooldown > 0 || resending}
              className="text-[#7B2D8E] font-medium hover:underline disabled:opacity-50 disabled:no-underline disabled:cursor-not-allowed"
            >
              {resending
                ? 'Sending…'
                : resendCooldown > 0
                  ? `Resend in ${resendCooldown}s`
                  : 'Resend code'}
            </button>
          </div>

          <p className="mt-4 text-center text-xs text-gray-500">
            Wrong email?{' '}
            <button
              type="button"
              onClick={() => {
                trackSignupEvent({
                  step: 'details',
                  eventType: 'step_back',
                  metadata: { fromStep: 'verify_email', toStep: 'details' },
                })
                createdRef.current = false
                setSuccess(false)
                setOtp('')
                setOtpError('')
                setResendNotice('')
              }}
              className="underline hover:text-gray-700"
            >
              Go back
            </button>
          </p>
        </div>
        </div>
      </div>
    )
  }

  return (
    <>
    {/* Marketing header — desktop only on auth pages. Same pattern
        as /signin: keeps the mobile flow tight, gives the desktop
        page proper site context above the two-column layout. */}
    <div className="hidden lg:block">
      <Header />
    </div>
    {/* Mirrors /signin exactly — clean mobile, two-column desktop
        with a step-aware brand panel on the right. */}
    <main className="min-h-svh lg:min-h-[calc(100vh-116px)] bg-white lg:grid lg:grid-cols-2">
      <AuthBand scene={STEPS[step - 1].scene} slim={step === 5} />
      <section className="flex flex-col items-center overflow-x-clip bg-white px-4 pt-5 pb-6 sm:pt-8 sm:pb-12 lg:px-12 lg:py-6 lg:justify-center">
      <div className="w-full max-w-sm">
        <div className="sm:bg-white sm:border sm:border-gray-200 sm:rounded-2xl sm:p-8 lg:min-h-[32.75rem]">
        <div
          className="ds-progress mb-5 flex gap-1.5"
          role="progressbar"
          aria-valuenow={step}
          aria-valuemin={1}
          aria-valuemax={STEPS.length}
          aria-label={`Step ${step} of ${STEPS.length}`}
        >
          {STEPS.map((s, i) => (
            <span key={s.key} data-done={i < step} />
          ))}
        </div>

        <div
          key={step}
          data-signup-step={STEPS[step - 1].key}
          className="ds-step"
          style={{ '--from': `${slide}px` } as React.CSSProperties}
        >
        <div className={`text-center ${step === 5 ? 'mb-4' : 'mb-5'}`}>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-[22px] sm:text-2xl font-bold text-gray-900 tracking-tight outline-none"
          >
            {step === 1 && <AccentTitle plain="Create your" accentText="account" />}
            {step === 2 && <AccentTitle plain="Nice to" accentText="meet you" />}
            {step === 3 && <AccentTitle plain="Choose a" accentText="password" />}
            {step === 4 && <AccentTitle plain="One quick" accentText="thing" />}
            {step === 5 && <AccentTitle plain="Terms &" accentText="Conditions" />}
          </h1>
          <p className="mt-1.5 text-balance text-sm text-gray-600 leading-relaxed">
            {step === 1 && <>A few details and you&apos;re in. We&apos;ll sort the rest.</>}
            {step === 2 && 'Your name, and a number we can reach you on.'}
            {step === 3 && <>You&apos;ll use it with your email to sign in.</>}
            {step === 4 && 'Pick what fits so we can personalize your experience.'}
            {step === 5 && 'A quick look at the ground rules, then tap Sign up to create your account.'}
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 p-4 bg-[#7B2D8E]/5 border border-[#7B2D8E]/20 rounded-xl text-sm text-[#7B2D8E]"
          >
            {error}
          </div>
        )}

        {step === 1 && (
          <AuthMethods
            mode="signup"
            redirectTo={explicitRedirect || undefined}
            onStart={(provider) => {
              // X opens its own window, so this page stays open.
              if (provider !== 'X') socialRedirectingRef.current = true
              trackSignupEvent(
                { step: 'social', eventType: 'social_started', metadata: { provider } },
                { beacon: provider !== 'X' },
              )
            }}
            onError={(msg) => {
              setError(msg)
              if (!msg) return
              trackSignupEvent({
                step: 'social',
                eventType: 'validation_error',
                errorCode: 'x_oauth_error',
                errorMessage: msg,
                metadata: { provider: 'X' },
              })
            }}
          />
        )}

        {step < 5 && (
        <form onSubmit={handleContinue} className="space-y-4">
          {step === 1 && (
            <TextField
              label="Email"
              icon={Mail}
              type="email"
              name="email"
              required
              autoComplete="email"
              autoCapitalize="none"
              value={formData.email}
              onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
              placeholder="you@email.com"
            />
          )}

          {step === 2 && (
            <>
            <div className="grid grid-cols-2 gap-3">
              <TextField
                label="First Name"
                icon={User}
                type="text"
                name="firstName"
                required
                autoComplete="given-name"
                value={formData.firstName}
                onChange={(e) => setFormData((prev) => ({ ...prev, firstName: e.target.value }))}
                placeholder="First name"
              />
              <TextField
                label="Last Name"
                icon={User}
                type="text"
                name="lastName"
                required
                autoComplete="family-name"
                value={formData.lastName}
                onChange={(e) => setFormData((prev) => ({ ...prev, lastName: e.target.value }))}
                placeholder="Last name"
              />
            </div>
            <div>
              <label htmlFor="signup-phone" className="block text-xs font-medium text-gray-700 mb-1.5">Phone Number</label>
              <div className="flex gap-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowCountryDropdown(!showCountryDropdown)}
                    aria-label={`Country code, ${selectedCountry.name} ${selectedCountry.dial}`}
                    aria-expanded={showCountryDropdown}
                    className="flex h-full items-center gap-2 px-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E] bg-white hover:bg-gray-50 transition-colors min-w-[110px]"
                  >
                    <span className="text-lg">{selectedCountry.flag}</span>
                    <span className="text-gray-700 font-medium">{selectedCountry.dial}</span>
                    <ChevronDown className="w-4 h-4 text-gray-400 ml-auto" />
                  </button>
                  
                  {showCountryDropdown && (
                    <>
                      <div 
                        className="fixed inset-0 z-10" 
                        onClick={() => setShowCountryDropdown(false)}
                      />
                      <div className="absolute top-full left-0 mt-1 w-64 bg-white border border-gray-200 rounded-xl z-20 max-h-64 overflow-y-auto">
                        {COUNTRY_CODES.map((country) => (
                          <button
                            key={country.code}
                            type="button"
                            onClick={() => {
                              setSelectedCountry(country)
                              setShowCountryDropdown(false)
                            }}
                            className={`w-full flex items-center gap-3 px-4 py-2.5 text-left hover:bg-gray-50 transition-colors ${
                              selectedCountry.code === country.code ? 'bg-[#7B2D8E]/5' : ''
                            }`}
                          >
                            <span className="text-lg">{country.flag}</span>
                            <span className="flex-1 text-sm text-gray-700">{country.name}</span>
                            <span className="text-sm text-gray-500">{country.dial}</span>
                          </button>
                        ))}
                      </div>
                    </>
                  )}
                </div>
                
                <div className="flex-1 relative">
                  <input
                    id="signup-phone"
                    type="tel"
                    name="phone"
                    autoComplete="tel-national"
                    value={formData.phone}
                    onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value.replace(/\D/g, '') }))}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E]"
                    placeholder="Phone number"
                  />
                </div>
              </div>
            </div>
            </>
          )}

          {step === 3 && (
            <>
              {/* Tells password managers which account this password belongs to. */}
              <input
                type="email"
                name="username"
                autoComplete="username"
                value={formData.email}
                readOnly
                tabIndex={-1}
                aria-hidden="true"
                className="sr-only"
              />
              <div>
                <TextField
                  label="Password"
                  icon={Lock}
                  type={showPassword ? 'text' : 'password'}
                  name="new-password"
                  required
                  autoComplete="new-password"
                  value={formData.password}
                  onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value }))}
                  placeholder="Min. 8 characters"
                  action={
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  }
                />
                {/* Same score the server enforces, ticking off as the user types. */}
                <PasswordStrengthMeter
                  password={formData.password}
                  personalTerms={personalTerms}
                  className="mt-3"
                />
              </div>
              <TextField
                label="Confirm Password"
                icon={Lock}
                type={showPassword ? 'text' : 'password'}
                name="confirm-password"
                required
                autoComplete="new-password"
                value={formData.confirmPassword}
                onChange={(e) => setFormData((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                placeholder="Confirm password"
              />
            </>
          )}

          {step === 4 && (
            <>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                { value: 'male' as const, label: 'Man', hero: '/avatars/m2.jpg' },
                { value: 'female' as const, label: 'Woman', hero: '/avatars/f1.jpg' },
              ]
            ).map((opt) => {
              const selected = formData.gender === opt.value
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setFormData((prev) => ({ ...prev, gender: opt.value }))}
                  aria-pressed={selected}
                  className={`group flex items-center gap-3 px-3 py-2.5 rounded-xl border text-sm font-medium transition-all ${
                    selected
                      ? 'border-[#7B2D8E] bg-[#7B2D8E]/5 text-[#7B2D8E] ring-[3px] ring-[#7B2D8E]/10'
                      : 'border-gray-200 bg-white text-gray-700 hover:border-[#7B2D8E]/40 hover:bg-[#7B2D8E]/[0.02]'
                  }`}
                >
                  <span
                    className={`w-9 h-9 rounded-full overflow-hidden flex-shrink-0 ring-2 transition-colors ${
                      selected ? 'ring-[#7B2D8E]' : 'ring-transparent'
                    }`}
                  >
                    <img
                      src={opt.hero}
                      alt=""
                      aria-hidden="true"
                      className="w-full h-full object-cover"
                    />
                  </span>
                  <span className="flex-1 text-left">{opt.label}</span>
                  <span
                    className={`w-4 h-4 rounded-full border-2 flex items-center justify-center transition-colors ${
                      selected ? 'border-[#7B2D8E] bg-[#7B2D8E]' : 'border-gray-300 bg-white'
                    }`}
                    aria-hidden="true"
                  >
                    {selected && <Check className="w-2.5 h-2.5 text-white" strokeWidth={3} />}
                  </span>
                </button>
              )
            })}
          </div>
          <p className="text-center text-[11px] text-gray-400">
            Helps us pick an avatar you&apos;ll love. You can change it anytime.
          </p>
            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">
                Date of Birth <span className="text-gray-400 font-normal">(optional)</span>
              </label>
              <DatePicker
                value={formData.dateOfBirth}
                onChange={(v) => setFormData((prev) => ({ ...prev, dateOfBirth: v }))}
                placeholder="Select your birthday"
                ariaLabel="Date of birth"
              />
              <p className="mt-1 text-[11px] text-gray-400">
                So we can wish you a happy birthday
              </p>
            </div>
            </>
          )}

          <div className="flex items-center gap-3 pt-1">
            {step > 1 && <BackButton onClick={() => backTo((step - 1) as Step)} />}
            <AuthButton type="submit" disabled={step === 4 && !formData.gender} className="flex-1">
              Continue
            </AuthButton>
          </div>
        </form>
        )}

        {/* Consent: two optional choices, the legal links, the captcha, then Sign up,
            which records acceptance (the API stamps CURRENT_LEGAL_VERSION) and submits. */}
        {step === 5 && (
          <div className="space-y-3">
            <div className="divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
            <button
              type="button"
              onClick={() => setOptOutMarketing((v) => !v)}
              aria-pressed={optOutMarketing}
              className="w-full flex items-start gap-3 text-left px-4 py-3 hover:bg-[#7B2D8E]/5 transition-colors"
            >
              <span
                className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 transition-colors ${
                  optOutMarketing
                    ? 'bg-[#7B2D8E] border-[#7B2D8E]'
                    : 'bg-white border-gray-300'
                }`}
              >
                {optOutMarketing && (
                  <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />
                )}
              </span>
              <span className="text-[13px] text-gray-700 leading-snug">
                I would prefer not to receive marketing messages from
                Dermaspace
              </span>
            </button>

            <button
              type="button"
              onClick={() => setShareDataForMarketing((v) => !v)}
              aria-pressed={shareDataForMarketing}
              className="w-full flex items-start gap-3 text-left px-4 py-3 hover:bg-[#7B2D8E]/5 transition-colors"
            >
              <span
                className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center flex-shrink-0 transition-colors ${
                  shareDataForMarketing
                    ? 'bg-[#7B2D8E] border-[#7B2D8E]'
                    : 'bg-white border-gray-300'
                }`}
              >
                {shareDataForMarketing && (
                  <Check className="w-3.5 h-3.5 text-white" strokeWidth={3} />
                )}
              </span>
              <span className="text-[13px] text-gray-700 leading-snug">
                Share my registration data with Dermaspace&apos;s partners
                for marketing purposes.
              </span>
            </button>
            </div>

            {/* Plain-English terms copy with links to the canonical
                legal pages. */}
            <div className="space-y-1.5 text-[13px] text-gray-600 leading-normal">
              <p className="font-semibold text-gray-900">
                Dermaspace is a personalised service.
              </p>
              <p>
                By clicking on Sign up, you agree to Dermaspace&apos;s{' '}
                <Link
                  href="/terms"
                  target="_blank"
                  className="text-[#7B2D8E] font-medium hover:underline"
                >
                  Terms and Conditions of Use
                </Link>
                .
              </p>
              <p>
                By clicking on Sign up, you also agree to the Dermaspace{' '}
                <Link
                  href="/privacy"
                  target="_blank"
                  className="text-[#7B2D8E] font-medium hover:underline"
                >
                  Privacy Policy
                </Link>{' '}
                and{' '}
                <Link
                  href="/derma-ai-terms"
                  target="_blank"
                  className="text-[#7B2D8E] font-medium hover:underline"
                >
                  Derma AI Terms
                </Link>
                .
              </p>
              <p>We may occasionally send you service-based messages.</p>
            </div>

            <HCaptcha
              ref={captchaRef}
              onVerify={setCaptchaToken}
              onExpire={() => setCaptchaToken('')}
              onError={() => setCaptchaToken('')}
            />

            <div className="flex items-center gap-3">
              <BackButton onClick={() => backTo(4)} />
            <AuthButton
              type="button"
              onClick={(e) => {
                setLegalAccepted(true)
                handleSubmit(e as unknown as React.FormEvent, {
                  accepted: true,
                })
              }}
              disabled={isLoading || !captchaToken}
              busy={isLoading}
              className="flex-1 !text-base !font-bold"
            >
              {isLoading ? 'Creating your account…' : 'Sign up'}
            </AuthButton>
            </div>
          </div>
        )}
        </div>
        </div>
        {/* Sits outside the card — secondary navigation, not part of
            the sign-up action itself. */}
        <p className="mt-5 sm:mt-6 text-center text-sm text-gray-600">
          Already have an account?{' '}
          <Link
            href={
              explicitRedirect
                ? `/signin?redirect=${encodeURIComponent(explicitRedirect)}`
                : '/signin'
            }
            className="text-[#7B2D8E] font-medium hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
      </section>

      {/* The picture and headline follow the steps. */}
      <AuthPanel scene={STEPS[step - 1].scene}>
          <div key={STEPS[step - 1].logged}>
            {step <= 3 && (
              <>
                <h2 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight xl:text-5xl">
                  <AccentTitle plain="Welcome to a glow" accentText="that lasts." onDark />
                </h2>
                <p className="mt-3 max-w-md text-pretty text-base leading-relaxed text-white/85">
                  Create your account to unlock personalised treatments,
                  expert dermatologists, and a regimen that fits your
                  life.
                </p>
              </>
            )}
            {step === 4 && (
              <>
                <h2 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight xl:text-5xl">
                  <AccentTitle plain="Tell us" accentText="about you." onDark />
                </h2>
                <p className="mt-3 max-w-md text-pretty text-base leading-relaxed text-white/85">
                  A few quick details so our therapists can tailor your
                  visits — from skin type to the treatments you love.
                </p>
              </>
            )}
            {step === 5 && (
              <>
                <h2 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight xl:text-5xl">
                  <AccentTitle plain="Almost" accentText="there." onDark />
                </h2>
                <p className="mt-3 max-w-md text-pretty text-base leading-relaxed text-white/85">
                  A quick look at our terms, then tap Sign up — we&apos;ll
                  email you a code to confirm your account and you&apos;re
                  in.
                </p>
              </>
            )}
          </div>
      </AuthPanel>
    </main>
    </>
  )
}

export default function SignUpPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <SignUpForm />
    </Suspense>
  )
}
