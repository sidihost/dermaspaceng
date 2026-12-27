'use client'

import {
  useEffect,
  useImperativeHandle,
  useRef,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { ChevronLeft, ChevronRight, Hand, RotateCcw } from 'lucide-react'
import { ART, advance, type Point } from '@/components/laser/laser-motion'
import { HANDPIECE_PICTURE } from '@/components/laser/laser-pictures'
import styles from './laser.module.css'

const TILT = 18
const LEAN = { x: Math.sin((TILT * Math.PI) / 180), y: Math.cos((TILT * Math.PI) / 180) }
const KEYS: Record<string, Point> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
}

export type LaserStageHandle = {
  /** Runs the laser through these points on its own. */
  play: (route: Point[], speed?: number) => void
}

export const prefersStillness = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

/**
 * Artwork with a laser handpiece the visitor holds.
 *
 * The handpiece moves in any direction under a thumb. Everywhere else a
 * vertical swipe still scrolls the page, a sideways swipe pulls the laser
 * along, and a tap sends it there.
 */
export function LaserStage({
  ref,
  children,
  start,
  viewHeight = ART.h,
  label,
  guide,
  className = '',
  onSweep,
  onHold,
  done = false,
  onReplay,
}: {
  ref?: Ref<LaserStageHandle>
  children: ReactNode
  start: Point
  viewHeight?: number
  label: string
  /** Shows how to hold the laser, until someone does. */
  guide: boolean
  className?: string
  onSweep: (from: Point, to: Point) => void
  onHold?: () => void
  done?: boolean
  onReplay?: () => void
}) {
  const stage = useRef<HTMLDivElement>(null)
  const handpiece = useRef<HTMLButtonElement>(null)
  const light = useRef<HTMLSpanElement>(null)
  const cable = useRef<SVGPathElement>(null)
  const sweep = useRef(onSweep)
  const laser = useRef({
    at: start,
    target: start,
    route: [] as Point[],
    speed: 900,
    frame: 0,
    last: 0,
    scale: 0,
    width: 0,
    height: 0,
    length: 0,
  })
  const drag = useRef<{ id: number; from: Point; grip: Point | null; moved: boolean } | null>(null)

  useEffect(() => {
    sweep.current = onSweep
  }, [onSweep])

  const place = () => {
    const l = laser.current
    if (!handpiece.current || !l.scale) return
    const x = l.at.x * l.scale
    const y = l.at.y * l.scale
    handpiece.current.style.transform = `translate3d(${x}px, ${y}px, 0)`
    const end = { x: x + LEAN.x * l.length, y: y + LEAN.y * l.length }
    cable.current?.setAttribute(
      'd',
      end.y > l.height + 30
        ? ''
        : `M${end.x} ${end.y} C${end.x + LEAN.x * 70} ${end.y + LEAN.y * 70} ${l.width * 0.86} ${l.height * 0.8} ${l.width * 0.8} ${l.height + 20}`,
    )
  }

  const step = (now: number) => {
    const l = laser.current
    const from = l.at
    const elapsed = Math.min(48, now - l.last || 16)
    l.last = now
    if (l.route.length) {
      l.at = advance(from, l.route, (l.speed * elapsed) / 1000)
      l.target = l.at
    } else {
      const ease = 1 - Math.pow(0.72, elapsed / 16)
      l.at = { x: from.x + (l.target.x - from.x) * ease, y: from.y + (l.target.y - from.y) * ease }
    }
    const travelled = Math.hypot(l.at.x - from.x, l.at.y - from.y)
    const resting = !l.route.length && travelled < 0.4
    if (light.current) light.current.style.opacity = resting ? '0' : '1'
    sweep.current(from, l.at)
    place()
    l.frame = resting ? 0 : requestAnimationFrame(step)
  }

  const wake = () => {
    const l = laser.current
    if (prefersStillness()) {
      for (const stop of l.route.length ? l.route.splice(0) : [l.target]) {
        sweep.current(l.at, stop)
        l.at = l.target = stop
      }
      place()
      return
    }
    if (l.frame) return
    l.last = performance.now()
    l.frame = requestAnimationFrame(step)
  }

  const aim = (p: Point) => {
    laser.current.target = {
      x: Math.max(20, Math.min(ART.w - 20, p.x)),
      y: Math.max(20, Math.min(viewHeight - 40, p.y)),
    }
    wake()
  }

  useImperativeHandle(ref, () => ({
    play(route, speed = 900) {
      laser.current.route = route.map((p) => ({ ...p }))
      laser.current.speed = speed
      wake()
    },
  }))

  useEffect(() => {
    const l = laser.current
    const observer = new ResizeObserver(() => {
      if (!stage.current || !handpiece.current) return
      l.width = stage.current.clientWidth
      l.height = stage.current.clientHeight
      l.scale = l.width / ART.w
      l.length = handpiece.current.offsetHeight * 0.985
      place()
    })
    if (stage.current) observer.observe(stage.current)
    return () => {
      observer.disconnect()
      cancelAnimationFrame(l.frame)
      l.frame = 0
    }
  }, [])

  const toArt = (e: PointerEvent) => {
    const box = stage.current!.getBoundingClientRect()
    const scale = box.width / ART.w
    return { x: (e.clientX - box.left) / scale, y: (e.clientY - box.top) / scale }
  }

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || drag.current) return
    const p = toArt(e)
    const { at } = laser.current
    const held = handpiece.current!.contains(e.target as Node)
    laser.current.route = []
    laser.current.target = at
    drag.current = { id: e.pointerId, from: p, grip: held ? { x: p.x - at.x, y: p.y - at.y } : null, moved: false }
    if (held) e.currentTarget.setPointerCapture(e.pointerId)
    onHold?.()
  }

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    const p = toArt(e)
    if (!d.moved && Math.hypot(p.x - d.from.x, p.y - d.from.y) < 16) return
    if (!d.moved) {
      d.moved = true
      e.currentTarget.setPointerCapture(e.pointerId)
    }
    aim(d.grip ? { x: p.x - d.grip.x, y: p.y - d.grip.y } : p)
  }

  const onPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId) return
    drag.current = null
    if (!d.moved && !d.grip) {
      laser.current.route = [d.from]
      laser.current.speed = 1500
      wake()
    }
  }

  const onKeyDown = (e: KeyboardEvent) => {
    const way = KEYS[e.key]
    if (!way) return
    e.preventDefault()
    onHold?.()
    laser.current.route = []
    const { target } = laser.current
    aim({ x: target.x + way.x * 70, y: target.y + way.y * 70 })
  }

  return (
    <div
      ref={stage}
      className={`relative cursor-crosshair touch-pan-y select-none overflow-clip ${className}`}
      style={{ aspectRatio: `${ART.w} / ${viewHeight}` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        drag.current = null
      }}
    >
      {children}
      <svg className="pointer-events-none absolute inset-0 size-full" aria-hidden>
        <path ref={cable} fill="none" stroke="#B4B1B8" strokeWidth={10} />
      </svg>
      <button
        ref={handpiece}
        type="button"
        aria-label={label}
        onKeyDown={onKeyDown}
        onContextMenu={(e) => e.preventDefault()}
        className="group absolute left-0 top-0 block w-0 cursor-grab touch-none outline-none active:cursor-grabbing"
        style={{ transform: `translate3d(${(start.x / ART.w) * 390}px, ${(start.y / ART.w) * 390}px, 0)` }}
      >
        <span className="block w-[68px] origin-top" style={{ transform: `translateX(-50%) rotate(-${TILT}deg)` }}>
          <span
            ref={light}
            className="absolute left-1/2 top-0 block h-7 w-11 -translate-x-1/2 -translate-y-[70%] rounded-lg bg-white opacity-0 transition-opacity duration-150"
          />
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={HANDPIECE_PICTURE}
            alt=""
            width={185}
            height={768}
            draggable={false}
            className="relative block h-auto w-full max-w-none rounded-t-3xl group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-white"
          />
        </span>
        <span
          className={`pointer-events-none absolute left-0 top-[88px] flex h-11 ${start.x > ART.w * 0.6 ? '-translate-x-2/3' : '-translate-x-1/2'} items-center gap-1.5 whitespace-nowrap rounded-full bg-white px-3 text-[13px] font-semibold text-[#7B2D8E] transition-opacity duration-300 ${guide && !done ? 'opacity-100' : 'opacity-0'}`}
          aria-hidden>
          <ChevronLeft className="size-4" />
          <Hand className={`size-5 ${guide ? styles.sway : ''}`} strokeWidth={1.75} />
          Hold and slide
          <ChevronRight className="size-4" />
        </span>
      </button>
      {done ? (
        <button type="button" onPointerDown={(e) => e.stopPropagation()} onPointerUp={(e) => e.stopPropagation()}
          onClick={onReplay}
          className="absolute bottom-4 left-1/2 flex min-h-11 -translate-x-1/2 items-center gap-2 rounded-full bg-white px-4 text-sm font-semibold text-[#7B2D8E] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white">
          <RotateCcw className="size-4" aria-hidden /> Start again
        </button>
      ) : null}
    </div>
  )
}
