'use client'

import { useState, useEffect, Suspense, useRef } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Eye, EyeOff, Mail, Lock, User, ArrowRight, ArrowLeft, Check, ChevronDown, Loader2 } from 'lucide-react'
import { InputOTP, InputOTPGroup, InputOTPSlot } from '@/components/ui/input-otp'
import { DatePicker } from '@/components/ui/date-picker'
import HCaptcha, { type HCaptchaRef } from '@/components/shared/hcaptcha'
import PageLoader from '@/components/shared/page-loader'
import PasswordStrengthMeter from '@/components/shared/password-strength-meter'
import Header from '@/components/layout/header'
import { XAuthButton } from '@/components/auth/x-auth-button'
import { resolvePostAuthRedirect, sanitizeSafeInternalPath } from '@/lib/auth-onboarding'
import { useCurrentLegalState } from '@/hooks/use-current-legal'
import { commitAuthenticatedUser } from '@/lib/auth-cache'
import type { SignupEventType, SignupStep } from '@/lib/signup-journey-helpers'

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
  // Three-step signup:
  //   1 = details (name / email / phone / DOB / password)
  //   2 = gender picker (avatar pool selector)
  //   3 = legal pack review (Derma AI / Privacy / Terms) — the user
  //       swipes through three summary cards and taps "I accept" to
  //       fire the actual /api/auth/signup call. Captcha lives here
  //       too, since it's the last thing before submission.
  const [step, setStep] = useState<1 | 2 | 3>(1)
  const { legalState } = useCurrentLegalState()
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
    step: 1 as 1 | 2 | 3,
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

  useEffect(() => {
    let cancelled = false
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
        : s.step === 3
          ? 'terms'
          : s.step === 2
            ? 'gender'
            : 'details'
      trackSignupEvent(
        { step: currentStep, eventType: 'abandoned' },
        { beacon: true },
      )
    }

    window.addEventListener('pagehide', handleLeave)
    return () => {
      window.removeEventListener('pagehide', handleLeave)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCheckingAuth, showToast])

  if (isCheckingAuth) {
    return <PageLoader />
  }

  if (showToast) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-white">
        <div className="flex flex-col items-center">
          <div className="flex items-center gap-3 px-6 py-4 bg-white rounded-2xl shadow-lg border border-[#7B2D8E]/20 mb-4">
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

  // Step 1 -> Step 2 transition. Validates the details form and
  // surfaces errors without firing the network request.
  const handleContinue = (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!formData.firstName.trim() || !formData.lastName.trim()) {
      const msg = 'Please enter your first and last name.'
      setError(msg)
      trackSignupEvent({
        step: 'details',
        eventType: 'validation_error',
        errorCode: 'missing_name',
        errorMessage: msg,
        metadata: { field: 'name' },
      })
      return
    }

    if (!formData.email.trim()) {
      const msg = 'Please enter your email.'
      setError(msg)
      trackSignupEvent({
        step: 'details',
        eventType: 'validation_error',
        errorCode: 'missing_email',
        errorMessage: msg,
        metadata: { field: 'email' },
      })
      return
    }

    if (formData.password.length < 8) {
      const msg = 'Password must be at least 8 characters'
      setError(msg)
      trackSignupEvent({
        step: 'details',
        eventType: 'validation_error',
        errorCode: 'password_too_short',
        errorMessage: msg,
        metadata: { field: 'password' },
      })
      return
    }

    if (formData.password !== formData.confirmPassword) {
      const msg = 'Passwords do not match'
      setError(msg)
      trackSignupEvent({
        step: 'details',
        eventType: 'validation_error',
        errorCode: 'password_mismatch',
        errorMessage: msg,
        metadata: { field: 'confirmPassword' },
      })
      return
    }

    trackSignupEvent({
      step: 'gender',
      eventType: 'step_completed',
      metadata: {
        fromStep: 'details',
        toStep: 'gender',
        countryCode: selectedCountry.code,
        hasPhone: Boolean(formData.phone.trim()),
        hasDob: Boolean(formData.dateOfBirth),
      },
    })
    setStep(2)
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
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
          acceptedLegalVersion: legalState.acceptanceVersion,
          attemptId: getAttemptId(),
        })
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Something went wrong')
        setCaptchaToken('')
        captchaRef.current?.reset()
        return
      }

      setSuccess(true)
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
        <div className="min-h-screen bg-white flex items-center justify-center p-4">
          <div className="max-w-md w-full text-center">
            <Link href="/" className="inline-block mb-6" aria-label="Dermaspace home">
              <img
                src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Dermaspace-9.png-EdcQ7u5ESh5sPzpgMsL9Sep8NnY0iu.webp"
                alt="Dermaspace"
                className="h-9 w-auto mx-auto"
              />
            </Link>
            <div className="w-16 h-16 rounded-full bg-[#7B2D8E]/10 flex items-center justify-center mx-auto mb-6">
              <Check className="w-8 h-8 text-[#7B2D8E]" strokeWidth={2.5} />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-3">Email verified</h1>
            <p className="text-gray-600 mb-8">
              <strong>{formData.email}</strong> has been confirmed. Your account is ready.
            </p>
            <a
              href={verifiedTarget}
              className="w-full py-3 bg-[#7B2D8E] text-white text-sm font-semibold rounded-xl hover:bg-[#5A1D6A] transition-colors flex items-center justify-center gap-2"
            >
              Continue to dashboard
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </div>
      )
    }

    return (
      <div className="min-h-screen bg-white flex items-center justify-center p-4">
        <div className="max-w-md w-full">
          <div className="text-center">
            <Link href="/" className="inline-block mb-6" aria-label="Dermaspace home">
              <img
                src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Dermaspace-9.png-EdcQ7u5ESh5sPzpgMsL9Sep8NnY0iu.webp"
                alt="Dermaspace"
                className="h-9 w-auto mx-auto"
              />
            </Link>
            <div className="w-16 h-16 rounded-full bg-[#7B2D8E]/10 flex items-center justify-center mx-auto mb-6">
              <Mail className="w-8 h-8 text-[#7B2D8E]" />
            </div>
            <h1 className="text-2xl font-bold text-gray-900 mb-3">Enter your code</h1>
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
                    className="h-12 w-11 rounded-xl border-gray-200 text-lg font-semibold first:rounded-l-xl last:rounded-r-xl data-[active=true]:border-[#7B2D8E] data-[active=true]:ring-[#7B2D8E]/20"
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

            <button
              type="submit"
              disabled={otpVerifying || otp.length !== 6}
              className="mt-6 w-full py-3 bg-[#7B2D8E] text-white text-sm font-semibold rounded-xl hover:bg-[#5A1D6A] transition-colors disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {otpVerifying ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Verifying…
                </>
              ) : (
                <>
                  Verify and continue
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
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
                setSuccess(false)
                setOtp('')
                setOtpError('')
                setResendNotice('')
                setStep(1)
              }}
              className="underline hover:text-gray-700"
            >
              Go back
            </button>
          </p>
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
    <main className="min-h-screen lg:min-h-[calc(100vh-68px)] bg-white lg:grid lg:grid-cols-2">
      <section className="flex flex-col items-center sm:bg-gradient-to-b sm:from-[#F7F1F9] sm:via-white sm:to-white lg:bg-white lg:bg-none px-4 pt-8 pb-16 sm:pt-16 sm:pb-24 lg:px-12 lg:py-16 lg:justify-center">
      <div className="w-full max-w-sm">
        {/* Inline logo — only on mobile/tablet. Desktop already has
            the full marketing header above. */}
        <Link
          href="/"
          className="flex justify-center mb-5 sm:mb-6 lg:hidden"
          aria-label="Dermaspace home"
        >
          <img
            src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Dermaspace-9.png-EdcQ7u5ESh5sPzpgMsL9Sep8NnY0iu.webp"
            alt="Dermaspace"
            className="h-8 w-auto"
          />
        </Link>

        <div className="sm:bg-white sm:border sm:border-gray-200/80 sm:rounded-2xl sm:p-8 sm:shadow-[0_1px_2px_rgba(0,0,0,0.04),0_8px_24px_-12px_rgba(123,45,142,0.15)]">
        {/* Step progress — quiet dots that signal there's a short
            journey without feeling like a big multi-step checkout.
            The active dot stretches; completed steps fill solid;
            upcoming steps stay light gray. */}
        <div
          className="flex items-center justify-center gap-1.5 mb-4"
          role="progressbar"
          aria-valuenow={step}
          aria-valuemin={1}
          aria-valuemax={3}
          aria-label={`Step ${step} of 3`}
        >
          {[1, 2, 3].map((s) => (
            <span
              key={s}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                step === s
                  ? 'w-6 bg-[#7B2D8E]'
                  : step > s
                    ? 'w-1.5 bg-[#7B2D8E]'
                    : 'w-1.5 bg-gray-200'
              }`}
            />
          ))}
        </div>

        <div className="text-center mb-6">
          {step === 1 && (
            <>
              <h1 className="text-[22px] sm:text-2xl font-bold text-gray-900 tracking-tight">
                Create your account
              </h1>
              <p className="mt-1.5 text-sm text-gray-600 leading-relaxed">
                A few details and you&apos;re in. We&apos;ll sort the rest.
              </p>
            </>
          )}
          {step === 2 && (
            <>
              <h1 className="text-[22px] sm:text-2xl font-bold text-gray-900 tracking-tight">
                One quick thing
              </h1>
              <p className="mt-1.5 text-sm text-gray-600 leading-relaxed">
                Pick what fits so we can personalize your experience.
              </p>
            </>
          )}
          {step === 3 && (
            <>
              <h1 className="text-[22px] sm:text-2xl font-bold text-gray-900 tracking-tight">
                Terms &amp; Conditions
              </h1>
              <p className="mt-1.5 text-sm text-gray-600 leading-relaxed">
                A quick look at the ground rules, then tap Sign up to
                create your account.
              </p>
            </>
          )}
        </div>

        {error && (
          <div className="mb-6 p-4 bg-[#7B2D8E]/5 border border-[#7B2D8E]/20 rounded-xl text-sm text-[#7B2D8E]">
            {error}
          </div>
        )}

        {/* Social options up top — fastest path for most users. The
            email/password form sits below the "or with email" divider
            as the explicit, fill-out-the-details fallback. Only shown
            on step 1 so the gender step is distraction-free. */}
        {step === 1 && (
        <>
        <div className="space-y-3">
          <a
            href={
              explicitRedirect
                ? `/api/auth/google?redirect=${encodeURIComponent(explicitRedirect)}`
                : '/api/auth/google'
            }
            onClick={() => {
              socialRedirectingRef.current = true
              trackSignupEvent(
                { step: 'social', eventType: 'social_started', metadata: { provider: 'Google' } },
                { beacon: true },
              )
            }}
            className="w-full py-3 px-4 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center justify-center gap-3"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Sign up with Google
          </a>

          {/* Sign up with X — opens X OAuth 2.0 PKCE popup via /api/auth/x. */}
          <div
            onClick={() => {
              trackSignupEvent({
                step: 'social',
                eventType: 'social_started',
                metadata: { provider: 'X' },
              })
            }}
          >
            <XAuthButton
              mode="signup"
              redirectTo={explicitRedirect || undefined}
              onError={(msg) => {
                setError(msg)
                trackSignupEvent({
                  step: 'social',
                  eventType: 'validation_error',
                  errorCode: 'x_oauth_error',
                  errorMessage: msg,
                  metadata: { provider: 'X' },
                })
              }}
            />
          </div>

          {/* Sign up with Microsoft — same OAuth flow as Google/X,
              handled by /api/auth/microsoft → /api/auth/microsoft/callback. */}
          <a
            href={
              explicitRedirect
                ? `/api/auth/microsoft?redirect=${encodeURIComponent(explicitRedirect)}`
                : '/api/auth/microsoft'
            }
            onClick={() => {
              socialRedirectingRef.current = true
              trackSignupEvent(
                { step: 'social', eventType: 'social_started', metadata: { provider: 'Microsoft' } },
                { beacon: true },
              )
            }}
            className="w-full py-3 px-4 bg-white border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center justify-center gap-3"
          >
            <svg className="w-5 h-5" viewBox="0 0 23 23" aria-hidden="true">
              <path fill="#F25022" d="M1 1h10v10H1z" />
              <path fill="#7FBA00" d="M12 1h10v10H12z" />
              <path fill="#00A4EF" d="M1 12h10v10H1z" />
              <path fill="#FFB900" d="M12 12h10v10H12z" />
            </svg>
            Sign up with Microsoft
          </a>
        </div>

        <div className="relative my-6">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-gray-200" />
          </div>
          <div className="relative flex justify-center text-sm">
            <span className="px-4 bg-white text-gray-500">or with email</span>
          </div>
        </div>
        </>
        )}

        {step === 1 && (
        <form onSubmit={handleContinue} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">First Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    required
                    value={formData.firstName}
                    onChange={(e) => setFormData(prev => ({ ...prev, firstName: e.target.value }))}
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E]"
                    placeholder="First name"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1.5">Last Name</label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <input
                    type="text"
                    required
                    value={formData.lastName}
                    onChange={(e) => setFormData(prev => ({ ...prev, lastName: e.target.value }))}
                    className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E]"
                    placeholder="Last name"
                  />
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">Email</label>
              <div className="relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                  className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E]"
                  placeholder="you@email.com"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">Phone Number</label>
              <div className="flex gap-2">
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setShowCountryDropdown(!showCountryDropdown)}
                    className="flex items-center gap-2 px-3 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E] bg-white hover:bg-gray-50 transition-colors min-w-[110px]"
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
                      <div className="absolute top-full left-0 mt-1 w-64 bg-white border border-gray-200 rounded-xl shadow-xl z-20 max-h-64 overflow-y-auto">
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
                    type="tel"
                    value={formData.phone}
                    onChange={(e) => setFormData(prev => ({ ...prev, phone: e.target.value.replace(/\D/g, '') }))}
                    className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E]"
                    placeholder="Phone number"
                  />
                </div>
              </div>
            </div>

            {/* Date of birth — powered by our branded <DatePicker> so users
                get Dermaspace-purple styling instead of the browser's default
                date picker, and a year dropdown that makes picking a DOB
                from decades ago effortless. */}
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

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={formData.password}
                  onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                  className="w-full pl-10 pr-12 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E]"
                  placeholder="Min. 8 characters"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
              {/* Live password strength meter — shows the same score
                  the server enforces, with crossed-off requirements
                  ticking green as the user types. We feed personal
                  terms (their own first/last name + email local part)
                  so we can flag passwords like "Mill1234" or
                  "millfasanmi" before the server has to reject them. */}
              <PasswordStrengthMeter
                password={formData.password}
                personalTerms={[
                  formData.firstName,
                  formData.lastName,
                  String(formData.email || '').split('@')[0],
                ]}
                className="mt-3"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-gray-700 mb-1.5">Confirm Password</label>
              <div className="relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={formData.confirmPassword}
                  onChange={(e) => setFormData(prev => ({ ...prev, confirmPassword: e.target.value }))}
                  className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E]"
                  placeholder="Confirm password"
                />
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-3 bg-[#7B2D8E] text-white text-sm font-semibold rounded-xl hover:bg-[#5A1D6A] transition-colors flex items-center justify-center gap-2"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>
        )}

        {/* Step 2 — gender picker. Large, tactile, photo-first tap
            targets so the choice feels like onboarding, not a form
            field. Submitting this step advances to step 3 (legal
            review) — the actual /api/auth/signup call only fires
            after the user accepts the legal pack there. */}
        {step === 2 && (
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setError('')
            if (formData.gender !== 'male' && formData.gender !== 'female') {
              const msg = 'Please select your gender so we can personalize your profile.'
              setError(msg)
              trackSignupEvent({
                step: 'gender',
                eventType: 'validation_error',
                errorCode: 'missing_gender',
                errorMessage: msg,
              })
              return
            }
            trackSignupEvent({
              step: 'terms',
              eventType: 'step_completed',
              metadata: { fromStep: 'gender', toStep: 'terms' },
            })
            setStep(3)
            if (typeof window !== 'undefined') {
              window.scrollTo({ top: 0, behavior: 'smooth' })
            }
          }}
          className="space-y-5"
        >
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
                      ? 'border-[#7B2D8E] bg-[#7B2D8E]/5 text-[#7B2D8E] shadow-[0_0_0_3px_rgba(123,45,142,0.08)]'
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

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => {
                trackSignupEvent({
                  step: 'details',
                  eventType: 'step_back',
                  metadata: { fromStep: 'gender', toStep: 'details' },
                })
                setError('')
                setStep(1)
              }}
              className="px-4 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
            <button
              type="submit"
              disabled={!formData.gender}
              className="flex-1 py-3 bg-[#7B2D8E] text-white text-sm font-semibold rounded-xl hover:bg-[#5A1D6A] transition-colors disabled:opacity-50 flex items-center justify-center gap-1.5"
            >
              Continue
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </form>
        )}

        {/* Step 3 — Terms & Conditions (Spotify-style).
            A clean, scannable consent screen: two optional
            marketing-preference cards, plain-English terms copy with
            links to the canonical legal pages, the captcha, then one
            big "Sign up" button. Tapping it both records legal
            acceptance (the signup API stamps CURRENT_LEGAL_VERSION
            onto the new user row) and fires the submit. */}
        {step === 3 && (
          <div className="space-y-5">
            {/* Marketing preference cards */}
            <button
              type="button"
              onClick={() => setOptOutMarketing((v) => !v)}
              aria-pressed={optOutMarketing}
              className="w-full flex items-start gap-3 text-left px-4 py-3.5 rounded-xl bg-gray-50 border border-gray-200 hover:border-[#7B2D8E]/40 transition-colors"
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
              className="w-full flex items-start gap-3 text-left px-4 py-3.5 rounded-xl bg-gray-50 border border-gray-200 hover:border-[#7B2D8E]/40 transition-colors"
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

            {/* Plain-English terms copy with links to the canonical
                legal pages. */}
            <div className="space-y-3 text-[13px] text-gray-600 leading-relaxed pt-1">
              <p className="font-semibold text-gray-900">
                Dermaspace is a personalised service.
              </p>
              <p>
                By clicking on Sign up, you agree to Dermaspace&apos;s{' '}
                <Link
                  href="/terms"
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
                  className="text-[#7B2D8E] font-medium hover:underline"
                >
                  Privacy Policy
                </Link>{' '}
                and{' '}
                <Link
                  href="/derma-ai-terms"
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

            <button
              type="button"
              onClick={(e) => {
                setLegalAccepted(true)
                handleSubmit(e as unknown as React.FormEvent, {
                  accepted: true,
                })
              }}
              disabled={isLoading || !captchaToken}
              className="w-full py-3.5 bg-[#7B2D8E] text-white text-base font-bold rounded-full hover:bg-[#5A1D6A] transition-colors disabled:opacity-50"
            >
              {isLoading ? 'Creating your account…' : 'Sign up'}
            </button>

            <button
              type="button"
              onClick={() => {
                trackSignupEvent({
                  step: 'gender',
                  eventType: 'step_back',
                  metadata: { fromStep: 'terms', toStep: 'gender' },
                })
                setError('')
                setStep(2)
              }}
              className="w-full px-4 py-3 border border-gray-200 rounded-xl text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors flex items-center justify-center gap-1.5"
            >
              <ArrowLeft className="w-4 h-4" />
              Back
            </button>
          </div>
        )}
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

      {/* Desktop-only brand panel — step-aware. Each signup step
          swaps in a different editorial image + headline so the
          right column feels like an animated companion to the form
          on the left, not just a static decoration. The whole panel
          is hidden below `lg:` so the existing mobile flow is
          untouched. Animation is pure CSS via the `key` prop on the
          inner div so React remounts and the fade-in keyframe
          replays on every step change. */}
      <aside className="hidden lg:flex relative overflow-hidden">
        {/* Layered background — a brand-purple wash on top of the
            step's hero image. Image and overlay re-key on `step`
            so the cross-fade transition fires when the user
            advances. */}
        <div
          key={`bg-${step}`}
          className="absolute inset-0 bg-cover bg-center auth-panel-fade"
          style={{
            backgroundImage:
              step === 1
                ? "url('/images/hero-1.jpg')"
                : step === 2
                  ? "url('/images/hero-3.jpg')"
                  : "url('/images/hero-4.jpg')",
          }}
          aria-hidden="true"
        />
        <div
          className="absolute inset-0 bg-gradient-to-br from-[#7B2D8E]/85 via-[#5A1D6A]/80 to-[#3F1349]/95"
          aria-hidden="true"
        />

        {/* Floating brand orbs — soft animated decoration so the
            panel never feels static. CSS `animate-float-slow` is
            defined inline below in globals.css. */}
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-white/10 blur-3xl auth-panel-float" aria-hidden="true" />
        <div className="pointer-events-none absolute bottom-12 left-12 h-48 w-48 rounded-full bg-white/8 blur-3xl auth-panel-float-delayed" aria-hidden="true" />

        <div className="relative z-10 flex flex-1 flex-col justify-between p-12 text-white">
          <div className="flex items-center gap-2.5">
            <div className="h-2 w-2 rounded-full bg-white" />
            <span className="text-xs font-semibold uppercase tracking-[0.2em] text-white/80">
              Dermaspace
            </span>
          </div>

          {/* Step copy — re-keyed on `step` so each headline fades
              in from below, mirroring the way Linear / Vercel
              animate auth-flow side panels. */}
          <div key={`copy-${step}`} className="max-w-md auth-panel-fade-up">
            {step === 1 && (
              <>
                <h2 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight xl:text-5xl">
                  Welcome to a glow that lasts.
                </h2>
                <p className="mt-4 text-pretty text-base leading-relaxed text-white/85">
                  Create your account to unlock personalised treatments,
                  expert dermatologists, and a regimen that fits your
                  life.
                </p>
              </>
            )}
            {step === 2 && (
              <>
                <h2 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight xl:text-5xl">
                  Tell us about you.
                </h2>
                <p className="mt-4 text-pretty text-base leading-relaxed text-white/85">
                  A few quick details so our therapists can tailor your
                  visits — from skin type to the treatments you love.
                </p>
              </>
            )}
            {step === 3 && (
              <>
                <h2 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight xl:text-5xl">
                  Almost there.
                </h2>
                <p className="mt-4 text-pretty text-base leading-relaxed text-white/85">
                  A quick look at our terms, then tap Sign up — we&apos;ll
                  email you a code to confirm your account and you&apos;re
                  in.
                </p>
              </>
            )}
          </div>

          <div>
            {/* Step progress pills — visual sibling to the form's
                stepper on the left. Stays in sync with `step`. */}
            <div className="mb-5 flex items-center gap-1.5">
              {[1, 2, 3].map((s) => (
                <span
                  key={s}
                  className={`h-1.5 rounded-full transition-all duration-500 ${
                    s === step
                      ? 'w-10 bg-white'
                      : s < step
                        ? 'w-6 bg-white/70'
                        : 'w-6 bg-white/25'
                  }`}
                />
              ))}
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                <p className="text-2xl font-bold leading-none">12k+</p>
                <p className="mt-1.5 text-xs text-white/70">Treatments</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                <p className="text-2xl font-bold leading-none">4.9</p>
                <p className="mt-1.5 text-xs text-white/70">Avg rating</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                <p className="text-2xl font-bold leading-none">24/7</p>
                <p className="mt-1.5 text-xs text-white/70">Derma AI</p>
              </div>
            </div>
          </div>
        </div>
      </aside>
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
