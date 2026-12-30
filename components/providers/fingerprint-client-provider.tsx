'use client'

import type { ReactNode } from 'react'
import { FingerprintProvider } from '@fingerprint/react'

import { FINGERPRINT_CONFIG } from '@/lib/fingerprint'

/** Scoped to the opt-in integration check, never mounted at application startup. */
export function FingerprintClientProvider({ children }: { children: ReactNode }) {
  if (!FINGERPRINT_CONFIG) return <>{children}</>

  return (
    <FingerprintProvider
      apiKey={FINGERPRINT_CONFIG.apiKey}
      region={FINGERPRINT_CONFIG.region}
      endpoints={FINGERPRINT_CONFIG.endpoints}
    >
      {children}
    </FingerprintProvider>
  )
}
