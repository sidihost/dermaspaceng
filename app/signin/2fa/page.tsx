'use client'

import { useState, useEffect, useRef, Suspense, KeyboardEvent, ClipboardEvent } from 'react'
import Link from 'next/link'
import { useSearchParams, useRouter } from 'next/navigation'
import { Loader2, ArrowLeft, HelpCircle } from 'lucide-react'
import { resolvePostAuthRedirect, sanitizeSafeInternalPath } from '@/lib/auth-onboarding'
import { withStaySignedInPrompt } from '@/lib/stay-signed-in'
import { commitAuthenticatedUser } from '@/lib/auth-cache'
import { AuthBand, AuthButton, AuthHeading, AuthSideArt, CodeRing } from '@/components/auth/auth-shell'
import { SplitText } from '@/components/motion/split-text'

/**
 * Two-Factor Authentication screen.
 *
 * One centred column on phone and desktop. The flower above the title has a
 * petal for each character of the code and opens as the code is typed.
 */
function TwoFactorForm() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const partialToken = searchParams.get('token')
  const rawRedirectParam = searchParams.get('redirect') || searchParams.get('next')
  const explicitRedirect = rawRedirectParam
    ? sanitizeSafeInternalPath(rawRedirectParam, '')
    : ''

  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', ''])
  const [useBackupMode, setUseBackupMode] = useState(false)
  const [backupCode, setBackupCode] = useState('')
  const inputsRef = useRef<(HTMLInputElement | null)[]>([])
  const backupInputRef = useRef<HTMLInputElement | null>(null)

  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [sessionExpired, setSessionExpired] = useState(false)

  useEffect(() => {
    if (!partialToken) {
      router.replace('/signin')
    }
  }, [partialToken, router])

  useEffect(() => {
    if (useBackupMode) {
      backupInputRef.current?.focus()
    } else {
      inputsRef.current[0]?.focus()
    }
  }, [useBackupMode])

  useEffect(() => {
    if (!sessionExpired) return
    const timer = setTimeout(() => {
      const target = explicitRedirect
        ? `/signin?redirect=${encodeURIComponent(explicitRedirect)}`
        : '/signin'
      router.replace(target)
    }, 3000)
    return () => clearTimeout(timer)
  }, [sessionExpired, explicitRedirect, router])

  const normalizedBackup = backupCode.trim().toUpperCase().replace(/[\s-]+/g, '')
  const code = useBackupMode ? normalizedBackup : digits.join('')
  const isComplete = useBackupMode ? normalizedBackup.length === 8 : code.length === 6

  function setDigitAt(index: number, value: string) {
    setDigits((prev) => {
      const next = [...prev]
      next[index] = value
      return next
    })
  }

  function handleChange(index: number, raw: string) {
    const cleaned = raw.replace(/\D/g, '')
    if (!cleaned) {
      setDigitAt(index, '')
      return
    }
    const char = cleaned[cleaned.length - 1]
    setDigitAt(index, char)
    if (index < 5) {
      inputsRef.current[index + 1]?.focus()
    }
  }

  function handleKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus()
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputsRef.current[index - 1]?.focus()
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputsRef.current[index + 1]?.focus()
    }
  }

  function formatBackupDisplay(raw: string): string {
    const alnum = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8)
    if (alnum.length > 4) {
      return `${alnum.slice(0, 4)}-${alnum.slice(4)}`
    }
    return alnum
  }

  function handlePaste(e: ClipboardEvent<HTMLInputElement>) {
    const rawText = e.clipboardData.getData('text').trim()
    const alnum = rawText.toUpperCase().replace(/[^A-Z0-9]/g, '')
    // If the user pastes an 8-char backup code (e.g. "A1B2-C3D4") directly
    // into the 6-digit OTP box, automatically switch to backup-code mode!
    if (alnum.length === 8 && (!/^\d+$/.test(alnum) || rawText.includes('-'))) {
      e.preventDefault()
      setError('')
      setUseBackupMode(true)
      setBackupCode(formatBackupDisplay(alnum))
      return
    }

    const pasted = rawText.replace(/\D/g, '').slice(0, 6)
    if (!pasted) return
    e.preventDefault()
    const next = ['', '', '', '', '', '']
    for (let i = 0; i < pasted.length; i++) next[i] = pasted[i]
    setDigits(next)
    const nextFocus = Math.min(pasted.length, 5)
    inputsRef.current[nextFocus]?.focus()
  }

  async function handleVerify(e: React.FormEvent) {
    e.preventDefault()
    if (!isComplete) return
    setIsLoading(true)
    setError('')
    let navigating = false

    try {
      const res = await fetch('/api/auth/2fa/login-verify', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ partialToken, code }),
      })

      const data = (await res.json()) as {
        error?: string
        code?: string
        user?: {
          id?: string
          firstName?: string
          lastName?: string
          avatarUrl?: string | null
          role?: 'user' | 'staff' | 'admin'
          isSuperAdmin?: boolean
          gender?: 'male' | 'female' | null
          username?: string | null
          needsProfileCompletion?: boolean
        }
      }

      if (!res.ok) {
        if (data.code === 'SESSION_EXPIRED' || data.code === 'SESSION_INVALID') {
          setSessionExpired(true)
          return
        }
        throw new Error(data.error || 'That code didn\u2019t match. Try again.')
      }

      commitAuthenticatedUser(data.user)
      navigating = true
      window.location.replace(
        withStaySignedInPrompt(resolvePostAuthRedirect(explicitRedirect || null, data.user)),
      )
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Verification failed')
      if (useBackupMode) {
        setBackupCode('')
        backupInputRef.current?.focus()
      } else {
        setDigits(['', '', '', '', '', ''])
        inputsRef.current[0]?.focus()
      }
    } finally {
      if (!navigating) {
        setIsLoading(false)
      }
    }
  }

  if (!partialToken) {
    return (
      <div className="min-h-svh flex items-center justify-center bg-white">
        <div className="w-8 h-8 border-2 border-[#7B2D8E] border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  const backToSignInHref = explicitRedirect
    ? `/signin?redirect=${encodeURIComponent(explicitRedirect)}`
    : '/signin'

  return (
    <div className="relative min-h-svh overflow-hidden bg-white flex flex-col">
      <AuthSideArt scene="code" />
      <header className="relative flex lg:mr-[50%] items-center justify-between px-5 py-4 md:px-8 md:py-5">
        <Link
          href={backToSignInHref}
          aria-label="Back to sign in"
          className="p-2 -ml-2 rounded-full text-gray-700 hover:bg-gray-100 transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>

        <Link href="/" className="flex items-center" aria-label="Dermaspace home">
          <img
            src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Dermaspace-9.png-EdcQ7u5ESh5sPzpgMsL9Sep8NnY0iu.webp"
            alt="Dermaspace"
            className="h-8 w-auto md:h-9"
          />
        </Link>

        <Link
          href="/contact"
          aria-label="Get help"
          className="p-2 -mr-2 rounded-full text-gray-700 hover:bg-gray-100 transition-colors"
        >
          <HelpCircle className="w-5 h-5" />
        </Link>
      </header>

      <main className="relative flex-1 flex items-start lg:mr-[50%] justify-center px-5 pb-10 pt-2 md:pt-10">
        <div className="w-full max-w-sm">
          {sessionExpired ? (
            <div className="text-center">
              <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-full bg-[#7B2D8E]/10">
                <Loader2 className="w-6 h-6 text-[#7B2D8E] animate-spin" />
              </div>
              <h1 className="text-2xl md:text-3xl font-bold text-gray-900 text-balance mb-3">
                Session expired
              </h1>
              <p className="text-[15px] text-gray-600 leading-relaxed text-pretty">
                For your security, we ended this sign-in attempt because it was
                left open too long. Redirecting you to sign in again…
              </p>
              <Link
                href={backToSignInHref}
                className="mt-6 inline-flex items-center justify-center w-full py-3 bg-[#7B2D8E] text-white text-sm font-semibold rounded-full hover:bg-[#5A1D6A] transition-colors"
              >
                Back to sign in
              </Link>
            </div>
          ) : (
            <>
              <AuthBand
                scene="code"
                plain={useBackupMode ? 'Enter your' : 'Two-factor'}
                accentText={useBackupMode ? 'backup code' : 'code'}
              />
              <div className="h-7 lg:hidden" />
              <CodeRing
                key={useBackupMode ? 'backup' : 'app'}
                filled={code.length}
                total={useBackupMode ? 8 : 6}
              />
              <div className="text-center mb-7">
                <AuthHeading className="mb-3 hidden text-3xl text-gray-900 lg:block">
                  <SplitText key={useBackupMode ? 'backup' : 'app'}>
                    {useBackupMode ? 'Enter your backup code' : 'Two-factor authentication'}
                  </SplitText>
                </AuthHeading>
                <p className="text-[15px] text-gray-600 leading-relaxed text-pretty">
                  {useBackupMode
                    ? 'Enter one of your 8-character recovery codes (for example, A1B2-C3D4) to sign in.'
                    : 'Enter the 6-digit code from your authenticator app to finish signing in.'}
                </p>
              </div>

              <form onSubmit={handleVerify} noValidate>
                {useBackupMode ? (
                  <div>
                    <input
                      ref={backupInputRef}
                      type="text"
                      autoCapitalize="characters"
                      autoComplete="off"
                      spellCheck={false}
                      value={backupCode}
                      onChange={(e) => {
                        setError('')
                        setBackupCode(formatBackupDisplay(e.target.value))
                      }}
                      placeholder="XXXX-XXXX"
                      aria-label="8-character backup code"
                      className={`w-full py-3.5 px-4 text-center text-xl font-mono font-semibold tracking-widest uppercase text-gray-900 bg-white border rounded-xl outline-none transition-all ${
                        error
                          ? 'border-derma-600 focus:border-derma-5000 focus:ring-2 focus:ring-derma-500'
                          : 'border-gray-200 focus:border-[#7B2D8E] focus:ring-2 focus:ring-[#7B2D8E]/20'
                      }`}
                    />
                  </div>
                ) : (
                  <div
                    className="flex items-center justify-between gap-2 sm:gap-3"
                    role="group"
                    aria-label="Verification code"
                  >
                    {digits.map((digit, i) => (
                      <input
                        key={i}
                        ref={(el) => {
                          inputsRef.current[i] = el
                        }}
                        type="text"
                        inputMode="numeric"
                        pattern="[0-9]*"
                        autoComplete={i === 0 ? 'one-time-code' : 'off'}
                        maxLength={1}
                        value={digit}
                        onChange={(e) => handleChange(i, e.target.value)}
                        onKeyDown={(e) => handleKeyDown(i, e)}
                        onPaste={handlePaste}
                        onFocus={(e) => e.target.select()}
                        aria-label={`Digit ${i + 1}`}
                        className={`w-full aspect-square text-center text-2xl font-semibold text-gray-900 bg-white border rounded-xl outline-none transition-all
                          ${
                            error
                              ? 'border-derma-600 focus:border-derma-5000 focus:ring-2 focus:ring-derma-500'
                              : digit
                                ? 'border-[#7B2D8E] focus:ring-2 focus:ring-[#7B2D8E]/20'
                                : 'border-gray-200 focus:border-[#7B2D8E] focus:ring-2 focus:ring-[#7B2D8E]/20'
                          }`}
                      />
                    ))}
                  </div>
                )}

                {error ? (
                  <p className="text-sm text-center mt-3 min-h-[20px] text-derma-950 font-semibold" role="alert">
                    {error}
                  </p>
                ) : null}

                <div className="mt-6">
                  <AuthButton type="submit" disabled={isLoading || !isComplete} busy={isLoading}>
                    {isLoading ? 'Verifying…' : 'Verify & sign in'}
                  </AuthButton>
                </div>

                <div className="mt-5 text-center">
                  <button
                    type="button"
                    onClick={() => {
                      setError('')
                      setUseBackupMode((prev) => !prev)
                    }}
                    className="text-sm font-medium text-[#7B2D8E] hover:underline"
                  >
                    {useBackupMode
                      ? 'Use authenticator app code instead'
                      : 'Use a backup recovery code instead'}
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  )
}

export default function TwoFactorPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-svh flex items-center justify-center bg-white">
          <div className="w-8 h-8 border-2 border-[#7B2D8E] border-t-transparent rounded-full animate-spin" />
        </div>
      }
    >
      <TwoFactorForm />
    </Suspense>
  )
}
