'use client'

/**
 * ChristmasHero3D
 * ---------------------------------------------------------------
 * The Christmas slide of the homepage hero with its real-time 3D
 * centrepiece: the Dermaspace crescent woven from faceted leaves, the
 * butterfly fluttering inside it, baubles, gifts, a serum bottle and a
 * candle floating around it, and six-fold snow crystals tumbling through.
 *
 * The flat SVG illustration (ChristmasHeroIllustration) always renders
 * first. three.js is only downloaded (dynamic import) once this slide is
 * active, and only when the device can take it (WebGL, no
 * prefers-reduced-motion, more than 2 GB of memory and 2 cores). When
 * the first 3D frame is drawn, the SVG artwork crossfades into the
 * canvas, so there is never a blank box. Any failure keeps the SVG.
 *
 * Strict Dermaspace visual language:
 *   • Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac tints
 *     (#9B4DB0, #D8B4FE, #E9D5FF, #F5ECF8) and white only.
 *   • Flat cel-shaded faces: ZERO gradients, ZERO shadows, ZERO glow,
 *     ZERO Sparkles or Zap icons, no four-point star shapes.
 */

import { useEffect, useRef, useState } from 'react'
import { ChristmasHeroIllustration } from './christmas-hero-illustration'
import { chooseHeroRenderMode } from '@/lib/christmas-3d-math'
import type { ChristmasSceneHandle } from './christmas-3d-scene'

function detectCapabilities() {
  let webgl = false
  try {
    const c = document.createElement('canvas')
    webgl = !!(c.getContext('webgl2') || c.getContext('webgl'))
  } catch {
    webgl = false
  }
  const nav = navigator as Navigator & { deviceMemory?: number }
  return {
    webgl,
    reducedMotion: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
    deviceMemory: nav.deviceMemory,
    hardwareConcurrency: nav.hardwareConcurrency,
  }
}

export function ChristmasHero3D({
  active = true,
  allow3D = true,
}: {
  active?: boolean
  /**
   * False until GET /api/festive has confirmed the flag is on. The hero
   * shows this slide optimistically while that request is in flight, and
   * three.js must not be downloaded for visitors who then get it removed.
   */
  allow3D?: boolean
}) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const handleRef = useRef<ChristmasSceneHandle | null>(null)
  const activeRef = useRef(active)
  const [mode, setMode] = useState<'pending' | '3d' | 'svg'>('pending')
  const [ready, setReady] = useState(false)

  activeRef.current = active

  // Decide once, the first time the slide is active with the flag confirmed.
  useEffect(() => {
    if (mode !== 'pending' || !active || !allow3D) return
    setMode(chooseHeroRenderMode(detectCapabilities()))
  }, [active, allow3D, mode])

  // Load three.js and build the scene only in 3D mode.
  useEffect(() => {
    if (mode !== '3d') return
    let cancelled = false
    import('./christmas-3d-scene')
      .then(({ createChristmasScene }) => {
        const host = hostRef.current
        if (cancelled || !host) return
        const handle = createChristmasScene(host, {
          onReady: () => {
            if (!cancelled) setReady(true)
          },
          onFail: () => {
            if (cancelled) return
            handleRef.current?.dispose()
            handleRef.current = null
            setReady(false)
            setMode('svg')
          },
        })
        handleRef.current = handle
        handle.setActive(activeRef.current)
      })
      .catch(() => {
        if (!cancelled) setMode('svg')
      })
    return () => {
      cancelled = true
      handleRef.current?.dispose()
      handleRef.current = null
    }
  }, [mode])

  useEffect(() => {
    handleRef.current?.setActive(active)
  }, [active])

  const show3D = mode === '3d' && ready

  return (
    <div className="relative h-full w-full">
      <ChristmasHeroIllustration active={active && !show3D} artHidden={show3D} />
      {mode === '3d' ? (
        <div
          ref={hostRef}
          aria-hidden="true"
          data-testid="christmas-3d"
          data-ready={show3D ? 'true' : 'false'}
          className={`pointer-events-none absolute inset-0 transition-opacity duration-1000 ease-out ${
            show3D ? 'opacity-100' : 'opacity-0'
          }`}
        />
      ) : null}
    </div>
  )
}

export default ChristmasHero3D
