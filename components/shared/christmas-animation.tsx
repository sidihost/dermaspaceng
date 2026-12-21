'use client'

/**
 * Christmas / Festive snowfall
 * ---------------------------------------------------------------
 * Site-wide festive snow for Dermaspace, drawn on one fixed canvas.
 * Controlled from the Admin dashboard via `/api/festive`: when the
 * festive flag is off this renders nothing at all.
 *
 * Look: three depths of snow. Far flakes are small and slow, near
 * flakes are larger, and a few six-arm crystals turn slowly. Every
 * flake is a lilac (#E9D5FF) fill with a 1px brand purple (#7B2D8E)
 * hairline, so it reads as snow on the purple hero and as a fine
 * pearl on white sections.
 *
 * Strict Dermaspace visual language:
 *   • Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB)
 *     and the hero's lilac tint #E9D5FF. Flat fills, 1px hairlines.
 *   • ZERO gradients, ZERO shadows or glows, ZERO Sparkles or Zap
 *     icons (and no four-point star shapes).
 *
 * Performance:
 *   • One requestAnimationFrame loop, capped near 30fps, no React state
 *     per frame. Standard Canvas 2D paths only (no ctx.ellipse, which
 *     crashes some iOS Safari and Android WebViews).
 *   • Pauses while the tab is hidden; backing store capped at 1.5x DPR.
 *   • prefers-reduced-motion: no snowfall at all.
 *   • `pointer-events-none`, so every button and link stays clickable.
 */

import { useEffect, useRef, useState } from 'react'
import { usePathname } from 'next/navigation'
import useSWR from 'swr'
import { isCelebrationStoryRoute } from '@/lib/celebrations'

interface Flake {
  x: number
  y: number
  r: number
  speedY: number
  sway: number
  swaySpeed: number
  swayAmp: number
  rotation: number
  rotationSpeed: number
  alpha: number
  crystal: boolean
}

const FILL = '#E9D5FF'
const LINE = '#7B2D8E'
const CORE = '#FAF6FB'

const fetcher = (url: string) =>
  fetch(url, { cache: 'no-store' }).then((r) => r.json())

function usePrefersReducedMotion() {
  const [reduced, setReduced] = useState(false)
  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const update = () => setReduced(mq.matches)
    update()
    mq.addEventListener?.('change', update)
    return () => mq.removeEventListener?.('change', update)
  }, [])
  return reduced
}

function makeFlake(width: number, height: number, fromTop: boolean): Flake {
  const depth = Math.random()
  // 0 to 0.55 far, 0.55 to 0.88 mid, rest near
  const far = depth < 0.55
  const near = depth >= 0.88
  const crystal = near && Math.random() < 0.45
  const r = crystal
    ? 7 + Math.random() * 3
    : far
      ? 1.2 + Math.random() * 0.9
      : near
        ? 3 + Math.random() * 1.2
        : 2 + Math.random() * 0.8
  return {
    x: Math.random() * width,
    y: fromTop ? -10 - Math.random() * 40 : Math.random() * height,
    r,
    speedY: far ? 0.28 + Math.random() * 0.18 : near ? 0.7 + Math.random() * 0.3 : 0.45 + Math.random() * 0.2,
    sway: Math.random() * Math.PI * 2,
    swaySpeed: 0.008 + Math.random() * 0.012,
    swayAmp: far ? 0.18 : near ? 0.45 : 0.3,
    rotation: Math.random() * Math.PI,
    rotationSpeed: (Math.random() - 0.5) * 0.012,
    alpha: far ? 0.55 : near ? 0.95 : 0.75,
    crystal,
  }
}

export default function ChristmasAnimation() {
  const pathname = usePathname()
  const isSuppressedRoute =
    Boolean(pathname?.startsWith('/offline')) ||
    Boolean(pathname?.startsWith('/maintenance')) ||
    Boolean(pathname?.startsWith('/blocked')) ||
    Boolean(pathname?.startsWith('/admin/live-chat')) ||
    Boolean(pathname?.startsWith('/staff/live-chat')) ||
    isCelebrationStoryRoute(pathname)

  const { data } = useSWR<{ enabled: boolean; intensity?: string }>(
    isSuppressedRoute ? null : '/api/festive',
    fetcher,
    {
      revalidateOnFocus: false,
      revalidateOnMount: true,
      dedupingInterval: 60_000,
      refreshInterval: 0,
    },
  )

  const reducedMotion = usePrefersReducedMotion()

  // Respect admin switch. If data isn't loaded yet, default to true.
  const isEnabled =
    !isSuppressedRoute && !reducedMotion && (data ? data.enabled !== false : true)
  const intensity = data?.intensity === 'festive' ? 'festive' : 'gentle'

  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    if (!isEnabled) return

    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    let frameId = 0
    let alive = true
    let width = 0
    let height = 0

    const resize = () => {
      width = window.innerWidth || document.documentElement.clientWidth || 1024
      height = window.innerHeight || document.documentElement.clientHeight || 768
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    resize()
    window.addEventListener('resize', resize, { passive: true })

    const base = width < 640 ? 18 : 34
    const count = intensity === 'festive' ? Math.round(base * 1.5) : base
    const flakes: Flake[] = Array.from({ length: count }, () => makeFlake(width, height, false))

    const drawDot = (f: Flake) => {
      ctx.globalAlpha = f.alpha
      ctx.beginPath()
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2)
      ctx.fillStyle = FILL
      ctx.fill()
      if (f.r >= 1.8) {
        ctx.globalAlpha = f.alpha * 0.5
        ctx.lineWidth = 1
        ctx.strokeStyle = LINE
        ctx.stroke()
      }
    }

    const drawCrystal = (f: Flake) => {
      ctx.save()
      ctx.translate(f.x, f.y)
      ctx.rotate(f.rotation)
      ctx.lineCap = 'round'
      // Two passes: a purple hairline body, then a lilac core line on top.
      for (let pass = 0; pass < 2; pass++) {
        ctx.globalAlpha = pass === 0 ? f.alpha * 0.55 : f.alpha
        ctx.strokeStyle = pass === 0 ? LINE : FILL
        ctx.lineWidth = pass === 0 ? 2.4 : 1.1
        ctx.beginPath()
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3
          const cos = Math.cos(a)
          const sin = Math.sin(a)
          ctx.moveTo(0, 0)
          ctx.lineTo(cos * f.r, sin * f.r)
          // little side branches two thirds out
          const bx = cos * f.r * 0.6
          const by = sin * f.r * 0.6
          const b = f.r * 0.3
          ctx.moveTo(bx, by)
          ctx.lineTo(bx + Math.cos(a + 0.7) * b, by + Math.sin(a + 0.7) * b)
          ctx.moveTo(bx, by)
          ctx.lineTo(bx + Math.cos(a - 0.7) * b, by + Math.sin(a - 0.7) * b)
        }
        ctx.stroke()
      }
      ctx.globalAlpha = f.alpha
      ctx.beginPath()
      ctx.arc(0, 0, 1.2, 0, Math.PI * 2)
      ctx.fillStyle = CORE
      ctx.fill()
      ctx.restore()
    }

    const FRAME_MS = 33
    let last = performance.now()
    let wind = 0

    const render = (now: number) => {
      if (!alive || document.hidden) {
        frameId = 0
        return
      }
      const elapsed = now - last
      if (elapsed >= FRAME_MS) {
        const dt = Math.min(Math.max(elapsed / 16.67, 0.5), 3)
        last = now
        wind += 0.0025 * dt
        const gust = Math.sin(wind) * 0.25

        ctx.clearRect(0, 0, width, height)
        for (let i = 0; i < flakes.length; i++) {
          const f = flakes[i]
          f.sway += f.swaySpeed * dt
          f.y += f.speedY * dt
          f.x += (Math.sin(f.sway) * f.swayAmp + gust * (f.speedY + 0.2)) * dt
          f.rotation += f.rotationSpeed * dt
          if (f.y > height + 12) {
            flakes[i] = makeFlake(width, height, true)
            continue
          }
          if (f.x > width + 12) f.x = -12
          else if (f.x < -12) f.x = width + 12
          if (f.crystal) drawCrystal(f)
          else drawDot(f)
        }
        ctx.globalAlpha = 1
      }
      frameId = requestAnimationFrame(render)
    }

    const start = () => {
      if (!alive || document.hidden || frameId) return
      last = performance.now()
      frameId = requestAnimationFrame(render)
    }

    const onVisibility = () => {
      if (document.hidden) {
        if (frameId) cancelAnimationFrame(frameId)
        frameId = 0
      } else {
        start()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    start()

    return () => {
      alive = false
      if (frameId) cancelAnimationFrame(frameId)
      frameId = 0
      window.removeEventListener('resize', resize)
      document.removeEventListener('visibilitychange', onVisibility)
      // Release the canvas backing store
      canvas.width = 0
      canvas.height = 0
    }
  }, [isEnabled, intensity])

  if (!isEnabled) return null

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-40 h-full w-full select-none"
    />
  )
}
