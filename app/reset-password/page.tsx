'use client'

import { useState, Suspense } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Lock, Eye, EyeOff, Check } from 'lucide-react'
import PageLoader from '@/components/shared/page-loader'
import { AuthAlert, AuthField, AuthLead, AuthLinkButton, AuthPage } from '@/components/auth/auth-page'
import { AuthButton } from '@/components/auth/auth-shell'
import { clearCachedUser } from '@/lib/auth-cache'

function ResetPasswordForm() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token')

  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [isSuccess, setIsSuccess] = useState(false)

  const hasMinLength = password.length >= 8
  const passwordsMatch = password === confirmPassword && password.length > 0
  const hints = [
    { label: '8+ characters', met: hasMinLength },
    { label: 'Mixed case', met: /[A-Z]/.test(password) && /[a-z]/.test(password) },
    { label: 'A number', met: /[0-9]/.test(password) },
  ]

  if (!token) {
    return (
      <AuthPage
        scene="forgot"
        picture="tall"
        plain="This link"
        accentText="expired"
        line="Reset links only work once, and only for an hour."
      >
        <AuthLead>This reset link is incomplete or no longer works. Ask for a new one and we&apos;ll email it to you.</AuthLead>
        <AuthLinkButton href="/forgot-password">Send me a new link</AuthLinkButton>
      </AuthPage>
    )
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')

    if (!hasMinLength) {
      setError('Password must be at least 8 characters')
      return
    }

    if (!passwordsMatch) {
      setError('Passwords do not match')
      return
    }

    setIsLoading(true)

    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password })
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Something went wrong')
        return
      }

      clearCachedUser()
      setIsSuccess(true)
      window.scrollTo({ top: 0, behavior: 'instant' })
    } catch {
      setError('Something went wrong. Please try again.')
    } finally {
      setIsLoading(false)
    }
  }

  if (isSuccess) {
    return (
      <AuthPage
        scene="changed"
        picture="tall"
        plain="Password"
        accentText="changed"
        line="Your account is ready whenever you are."
        showSignIn={false}
      >
        <AuthLead>
          Your new password is set. For your safety we signed you out everywhere, so sign in again to continue.
        </AuthLead>
        <AuthButton type="button" onClick={() => window.location.replace('/signin')}>
          Sign in
        </AuthButton>
      </AuthPage>
    )
  }

  return (
    <AuthPage
      scene="password"
      plain="Choose a new"
      accentText="password"
      line="Pick something only you would know."
    >
      {error && (
        <AuthAlert>
          <p>{error}</p>
          {/reset link/i.test(error) && (
            <Link
              href="/forgot-password"
              className="mt-2 inline-block text-xs font-semibold underline underline-offset-2 hover:text-[#5A1D6A]"
            >
              Send me a new link
            </Link>
          )}
        </AuthAlert>
      )}

      <form onSubmit={handleSubmit} className="space-y-4 lg:mt-3">
        <div>
          <AuthField
            id="reset-password"
            label="New password"
            icon={Lock}
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="new-password"
            value={password}
            onChange={(e) => {
              setError('')
              setPassword(e.target.value)
            }}
            placeholder="Min. 8 characters"
            action={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide passwords' : 'Show passwords'}
                className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-xl text-gray-400 hover:text-gray-600"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            }
          />
          <ul className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1.5" aria-label="What makes a strong password">
            {hints.map(({ label, met }) => (
              <li
                key={label}
                className={`flex items-center gap-1.5 text-xs ${met ? 'font-medium text-[#7B2D8E]' : 'text-gray-500'}`}
              >
                <span
                  className={`grid h-4 w-4 place-items-center rounded-full ${met ? 'bg-[#7B2D8E] text-white' : 'bg-[#EFE6F2]'}`}
                >
                  {met && <Check className="h-2.5 w-2.5" strokeWidth={3.5} />}
                </span>
                {label}
                {met && <span className="sr-only">, done</span>}
              </li>
            ))}
          </ul>
        </div>

        <div>
          <AuthField
            id="reset-confirm"
            label="Confirm password"
            icon={Lock}
            type={showPassword ? 'text' : 'password'}
            required
            autoComplete="new-password"
            value={confirmPassword}
            onChange={(e) => {
              setError('')
              setConfirmPassword(e.target.value)
            }}
            placeholder="Type it again"
          />
          {confirmPassword && (
            <p className="mt-1.5 flex items-center gap-1 text-xs text-[#7B2D8E]" aria-live="polite">
              {passwordsMatch && <Check className="h-3 w-3" strokeWidth={3} />}
              {passwordsMatch ? 'Passwords match' : 'Passwords do not match yet'}
            </p>
          )}
        </div>

        <AuthButton type="submit" disabled={isLoading} busy={isLoading}>
          {isLoading ? 'Saving…' : 'Save new password'}
        </AuthButton>
      </form>
    </AuthPage>
  )
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <ResetPasswordForm />
    </Suspense>
  )
}
