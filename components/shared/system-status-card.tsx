'use client'

import Link from 'next/link'
import { ArrowUpRight, Home, RefreshCw } from 'lucide-react'
import { SystemScene, sceneButton } from '@/components/shared/system-scene'
import { giftCardArtSrc } from '@/lib/gift-card-art'
import { OFFLINE_QUICK_LINKS, getSystemStatusCopy, type SystemStatusVariant } from '@/lib/system-status'

interface SystemStatusCardProps {
  variant: SystemStatusVariant
  onRetry: () => void
  statusNote?: string | null
  connectionRestored?: boolean
  errorMessage?: string | null
  errorDigest?: string | null
  homeAsAnchor?: boolean
  /** Inline artwork for the cached offline page, which cannot fetch a file. */
  artSrc?: string
}

export function SystemStatusCard({
  variant,
  onRetry,
  statusNote,
  connectionRestored = false,
  errorMessage,
  errorDigest,
  homeAsAnchor = false,
  artSrc,
}: SystemStatusCardProps) {
  const copy = getSystemStatusCopy(variant)
  const isOffline = variant === 'offline'
  const restored = isOffline && connectionRestored
  const homeContent = (
    <>
      <Home className="h-4 w-4 shrink-0" aria-hidden="true" />
      {copy.homeLabel}
    </>
  )

  return (
    <SystemScene
      artSrc={artSrc ?? giftCardArtSrc(isOffline ? 'lotus' : 'wedding')}
      status={isOffline ? (restored ? 'Connected' : 'No connection') : 'Service notice'}
      title={restored ? 'Back online' : copy.heading}
      description={
        restored
          ? 'Your internet connection is back. Return to Dermaspace whenever you are ready.'
          : copy.description
      }
      note={
        isOffline && statusNote ? (
          <p role="status" aria-live="polite" className="mt-3 max-w-md text-sm leading-relaxed text-white">
            {statusNote}
          </p>
        ) : null
      }
      actions={
        <>
          <button type="button" onClick={onRetry} className={sceneButton.primary}>
            <RefreshCw className="h-4 w-4 shrink-0" aria-hidden="true" />
            {copy.retryLabel}
          </button>
          {homeAsAnchor ? (
            <a href="/" className={sceneButton.secondary}>{homeContent}</a>
          ) : (
            <Link href="/" className={sceneButton.secondary}>{homeContent}</Link>
          )}
        </>
      }
    >
      {/* Only once there is a connection: these pages are not cached. */}
      {restored && (
        <nav aria-label="Other pages" className="mt-7 flex flex-wrap gap-x-6 gap-y-2">
          {OFFLINE_QUICK_LINKS.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="inline-flex min-h-8 items-center gap-1 text-sm font-medium text-white hover:underline"
            >
              {item.label}
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          ))}
        </nav>
      )}
      {(errorMessage || errorDigest) && (
        <details className="mt-7 text-left">
          <summary className="cursor-pointer select-none text-sm font-medium text-[#E9D5FF] hover:text-white">
            Technical details
          </summary>
          <div className="mt-2 space-y-1 font-mono text-xs text-[#E9D5FF] [overflow-wrap:anywhere]">
            {errorMessage && <p>{errorMessage}</p>}
            {errorDigest && <p>Ref: {errorDigest}</p>}
          </div>
        </details>
      )}
    </SystemScene>
  )
}
