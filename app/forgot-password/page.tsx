'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Mail } from 'lucide-react'
import { AuthAlert, AuthField, AuthLead, AuthLinkButton, AuthPage } from '@/components/auth/auth-page'
import { AuthButton } from '@/components/auth/auth-shell'

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('')
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState('')
  const [isSuccess, setIsSuccess] = useState(false)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setIsLoading(true)

    try {
      const res = await fetch('/api/auth/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email })
      })

      const data = await res.json()

      if (!res.ok) {
        setError(data.error || 'Something went wrong')
        return
      }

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
        scene="sent"
        picture="tall"
        plain="Email"
        accentText="sent"
        line="Open the link in the email to choose a new password."
      >
        <AuthLead>
          If <strong className="break-words font-semibold text-gray-900">{email}</strong> has an account, a link to
          choose a new password is on its way. It works for one hour.
        </AuthLead>
        <AuthLinkButton href="/signin">Back to sign in</AuthLinkButton>
        <p className="mt-3 text-center text-sm text-gray-600">
          Nothing yet? Check your spam folder, or{' '}
          <button
            type="button"
            onClick={() => {
              setIsSuccess(false)
              setEmail('')
            }}
            className="min-h-[44px] font-semibold text-[#7B2D8E] hover:underline"
          >
            try a different email
          </button>
        </p>
      </AuthPage>
    )
  }

  return (
    <AuthPage
      scene="forgot"
      picture="tall"
      plain="Forgot"
      accentText="password?"
      line="It happens. A new one takes about a minute."
    >
      <AuthLead>Enter your email and we&apos;ll send you a link to choose a new one.</AuthLead>
      {error && <AuthAlert>{error}</AuthAlert>}
      <form onSubmit={handleSubmit} className="space-y-4">
        <AuthField
          id="forgot-email"
          label="Email address"
          icon={Mail}
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@email.com"
        />
        <AuthButton type="submit" disabled={isLoading} busy={isLoading}>
          {isLoading ? 'Sending…' : 'Send reset link'}
        </AuthButton>
      </form>
      <p className="mt-5 hidden text-center text-sm text-gray-600 lg:block">
        Remember it?{' '}
        <Link href="/signin" className="font-semibold text-[#7B2D8E] hover:underline">
          Sign in
        </Link>
      </p>
    </AuthPage>
  )
}
