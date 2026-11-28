'use client'

import dynamic from 'next/dynamic'
import Image from 'next/image'
import { usePathname } from 'next/navigation'
import { useCallback, useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { ButterflyLogo } from './butterfly-logo'
import type { DermaLiveChatStatusDetail } from './derma-inline-live-chat'
import { isLocalAssetUrl } from '@/lib/avatar-utils'

/**
 * Lightweight avatar for the floating launcher when a live rep is active.
 * Optimizes local `/avatars/*` portraits through Next `<Image>` (converting
 * 400KB+ JPEGs into tiny WebP thumbnails) while keeping native `<img>` with
 * high fetch priority for external/CDN/data URLs.
 */
function LauncherRepAvatar({
  src,
  name,
  size = 42,
}: {
  src?: string | null
  name?: string | null
  size?: number
}) {
  const cleanSrc = (src ?? '').trim()
  const [imgFailed, setImgFailed] = useState(false)

  useEffect(() => {
    setImgFailed(false)
  }, [cleanSrc])

  const label = (name ?? '').trim() || 'Live Support'
  const initial = label.charAt(0).toUpperCase() || 'D'

  if (cleanSrc && !imgFailed) {
    if (isLocalAssetUrl(cleanSrc)) {
      return (
        <Image
          src={cleanSrc}
          alt={label}
          width={size * 2}
          height={size * 2}
          sizes={`${size}px`}
          priority
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          style={{ width: size, height: size }}
          className="w-full h-full rounded-full object-cover shrink-0 bg-[#FAF6FB] border-2 border-white"
        />
      )
    }

    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={cleanSrc}
        alt={label}
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        loading="eager"
        decoding="async"
        fetchPriority="high"
        onError={() => setImgFailed(true)}
        style={{ width: size, height: size }}
        className="w-full h-full rounded-full object-cover shrink-0 bg-[#FAF6FB] border-2 border-white"
      />
    )
  }

  return (
    <div
      aria-label={label}
      style={{ width: size, height: size }}
      className="w-full h-full rounded-full bg-[#7B2D8E] text-white text-[13px] font-semibold flex items-center justify-center shrink-0 select-none border-2 border-white"
    >
      {initial}
    </div>
  )
}

/**
 * Deduplicated chunk preloader for the heavy `derma-ai.tsx` bundle.
 * Triggered on browser idle after initial paint AND immediately on
 * launcher hover/touch/focus so the panel opens synchronously with
 * zero blank delay when tapped.
 */
let dermaAIChunkPreloadPromise: Promise<unknown> | null = null
function preloadDermaAIChunk() {
  if (typeof window === 'undefined') return
  if (!dermaAIChunkPreloadPromise) {
    dermaAIChunkPreloadPromise = import('@/components/shared/derma-ai').catch(
      () => {
        dermaAIChunkPreloadPromise = null
      },
    )
  }
}

/**
 * Instant 0ms branded panel shell shown ONLY if the user clicks the
 * launcher before the idle/hover chunk prefetch finishes. Matches the
 * exact Derma AI floating panel geometry so hydration swaps cleanly
 * with zero layout jump.
 */
function DermaAILaunchShell() {
  return (
    <div
      aria-label="Opening Derma AI"
      className="fixed z-[65] inset-0 md:inset-auto md:bottom-4 md:right-4 md:h-[min(680px,calc(100dvh-2rem))] lg:bottom-6 lg:right-6 lg:h-[min(740px,calc(100dvh-3rem))] xl:right-8 xl:h-[min(780px,calc(100dvh-4rem))] md:w-[min(440px,calc(100vw-2rem))] lg:w-[min(600px,calc(100vw-3rem))] xl:w-[min(680px,calc(100vw-4rem))] flex flex-col bg-white md:rounded-2xl md:border md:border-gray-200/80 overflow-hidden"
    >
      <div className="px-3.5 py-2.5 flex items-center justify-between gap-2 flex-shrink-0 bg-white border-b border-gray-100">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-full bg-[#7B2D8E] flex items-center justify-center shrink-0">
            <ButterflyLogo className="w-4.5 h-4.5 text-white" />
          </div>
          <div className="min-w-0 leading-tight">
            <h3 className="font-semibold text-gray-900 text-[15px] tracking-tight truncate">
              Derma AI
            </h3>
            <p className="text-[12.5px] leading-none mt-1 text-emerald-600 font-medium inline-flex items-center gap-1.5">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
              Available
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new Event('closeDermaAI'))
            }
          }}
          className="w-8 h-8 flex items-center justify-center text-gray-500 hover:text-[#7B2D8E] hover:bg-[#7B2D8E]/10 rounded-full transition-colors"
          aria-label="Close chat"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
      <div className="flex-1 p-5 flex flex-col justify-center items-center gap-3 bg-white">
        <div className="w-12 h-12 rounded-full bg-[#7B2D8E]/10 flex items-center justify-center">
          <ButterflyLogo className="w-6 h-6 text-[#7B2D8E]" />
        </div>
        <p className="text-sm font-medium text-gray-800">Preparing Derma AI…</p>
        <div className="flex items-center gap-1.5" aria-hidden="true">
          <span className="w-1.5 h-1.5 rounded-full bg-[#7B2D8E] animate-bounce [animation-delay:-0.3s]" />
          <span className="w-1.5 h-1.5 rounded-full bg-[#7B2D8E] animate-bounce [animation-delay:-0.15s]" />
          <span className="w-1.5 h-1.5 rounded-full bg-[#7B2D8E] animate-bounce" />
        </div>
      </div>
      <div className="px-3 py-3 border-t border-gray-100 bg-white">
        <div className="h-11 rounded-full bg-gray-50 border border-gray-200/80" />
      </div>
    </div>
  )
}

/**
 * DermaAI is large (speech / audio / map / live-chat deps), so we
 * code-split it out of the main bundle with `next/dynamic`. SSR is
 * disabled because the component touches `window`, `navigator`,
 * `localStorage`, and the Web Speech API on mount.
 *
 * The chunk is prefetched quietly during browser idle (and on
 * launcher hover/touch/focus), and `DermaAILaunchShell` guarantees
 * instant visual feedback even on a sub-second first click.
 */
const DermaAI = dynamic(() => import('@/components/shared/derma-ai'), {
  ssr: false,
  loading: () => <DermaAILaunchShell />,
})

// Paths where the assistant should NOT mount. We keep it out of:
//   - Auth surfaces (sign-in flows, complete-profile, verify-email)
//     so the floating button never competes with onboarding CTAs.
//   - Admin / staff consoles (those have their own tooling).
//   - The /offline and /blocked fallback pages.
//   - The dedicated /derma-ai page route — that route mounts
//     DermaAI itself in page mode, so we'd render two launchers
//     otherwise.
const BLOCKED_PREFIXES = [
  '/signin',
  '/signup',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/complete-profile',
  '/accept-invite',
  '/admin',
  '/staff',
  '/offline',
  '/blocked',
  '/derma-ai',
]

/**
 * Renders the Derma AI floating assistant on every public / member
 * surface.
 *
 * Why the launcher lives HERE (not inside DermaAI):
 * ---------------------------------------------------------------
 * DermaAI is a ~6,600-line component that touches speech APIs,
 * media devices, geolocation, IndexedDB, and streaming AI. If
 * anything in that tree throws, we still want the user to be able
 * to reopen the assistant. So this component splits the two
 * concerns:
 *
 *   1. A tiny, always-safe launcher button lives here, OUTSIDE
 *      any error boundary. It has zero external dependencies
 *      (no network calls, no heavy state, no third-party libs),
 *      so it can be trusted to render on every page load.
 *   2. DermaAI internally wraps its own panel body in a
 *      `DermaAIPanelBoundary` that shows a recoverable "Derma AI
 *      hit a snag" fallback inside the panel — keeping the
 *      launcher visible even if the chat itself can't render.
 *
 * Important history note (so we don't regress):
 * ---------------------------------------------------------------
 * Earlier versions of this file wrapped `<DermaAI>` in a SECOND
 * outer error boundary that auto-dispatched `closeDermaAI` on any
 * caught error. That created the symptom users have repeatedly
 * reported as "the launcher keeps disappearing on click":
 *   1. User taps launcher → `isOpen = true` → launcher hides.
 *   2. DermaAI render emits a transient warning (StrictMode
 *      double-invoke, hot-reload tombstone, async fetch race…).
 *   3. Outer boundary catches → fires `closeDermaAI` → `isOpen`
 *      flips back to `false` → launcher pops back in.
 *   4. The boundary's `hasError` flag never resets, so the next
 *      tap renders `null` and the cycle repeats forever.
 * The outer boundary has been removed. The inner one inside
 * DermaAI handles render failures gracefully without yanking the
 * launcher out from under the user.
 */
export default function DermaAIMount() {
  const pathname = usePathname() || ''
  const blocked = BLOCKED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/'),
  )

  // Mirror DermaAI's open/close state so our launcher can hide
  // itself while the panel is visible. We listen for the same global
  // events DermaAI uses to toggle itself (the voice button, the
  // book-a-facial CTA card and the `/derma-ai` deep-link all use
  // them). This keeps the two state machines in lock-step.
  const [isOpen, setIsOpen] = useState(false)
  // Keep the ~9,700-line DermaAI tree completely unmounted (and its JS
  // chunk undownloaded) until the visitor opens the assistant or has an
  // active live-chat session. This saves tens of MB of renderer RAM on
  // every page load.
  const [hasMountedPanel, setHasMountedPanel] = useState(false)
  const [liveStatus, setLiveStatus] = useState<DermaLiveChatStatusDetail | null>(null)
  // Timestamp of the most recent open transition. Used by the
  // backdrop in `derma-ai.tsx` to ignore phantom clicks fired by
  // mobile Safari / older Android right after a tap (the
  // synthetic `click` lands at the original touch coordinates ~300ms
  // after touchend — if React has already painted the backdrop
  // there, the backdrop's `onClick={close}` fires immediately and
  // the panel slams shut). We expose this via a CustomEvent so
  // DermaAI can read it without us having to thread props through
  // controlled mode. See the backdrop handler in `derma-ai.tsx`.
  const openedAtRef = useRef(0)
  // Also track the draggable position so the launcher restores to
  // wherever the user last left it.
  const [launcherPos, setLauncherPos] = useState<{ x: number; y: number } | null>(null)
  const buttonRef = useRef<HTMLButtonElement | null>(null)
  // Ref mirror of "did the pointer actually move during this
  // gesture?" — we read this inside onClick (synthetic click fires
  // in the same tick as pointerup on mobile, so the `isDragging`
  // state update is still batched and would be stale).
  const draggedRef = useRef(false)
  const [isDragging, setIsDragging] = useState(false)
  const dragStateRef = useRef<{
    startX: number
    startY: number
    originX: number
    originY: number
    moved: boolean
    pointerId: number
  } | null>(null)

  // Quietly warm the Derma AI chunk during browser idle so clicking the
  // floating launcher opens synchronously without waiting on a network fetch.
  useEffect(() => {
    if (blocked || typeof window === 'undefined') return
    const win = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    if (typeof win.requestIdleCallback === 'function') {
      const idleId = win.requestIdleCallback(() => preloadDermaAIChunk(), {
        timeout: 1200,
      })
      return () => {
        win.cancelIdleCallback?.(idleId)
      }
    }
    const timer = window.setTimeout(() => preloadDermaAIChunk(), 400)
    return () => window.clearTimeout(timer)
  }, [blocked])

  // Restore saved launcher position. Same storage key DermaAI used
  // previously, so returning users keep their dragged position
  // without a forced reset.
  useEffect(() => {
    if (typeof window === 'undefined') return
    try {
      const saved = localStorage.getItem('derma-launcher-pos')
      if (saved) {
        const { x, y } = JSON.parse(saved) as { x: number; y: number }
        if (Number.isFinite(x) && Number.isFinite(y)) {
          const maxX = Math.max(0, window.innerWidth - 64)
          const maxY = Math.max(0, window.innerHeight - 64)
          setLauncherPos({
            x: Math.min(Math.max(0, x), maxX),
            y: Math.min(Math.max(0, y), maxY),
          })
        }
      }
    } catch {
      /* malformed JSON / quota — fall back to default bottom-right anchor */
    }
  }, [])

  // Listen for open/close events so we can hide the launcher while
  // the chat panel is visible and restore it when the panel closes.
  // External openers (voice, quick actions, /derma-ai deep-link
  // cards, the panel's own backdrop/close handlers) all dispatch
  // these so we stay in sync without polling DermaAI's internal
  // state.
  useEffect(() => {
    if (typeof window === 'undefined') return
    const handleOpen = () => {
      openedAtRef.current = Date.now()
      // Republish the timestamp on a CustomEvent so DermaAI's
      // backdrop can read it without prop drilling.
      try {
        window.dispatchEvent(
          new CustomEvent('dermaAIPanelOpenedAt', { detail: openedAtRef.current }),
        )
      } catch {
        /* old browsers — backdrop falls back to its own opened-at ref */
      }
      setHasMountedPanel(true)
      setIsOpen(true)
    }
    const handleOpenLiveChat = (event: Event) => {
      const detail = (event as CustomEvent<{ topic?: string }>).detail
      try {
        ;(window as unknown as { __dermaPendingLiveChat?: { topic?: string } }).__dermaPendingLiveChat = {
          topic: detail?.topic || 'Customer support',
        }
      } catch {
        /* ignore */
      }
      handleOpen()
    }
    const handleClose = () => setIsOpen(false)
    const handleLiveStatus = (event: Event) => {
      const detail = (event as CustomEvent<DermaLiveChatStatusDetail>).detail
      if (detail) {
        setLiveStatus(detail)
      }
    }

    try {
      const initialLiveStatus = (
        window as unknown as {
          __dermaLiveChatStatus?: DermaLiveChatStatusDetail
        }
      ).__dermaLiveChatStatus
      if (initialLiveStatus) {
        setLiveStatus(initialLiveStatus)
        if (initialLiveStatus.isLiveMode) {
          setHasMountedPanel(true)
        }
      }
    } catch {
      /* ignore */
    }

    window.addEventListener('openDermaAI', handleOpen)
    window.addEventListener('openLiveChat', handleOpenLiveChat as EventListener)
    window.addEventListener('closeDermaAI', handleClose)
    window.addEventListener('dermaLiveChatStatus', handleLiveStatus as EventListener)

    try {
      const params = new URLSearchParams(window.location.search)
      if (params.get('openLiveChat') === '1') {
        handleOpen()
        params.delete('openLiveChat')
        const remaining = params.toString()
        const cleanUrl = `${window.location.pathname}${remaining ? `?${remaining}` : ''}${window.location.hash}`
        window.history.replaceState(null, '', cleanUrl)
      }
    } catch {
      /* ignore URL parsing issues */
    }

    return () => {
      window.removeEventListener('openDermaAI', handleOpen)
      window.removeEventListener('openLiveChat', handleOpenLiveChat as EventListener)
      window.removeEventListener('closeDermaAI', handleClose)
      window.removeEventListener('dermaLiveChatStatus', handleLiveStatus as EventListener)
    }
  }, [])

  const openPanel = useCallback(() => {
    if (typeof window === 'undefined') return
    window.dispatchEvent(new Event('openDermaAI'))
  }, [])

  if (blocked) return null

  const isLiveRepActive = Boolean(liveStatus?.isLiveMode && liveStatus?.staff)
  const liveRepName = liveStatus?.staff?.displayName?.trim() || 'Live Support'

  return (
    <>
      {/* Floating launcher — intentionally NOT wrapped by any error
          boundary so it stays visible even if the chat tree below
          fails to mount. Mirrors the historical purple butterfly
          chip the brand has shipped since day one. */}
      <button
        ref={buttonRef}
        type="button"
        aria-label={
          isLiveRepActive
            ? `Open Live Support with ${liveRepName} — drag to reposition`
            : 'Open Derma AI — drag to reposition'
        }
        onPointerEnter={preloadDermaAIChunk}
        onTouchStart={preloadDermaAIChunk}
        onFocus={preloadDermaAIChunk}
        onClick={() => {
          // Swallow the click if it was actually the tail-end of a
          // drag gesture. Otherwise lifting your finger after
          // repositioning would also open the chat.
          if (draggedRef.current) {
            draggedRef.current = false
            return
          }
          preloadDermaAIChunk()
          openPanel()
        }}
        onPointerDown={(e) => {
          preloadDermaAIChunk()
          if (!buttonRef.current) return
          const rect = buttonRef.current.getBoundingClientRect()
          dragStateRef.current = {
            startX: e.clientX,
            startY: e.clientY,
            originX: rect.left,
            originY: rect.top,
            moved: false,
            pointerId: e.pointerId,
          }
          try {
            buttonRef.current.setPointerCapture(e.pointerId)
          } catch {
            /* iOS < 13 / very old browsers — drag still works, just
               no capture */
          }
        }}
        onPointerMove={(e) => {
          const s = dragStateRef.current
          if (!s || s.pointerId !== e.pointerId) return
          const dx = e.clientX - s.startX
          const dy = e.clientY - s.startY
          // 6px threshold — soft fingers should still count as a tap.
          if (!s.moved && Math.hypot(dx, dy) < 6) return
          s.moved = true
          draggedRef.current = true
          if (!isDragging) setIsDragging(true)
          const size = 56
          const maxX = Math.max(0, window.innerWidth - size)
          const maxY = Math.max(0, window.innerHeight - size)
          const x = Math.min(Math.max(0, s.originX + dx), maxX)
          const y = Math.min(Math.max(0, s.originY + dy), maxY)
          setLauncherPos({ x, y })
        }}
        onPointerUp={(e) => {
          const s = dragStateRef.current
          dragStateRef.current = null
          if (!s || !s.moved) {
            setIsDragging(false)
            return
          }
          // Snap to nearest horizontal edge for a tidy resting
          // position (iOS AssistiveTouch pattern), persist, and
          // clear the drag flag in the next tick so the synthetic
          // click fires AFTER we've marked it as a drag.
          const size = 56
          const rect = buttonRef.current?.getBoundingClientRect()
          if (rect) {
            const centerX = rect.left + size / 2
            const snappedX =
              centerX < window.innerWidth / 2
                ? 8
                : window.innerWidth - size - 8
            const maxY = Math.max(0, window.innerHeight - size)
            const y = Math.min(Math.max(8, rect.top), maxY - 8)
            setLauncherPos({ x: snappedX, y })
            try {
              localStorage.setItem(
                'derma-launcher-pos',
                JSON.stringify({ x: snappedX, y }),
              )
            } catch {
              /* quota — persistence is best-effort */
            }
          }
          try {
            buttonRef.current?.releasePointerCapture(e.pointerId)
          } catch {
            /* ignore */
          }
          setTimeout(() => setIsDragging(false), 0)
        }}
        onPointerCancel={() => {
          dragStateRef.current = null
          draggedRef.current = false
          setIsDragging(false)
        }}
        style={
          launcherPos
            ? {
                position: 'fixed',
                top: launcherPos.y,
                left: launcherPos.x,
                right: 'auto',
                bottom: 'auto',
              }
            : undefined
        }
        className={`${
          launcherPos ? '' : 'fixed bottom-28 md:bottom-6 right-4'
        } z-[55] touch-none select-none group transition-[opacity,transform] duration-300 ${
          isOpen
            ? 'scale-0 opacity-0 pointer-events-none'
            : 'scale-100 opacity-100'
        } ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        {isLiveRepActive && liveStatus?.staff ? (
          <div
            className={`relative w-12 h-12 md:w-[52px] md:h-[52px] rounded-full bg-[#7B2D8E]/20 p-[3px] flex items-center justify-center transition-transform ${
              isDragging
                ? 'scale-110'
                : 'group-hover:scale-[1.04] group-active:scale-95'
            }`}
          >
            <div className="w-full h-full rounded-full bg-[#7B2D8E] p-[2px] flex items-center justify-center">
              <LauncherRepAvatar
                src={liveStatus.staff.avatarUrl}
                name={liveRepName}
                size={42}
              />
            </div>
          </div>
        ) : (
          <div
            className={`relative w-12 h-12 md:w-[52px] md:h-[52px] rounded-full bg-[#7B2D8E] flex items-center justify-center transition-transform ring-1 ring-black/5 ${
              isDragging
                ? 'scale-110'
                : 'group-hover:scale-[1.04] group-active:scale-95'
            }`}
          >
            <ButterflyLogo className="w-5 h-5 md:w-6 md:h-6 text-white" />
          </div>
        )}
        {(liveStatus?.unreadCount ?? 0) > 0 && !isOpen && (
          <span
            aria-label={`${liveStatus?.unreadCount} unread live chat message${(liveStatus?.unreadCount ?? 0) > 1 ? 's' : ''}`}
            data-testid="derma-live-unread-badge"
            className="absolute -top-1 -right-1 min-w-[20px] h-[20px] px-1 rounded-full bg-[#7B2D8E] text-white text-[10.5px] font-bold flex items-center justify-center border-2 border-white tabular-nums"
          >
            {(liveStatus?.unreadCount ?? 0) > 99 ? '99+' : liveStatus?.unreadCount}
          </span>
        )}
      </button>

      {/* The heavy chat tree.
          - `hideLauncher` stops DermaAI from rendering its own
            internal draggable launcher (we render a resilient one
            above instead) so the user never sees two stacked chips.
          - `open` / `onOpenChange` put DermaAI in CONTROLLED mode.
            This is what makes the very first tap reliable: the
            chunk is dynamically imported, so when the user taps
            BEFORE it has finished loading, DermaAI's own internal
            `openDermaAI` listener doesn't exist yet and the event
            would otherwise vanish into the void. Controlled mode
            sidesteps that — the lazy module reads `open=true`
            synchronously the moment it finishes loading and opens
            the panel immediately. The legacy `openDermaAI` /
            `closeDermaAI` window events keep working unchanged for
            everything else that drives the chat.
          - There is intentionally NO outer error boundary here.
            The previous outer boundary auto-closed the panel on
            any error — that was the source of the long-running
            "launcher keeps disappearing on click" bug (see header
            comment for the full failure mode). DermaAI internally
            wraps its risky chat tree in `DermaAIPanelBoundary`
            and renders a recoverable fallback in-place, so any
            real render error degrades to a "Derma AI hit a snag"
            card the user can retry from. */}
      {hasMountedPanel && (
        <DermaAI
          hideLauncher
          open={isOpen}
          onOpenChange={(next) => setIsOpen(next)}
        />
      )}
    </>
  )
}
