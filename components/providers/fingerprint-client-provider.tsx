'use client'

import type { ComponentProps, ReactNode } from 'react'
import { FingerprintProvider } from '@fingerprint/react'

import { FINGERPRINT_CONFIG } from '@/lib/fingerprint'

/**
 * App-wide Fingerprint context.
 *
 * `FingerprintProvider` starts the JS agent at application startup, so
 * client components can read visitor data with `useVisitorData()` without
 * starting the agent themselves. This is a client component because the
 * SDK touches `window` while starting.
 *
 * Without complete configuration the app still renders; only
 * identification is unavailable.
 */
export function FingerprintClientProvider({ children }: { children: ReactNode }) {
  if (!FINGERPRINT_CONFIG) return <>{children}</>

  return (
    <FingerprintProvider
      apiKey={FINGERPRINT_CONFIG.apiKey}
      region={FINGERPRINT_CONFIG.region as ComponentProps<typeof FingerprintProvider>['region']}
      endpoints={FINGERPRINT_CONFIG.endpoints}
    >
      {children}
    </FingerprintProvider>
  )
}
