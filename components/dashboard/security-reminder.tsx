'use client'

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
    <div className="rounded-3xl border border-derma-200 bg-white p-4 lg:p-5">
      <div className="flex items-start gap-3.5 lg:gap-4">
        <div className="size-12 rounded-[1.4rem_0.8rem_0.8rem_0.8rem] bg-derma-600 flex items-center justify-center shrink-0">
          <Shield className="w-[22px] h-[22px] text-white" />
        </div>
        
        <div className="flex-1 min-w-0">
          <h3 className="text-[15px] lg:text-base font-semibold text-gray-900 leading-snug mb-1">
            Strengthen Your Account Security
          </h3>
          <p className="text-sm leading-relaxed text-gray-600 mb-3">
            {missingFeatures.length === 2 
              ? 'Add a passkey and enable two-factor authentication for better protection.'
              : `Set up ${missingFeatures[0]} to enhance your account security.`
            }
          </p>
          
          <div className="-ml-[3.875rem] -mr-11 flex flex-wrap gap-2 pt-1 sm:mx-0 sm:pt-0">
            {!status.hasPasskey && (
              <Link
                href="/dashboard/settings?section=security&action=passkey"
                className="inline-flex min-h-11 items-center gap-1.5 px-3 sm:px-4 bg-derma-600 text-white text-[13px] font-semibold rounded-xl hover:bg-derma-800 transition-colors whitespace-nowrap"
              >
                <Fingerprint className="w-4 h-4" />
                Add Passkey
              </Link>
            )}
            {!status.has2FA && (
              <Link
                href="/dashboard/settings?section=security&action=2fa"
                className="inline-flex min-h-11 items-center gap-1.5 px-3 sm:px-4 bg-derma-100 text-derma-700 text-[13px] font-semibold rounded-xl hover:bg-derma-200 transition-colors whitespace-nowrap"
              >
                <Smartphone className="w-4 h-4" />
                Enable 2FA
              </Link>
            )}
          </div>
        </div>

        <button
          onClick={handleDismiss}
          className="-mr-2 -mt-2 flex size-11 items-center justify-center rounded-full text-gray-500 hover:bg-derma-50 hover:text-derma-700 transition-colors shrink-0"
          aria-label="Dismiss"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  )
}
