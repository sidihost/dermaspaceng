'use client'

import { useState, useEffect, Suspense, useRef } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Eye, EyeOff, Mail, Lock, Check, Fingerprint, ArrowLeft } from 'lucide-react'
import HCaptcha, { type HCaptchaRef } from '@/components/shared/hcaptcha'
import { startAuthentication } from '@simplewebauthn/browser'
import PageLoader from '@/components/shared/page-loader'
import Header from '@/components/layout/header'
import { AuthMethods } from '@/components/auth/auth-methods'
import {
  AccentTitle,
  AuthBand,
  AuthButton,
  AuthHeading,
  AuthPanel,
  AuthTopBar,
} from '@/components/auth/auth-shell'
import { AuthWelcome, useAuthShow } from '@/components/auth/auth-welcome'
import { useAuthStep } from '@/components/auth/use-auth-step'
import { resolvePostAuthRedirect, sanitizeSafeInternalPath } from '@/lib/auth-onboarding'
import { withStaySignedInPrompt } from '@/lib/stay-signed-in'
import { clearCachedUser, commitAuthenticatedUser, getCookieAuthUid } from '@/lib/auth-cache'
import { buildAppealHref, normalizePrefillEmail } from '@/lib/suspension-appeal-constants'

const SIGNIN_BOUNCE_KEY = 'ds.signinAutoRedirect'
const SIGNIN_BOUNCE_WINDOW_MS = 4000

const SIGNIN_PANEL = {
  scene: 'signIn',
  plain: 'Welcome',
  accentText: 'back.',
  line: 'Your bookings, gift cards and skin advice are right where you left them.',
} as const

function getRedirectSubtitle(target: string): string {
  if (target === '/complete-profile') return 'Redirecting to finish your profile...'
  if (target.startsWith('/admin')) return 'Redirecting to admin console...'
  if (target.startsWith('/staff')) return 'Redirecting to staff portal...'
  return 'Redirecting to your account...'
}

function SignInForm() {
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
  const [appealToken, setAppealToken] = useState('')
  const [suspendedEmail, setSuspendedEmail] = useState('')
  const [showToast, setShowToast] = useState(false)
  const [toastSubtitle, setToastSubtitle] = useState('Redirecting to your account...')
  const [isCheckingAuth, setIsCheckingAuth] = useState(true)
  const [passkeyLoading, setPasskeyLoading] = useState(false)
  const [showNoPasskeyModal, setShowNoPasskeyModal] = useState(false)

  // Two screens: every way in, then email and password.
  const [withEmail, setWithEmail] = useState(false)
  const show = useAuthShow('signin', !withEmail && !isCheckingAuth)
  useAuthStep(withEmail ? 1 : 0, (to) => {
    setError('')
    setWithEmail(to === 1)
  })

  const [formData, setFormData] = useState({
    email: '',
    password: ''
  })

  // OAuth callbacks (Google / X) bounce the user back to /signin with
  // ?error=<code>. We map the codes we know about to friendly copy so
  // the user actually sees what went wrong instead of a silent return
  // to the empty form. Anything else falls through to a generic
  // "could not sign you in" message — better than nothing.
  //
  // For `token_exchange_failed` we also append the upstream X error
  // (e.g. `invalid_client`, `invalid_grant`) when the callback was
  // able to parse it — that's the difference between "something broke"
  // and "your X app's redirect URL doesn't match", and it makes
  // diagnosing config problems possible without server logs.
  useEffect(() => {
    const code = searchParams.get('error')
    if (!code) return
    const reason = searchParams.get('reason')
    const detail = searchParams.get('detail')
    const map: Record<string, string> = {
      x_auth_failed: "X declined the sign-in. Please try again.",
      x_cancelled: "You cancelled the X sign-in. Pick a method to continue.",
      x_not_configured: "X sign-in isn't configured yet — please use email or Google.",
      google_auth_failed: "Google declined the sign-in. Please try again.",
      google_not_configured:
        "Google sign-in isn't configured yet — please use email or another method.",
      microsoft_auth_failed: "Microsoft declined the sign-in. Please try again.",
      microsoft_not_configured:
        "Microsoft sign-in isn't configured yet — please use email or Google.",
      no_code: "The provider didn't return a sign-in code. Please try again.",
      state_mismatch: "Your sign-in session expired. Please try again.",
      token_exchange_failed:
        "Couldn't complete sign-in. Please try again, or use a different method.",
      user_info_failed: "Couldn't read your profile. Please try again.",
      account_suspended: 'This account has been suspended. Please contact support.',
      auth_failed: "Sign-in failed. Please try again.",
    }
    let msg = map[code] || 'Sign-in failed. Please try again.'
    if (code === 'token_exchange_failed' && (reason || detail)) {
      const xMsg = [reason, detail].filter(Boolean).join(': ')
      msg += ` (X said: ${xMsg})`
    }
    if (code === 'account_suspended') {
      const tokenParam = searchParams.get('appeal_token')
      const emailParam = searchParams.get('email')
      if (tokenParam) setAppealToken(tokenParam)
      if (emailParam) setSuspendedEmail(emailParam)
    }
    setError(msg)
  }, [searchParams])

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

            // Circuit breaker: if we just auto-redirected to this exact target
            // within the last few seconds and got bounced back to /signin (e.g.
            // a destination route denied access), stop infinite-looping and let
            // the user navigate or sign in cleanly.
            try {
              const rawBounce = window.sessionStorage.getItem(SIGNIN_BOUNCE_KEY)
              if (rawBounce) {
                const parsed = JSON.parse(rawBounce) as { target?: string; at?: number }
                if (
                  parsed.target === target &&
                  typeof parsed.at === 'number' &&
                  Date.now() - parsed.at < SIGNIN_BOUNCE_WINDOW_MS
                ) {
                  window.sessionStorage.removeItem(SIGNIN_BOUNCE_KEY)
                  const fallbackTarget = resolvePostAuthRedirect(null, data.user)
                  if (fallbackTarget !== target) {
                    setToastSubtitle(getRedirectSubtitle(fallbackTarget))
                    setShowToast(true)
                    setIsCheckingAuth(false)
                    setTimeout(() => {
                      window.location.replace(fallbackTarget)
                    }, 400)
                    return
                  }
                  setIsCheckingAuth(false)
                  return
                }
              }
              window.sessionStorage.setItem(
                SIGNIN_BOUNCE_KEY,
                JSON.stringify({ target, at: Date.now() }),
              )
            } catch {
              /* sessionStorage unavailable */
            }

            setToastSubtitle(getRedirectSubtitle(target))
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
              <p className="text-sm text-gray-500">{toastSubtitle}</p>
            </div>
          </div>
          <div className="w-8 h-8 border-2 border-[#7B2D8E] border-t-transparent rounded-full animate-spin" />
        </div>
      </div>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setAppealToken('')
    setSuspendedEmail('')

    if (!captchaToken) {
      setError('Please complete the captcha')
      return
    }

    setIsLoading(true)
    let navigating = false

    try {
      const res = await fetch('/api/auth/signin', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          captchaToken
        })
      })

      const data = await res.json()

      if (!res.ok) {
        if (typeof data.appealToken === 'string' && data.appealToken) {
          setAppealToken(data.appealToken)
        }
        if (typeof data.suspendedEmail === 'string' && data.suspendedEmail) {
          setSuspendedEmail(data.suspendedEmail)
        }
        setError(data.error || 'Invalid email or password')
        // Reset captcha so user can try again
        setCaptchaToken('')
        captchaRef.current?.reset()
        return
      }

      // Check if 2FA is required - redirect to 2FA page
      if (data.requires2FA) {
        clearCachedUser()
        const params = new URLSearchParams({
          token: data.partialToken,
        })
        if (explicitRedirect) {
          params.set('redirect', explicitRedirect)
        }
        navigating = true
        window.location.replace(`/signin/2fa?${params.toString()}`)
        return
      }

      try {
        window.sessionStorage.removeItem(SIGNIN_BOUNCE_KEY)
      } catch {
        /* ignore */
      }
      commitAuthenticatedUser(data.user)
      navigating = true
      // Use window.location.replace for a full page navigation so SSR RootLayout
      // re-hydrates with the newly set session cookies and Back doesn't revisit /signin.
      window.location.replace(
        withStaySignedInPrompt(resolvePostAuthRedirect(explicitRedirect || null, data.user)),
      )
    } catch {
      setError('Something went wrong. Please try again.')
      // Reset captcha on error
      setCaptchaToken('')
      captchaRef.current?.reset()
    } finally {
      if (!navigating) {
        setIsLoading(false)
      }
    }
  }

  const handlePasskeySignIn = async () => {
    setPasskeyLoading(true)
    setError('')
    let navigating = false

    try {
      // Get authentication options - email is optional for passkey auth
      const optionsRes = await fetch('/api/auth/passkey/authenticate/options', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: formData.email || undefined })
      })

      if (!optionsRes.ok) {
        const data = await optionsRes.json()
        // Show friendly modal instead of error if no passkeys found
        if (data.error?.includes('No passkeys') || optionsRes.status === 404) {
          setShowNoPasskeyModal(true)
          return
        }
        throw new Error(data.error || 'Authentication failed')
      }

      const options = await optionsRes.json()
      const { challengeId, ...authOptions } = options

      const credential = await startAuthentication({ optionsJSON: authOptions })

      // Verify authentication
      const verifyRes = await fetch('/api/auth/passkey/authenticate/verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: formData.email || undefined, credential, challengeId })
      })

      const verifyData = await verifyRes.json()

      if (!verifyRes.ok) {
        if (typeof verifyData.appealToken === 'string' && verifyData.appealToken) {
          setAppealToken(verifyData.appealToken)
        }
        if (typeof verifyData.suspendedEmail === 'string' && verifyData.suspendedEmail) {
          setSuspendedEmail(verifyData.suspendedEmail)
        }
        throw new Error(verifyData.error || 'Authentication failed')
      }

      // Check if 2FA is required - redirect to 2FA page
      if (verifyData.requires2FA) {
        clearCachedUser()
        const params = new URLSearchParams({
          token: verifyData.partialToken,
        })
        if (explicitRedirect) {
          params.set('redirect', explicitRedirect)
        }
        navigating = true
        window.location.replace(`/signin/2fa?${params.toString()}`)
        return
      }

      try {
        window.sessionStorage.removeItem(SIGNIN_BOUNCE_KEY)
      } catch {
        /* ignore */
      }
      commitAuthenticatedUser(verifyData.user)
      navigating = true
      window.location.replace(
        withStaySignedInPrompt(
          resolvePostAuthRedirect(explicitRedirect || null, verifyData.user),
        ),
      )
    } catch (err) {
      // Convert technical WebAuthn errors to user-friendly messages
      const errorMessage = err instanceof Error ? err.message : 'Passkey authentication failed'

      if (errorMessage.includes('timed out') || errorMessage.includes('not allowed')) {
        setError('Passkey authentication was cancelled or timed out. Please try again.')
      } else if (errorMessage.includes('not supported')) {
        setError('Passkeys are not supported on this device or browser.')
      } else if (errorMessage.includes('SecurityError')) {
        setError('Security error occurred. Please make sure you are using a secure connection.')
      } else if (errorMessage.includes('NotFoundError') || errorMessage.includes('No passkeys')) {
        setShowNoPasskeyModal(true)
      } else if (errorMessage.includes('Domain mismatch') || errorMessage.includes('rpID') || errorMessage.includes('origin')) {
        setError('This passkey was created on a different domain. Please sign in with your password.')
      } else {
        setError(errorMessage || 'Unable to sign in with passkey. Please try using your password instead.')
      }
    } finally {
      if (!navigating) {
        setPasskeyLoading(false)
      }
    }
  }

  const urlIsSuspended = searchParams.get('error') === 'account_suspended'
  const effectiveAppealToken =
    appealToken || (urlIsSuspended ? searchParams.get('appeal_token') || '' : '')
  const effectiveSuspendedEmail =
    suspendedEmail ||
    (urlIsSuspended ? normalizePrefillEmail(searchParams.get('email')) : '') ||
    normalizePrefillEmail(formData.email)
  const appealHref = buildAppealHref({
    token: effectiveAppealToken,
    email: effectiveSuspendedEmail,
  })

  const signupHref = explicitRedirect
    ? `/signup?redirect=${encodeURIComponent(explicitRedirect)}`
    : '/signup'

  const errorBox = error && (
    <div role="alert" className="rounded-xl border border-[#7B2D8E]/20 bg-[#7B2D8E]/5 p-3.5 text-sm text-[#7B2D8E]">
      <p>{error}</p>
      {/suspended/i.test(error) && (
        <Link
          href={appealHref}
          className="mt-2 inline-block text-xs font-semibold text-[#7B2D8E] underline underline-offset-2 hover:text-[#5A1D6A]"
        >
          Submit an account appeal
        </Link>
      )}
    </div>
  )

  return (
    <>
    {/* Marketing header — desktop only on auth pages. Mobile keeps
        the clean full-bleed form layout (no chrome competing with
        the keyboard). On desktop we want users to see the same
        nav / brand context they'd see anywhere else on the site. */}
    <div className="hidden lg:block">
      <Header />
    </div>
    <main className="min-h-svh overflow-x-clip bg-white lg:grid lg:min-h-[calc(100vh-116px)] lg:grid-cols-2">
      {!withEmail && (
        <AuthWelcome
          plain="Good to see"
          accentText="you again."
          line="Pick how you'd like to sign in."
          show={show}
          other={{ question: 'New here?', label: 'Sign up', href: signupHref }}
          error={errorBox}
          onUseEmail={() => {
            setError('')
            window.history.pushState({ ...window.history.state, dsStep: 1 }, '')
            setWithEmail(true)
          }}
        >
          <AuthMethods
            mode="signin"
            redirectTo={explicitRedirect || undefined}
            onError={setError}
            onSuspended={({ appealToken: tok, email: mail }) => {
              if (tok) setAppealToken(tok)
              if (mail) setSuspendedEmail(mail)
            }}
            passkey={{ loading: passkeyLoading, onClick: handlePasskeySignIn }}
          />
        </AuthWelcome>
      )}

      {withEmail && (
      <section className="mx-auto w-full max-w-[600px] px-5 pb-6 pt-4 sm:pt-6 lg:flex lg:max-w-[488px] lg:flex-col lg:justify-center lg:py-6">
        <AuthTopBar href={signupHref} label="Sign up" />
        <AuthBand scene="signIn" plain="Sign in" accentText="with email" />
        <div className="ds-step mt-5 lg:mt-0">
        <AuthHeading className="mb-6 hidden text-4xl text-gray-900 lg:block">
          <AccentTitle plain="Sign in" accentText="with email" />
        </AuthHeading>

        {errorBox && <div className="mb-4">{errorBox}</div>}

        <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="signin-id" className="block text-xs font-medium text-gray-700 mb-1.5">Email or Username</label>
              <div className="group relative">
                <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 transition-colors group-focus-within:text-[#7B2D8E]" />
                <input
                  id="signin-id"
                  type="text"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData(prev => ({ ...prev, email: e.target.value }))}
                  autoComplete="username"
                  autoCapitalize="none"
                  className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E]"
                  placeholder="you@email.com or username"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="signin-password" className="block text-xs font-medium text-gray-700">Password</label>
                <Link href="/forgot-password" className="text-xs text-[#7B2D8E] hover:underline">
                  Forgot password?
                </Link>
              </div>
              <div className="group relative">
                <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400 transition-colors group-focus-within:text-[#7B2D8E]" />
                <input
                  id="signin-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  value={formData.password}
                  onChange={(e) => setFormData(prev => ({ ...prev, password: e.target.value }))}
                  autoComplete="current-password"
                  className="w-full pl-10 pr-12 py-3 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 focus:border-[#7B2D8E]"
                  placeholder="Enter your password"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-gray-400 hover:text-gray-600"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <HCaptcha
              ref={captchaRef}
              onVerify={setCaptchaToken}
              onExpire={() => setCaptchaToken('')}
              onError={() => setCaptchaToken('')}
            />

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => window.history.back()}
                className="ds-btn-plain !w-auto !min-h-[48px] !gap-1.5 text-sm font-medium text-gray-700"
              >
                <ArrowLeft className="h-4 w-4" />
                Back
              </button>
              <AuthButton type="submit" disabled={isLoading} busy={isLoading} className="flex-1">
                {isLoading ? 'Signing in…' : 'Sign in'}
              </AuthButton>
            </div>
          </form>

          {/* Some passkeys can only be found by email, so this uses the one typed above. */}
          <button
            type="button"
            onClick={handlePasskeySignIn}
            disabled={passkeyLoading}
            className="mx-auto mt-2 flex min-h-[44px] items-center gap-2 px-4 text-sm font-semibold text-[#7B2D8E] hover:underline disabled:opacity-60"
          >
            <Fingerprint className="h-4 w-4" />
            {passkeyLoading ? 'Waiting for your passkey…' : 'Use a passkey instead'}
          </button>
        </div>
      </section>
      )}

      <AuthPanel {...(withEmail ? { ...SIGNIN_PANEL } : show)} />
    </main>

          {/* No Passkey Modal */}
          {showNoPasskeyModal && (
            <div className="fixed inset-0 bg-black/50 flex items-center justify-center p-4 z-50">
              <div className="bg-white rounded-2xl max-w-md w-full p-6">
                <div className="text-center mb-6">
                  <div className="w-16 h-16 rounded-full bg-gray-100 flex items-center justify-center mx-auto mb-4">
                    <Fingerprint className="w-8 h-8 text-gray-400" />
                  </div>
                  <h2 className="text-xl font-bold text-gray-900">No Passkey Found</h2>
                  <p className="text-sm text-gray-600 mt-2">
                    No passkey was found. If you have an account, sign in with your email/username and password first, then set up a passkey in your account settings.
                  </p>
                </div>

                <div className="space-y-3">
                  <AuthButton type="button" onClick={() => {
                      setShowNoPasskeyModal(false)
                      if (!withEmail) {
                        window.history.pushState({ ...window.history.state, dsStep: 1 }, '')
                        setWithEmail(true)
                      }
                    }}>
                    Sign in with Password
                  </AuthButton>
                  <p className="text-xs text-gray-500 text-center">
                    After signing in, go to Settings to set up a passkey
                  </p>
                </div>
              </div>
            </div>
          )}
    </>
  )
}

export default function SignInPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <SignInForm />
    </Suspense>
  )
}
