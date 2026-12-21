'use client'

/*
 * Dashboard security nudge: asks members without a passkey or 2FA to
 * add them. Dismissal lasts for the browser session.
 *
 * Strict Dermaspace visual language: brand purple (#7B2D8E), deep plum
 * (#5A1D6A), soft lilac (#FAF6FB), flat white, 1px hairlines.
 * ZERO gradients, ZERO shadows, ZERO Sparkles or Zap icons.
 */

import { useState, useEffect } from 'react'
import Link from 'next/link'
import { Shield, X, Fingerprint, Smartphone } from 'lucide-react'

interface SecurityStatus {
  hasPasskey: boolean
  has2FA: boolean
}

export function SecurityReminder() {
  const [status, setStatus] = useState<SecurityStatus | null>(null)
  const [dismissed, setDismissed] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Check if user has dismissed the reminder in this session
    const isDismissed = sessionStorage.getItem('security-reminder-dismissed')
    if (isDismissed === 'true') {
      setDismissed(true)
      setLoading(false)
      return
    }

    const checkSecurityStatus = async () => {
      try {
        const [passkeysRes, twoFARes] = await Promise.all([
          fetch('/api/auth/passkey/list'),
          fetch('/api/auth/2fa/status')
        ])

        const passkeysData = passkeysRes.ok ? await passkeysRes.json() : { passkeys: [] }
        const twoFAData = twoFARes.ok ? await twoFARes.json() : { isEnabled: false }

        setStatus({
          hasPasskey: passkeysData.passkeys?.length > 0,
          has2FA: twoFAData.isEnabled
        })
      } catch {
        // If we can't check, don't show the reminder
        setDismissed(true)
      } finally {
        setLoading(false)
      }
    }

    checkSecurityStatus()
  }, [])

  const handleDismiss = () => {
    setDismissed(true)
    sessionStorage.setItem('security-reminder-dismissed', 'true')
  }

  // Don't show while loading or if dismissed
  if (loading || dismissed) return null

  // Don't show if user already has both security features set up
  if (status?.hasPasskey && status?.has2FA) return null

  // Don't show if both are set up
  if (!status) return null

  const missingFeatures: string[] = []
  if (!status.hasPasskey) missingFeatures.push('passkey')
  if (!status.has2FA) missingFeatures.push('two-factor authentication')

  return (
    <section
      aria-label="Account security"
      className="rounded-[24px] border border-[#7B2D8E]/15 bg-white p-4 sm:p-5 lg:px-6 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-500"
    >
      <div className="flex items-start sm:items-center gap-3.5">
        <span className="w-11 h-11 rounded-full border border-[#7B2D8E]/15 bg-[#FAF6FB] flex items-center justify-center shrink-0">
          <Shield className="w-[18px] h-[18px] text-[#7B2D8E]" strokeWidth={1.75} aria-hidden="true" />
        </span>

        <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
          <div className="min-w-0 flex-1">
            <h3 className="font-serif text-[17px] font-semibold text-gray-900 leading-tight">
              Strengthen your account security
            </h3>
            <p className="text-[12.5px] text-gray-500 mt-1 leading-snug">
              {missingFeatures.length === 2
                ? 'Add a passkey and enable two-factor authentication for better protection.'
                : `Set up ${missingFeatures[0]} to enhance your account security.`}
            </p>
          </div>

          <div className="flex flex-wrap gap-2 shrink-0">
            {!status.hasPasskey && (
              <Link
                href="/dashboard/settings?section=security&action=passkey"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 bg-[#7B2D8E] text-white text-[12.5px] font-semibold rounded-xl hover:bg-[#5A1D6A] transition-colors"
              >
                <Fingerprint className="w-3.5 h-3.5" aria-hidden="true" />
                Add passkey
              </Link>
            )}
            {!status.has2FA && (
              <Link
                href="/dashboard/settings?section=security&action=2fa"
                className="inline-flex items-center gap-1.5 h-9 px-3.5 border border-[#7B2D8E]/20 bg-white text-[#7B2D8E] text-[12.5px] font-semibold rounded-xl hover:border-[#7B2D8E]/50 transition-colors"
              >
                <Smartphone className="w-3.5 h-3.5" aria-hidden="true" />
                Enable 2FA
              </Link>
            )}
          </div>
        </div>

        <button
          onClick={handleDismiss}
          className="w-8 h-8 -mr-1 rounded-lg flex items-center justify-center text-gray-400 hover:text-[#7B2D8E] hover:bg-[#FAF6FB] transition-colors shrink-0"
          aria-label="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </section>
  )
}
