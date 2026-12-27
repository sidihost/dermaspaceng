'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { LaserStage, prefersStillness, type LaserStageHandle } from '@/components/laser/laser-stage'
import { ART, seeded, type Point } from '@/components/laser/laser-motion'
import { CARBON_LAYER, PEEL_PICTURE } from '@/components/laser/laser-pictures'

const VIEW_HEIGHT = 1240
const START = { x: 770, y: 760 }
const CELL = 48
const BRUSH = 128
/** The masked face, as an ellipse, for working out how much is still covered. */
const FACE = { x: 512, y: 620, rx: 320, ry: 450 }

const ROUTE: Point[] = [
  { x: 760, y: 1080 }, { x: 260, y: 1080 }, { x: 190, y: 960 }, { x: 840, y: 960 }, { x: 850, y: 850 },
  { x: 170, y: 850 }, { x: 170, y: 740 }, { x: 860, y: 740 }, { x: 860, y: 630 }, { x: 170, y: 630 },
  { x: 180, y: 520 }, { x: 850, y: 520 }, { x: 830, y: 410 }, { x: 190, y: 410 }, { x: 230, y: 300 },
  { x: 800, y: 300 }, { x: 720, y: 200 }, { x: 300, y: 200 },
]
/** Out of the way once the face is clear. */
const REST = { x: 860, y: 1010 }

type Dust = { x: number; y: number; vx: number; vy: number; size: number; born: number }

/** A black carbon mask the visitor clears off a woman's face with the laser. */
export function CarbonStage() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const specks = useRef<HTMLCanvasElement>(null)
  const stage = useRef<LaserStageHandle>(null)
  const layer = useRef<HTMLImageElement | null>(null)
  const covered = useRef(new Set<number>())
  const total = useRef(1)
  const dust = useRef<{ bits: Dust[]; frame: number; random: () => number }>({ bits: [], frame: 0, random: seeded(3) })
  const held = useRef(false)
  const buzzed = useRef(0)
  const [ready, setReady] = useState(false)
  const [done, setDone] = useState(false)

  const cover = useCallback(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || !layer.current) return
    ctx.globalCompositeOperation = 'source-over'
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height)
    ctx.drawImage(layer.current, 0, 0, ctx.canvas.width, ctx.canvas.height)
    covered.current.clear()
    for (let y = 0; y < ART.h; y += CELL) {
      for (let x = 0; x < ART.w; x += CELL) {
        const inFace = ((x + CELL / 2 - FACE.x) / FACE.rx) ** 2 + ((y + CELL / 2 - FACE.y) / FACE.ry) ** 2 < 1
        if (inFace) covered.current.add((y / CELL) * 100 + x / CELL)
      }
    }
    total.current = covered.current.size
    setDone(false)
  }, [])

  // The mask is a second picture, fetched only as the visitor gets close.
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return
        observer.disconnect()
        const image = new window.Image()
        image.onload = () => {
          layer.current = image
          cover()
          setReady(true)
        }
        image.src = CARBON_LAYER
      },
      { rootMargin: '900px' },
    )
    if (canvas.current) observer.observe(canvas.current)
    const d = dust.current
    return () => {
      observer.disconnect()
      cancelAnimationFrame(d.frame)
      d.frame = 0
    }
  }, [cover])

  const drift = useCallback((now: number) => {
    const d = dust.current
    const ctx = specks.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, ART.w, ART.h)
    ctx.fillStyle = '#1B1A1C'
    d.bits = d.bits.filter((b) => now - b.born < 520)
    for (const b of d.bits) {
      const age = (now - b.born) / 520
      ctx.globalAlpha = 1 - age
      ctx.beginPath()
      ctx.arc(b.x + b.vx * age, b.y + b.vy * age, b.size * (1 - age * 0.5), 0, 7)
      ctx.fill()
    }
    ctx.globalAlpha = 1
    d.frame = d.bits.length ? requestAnimationFrame(drift) : 0
  }, [])

  const onSweep = useCallback(
    (from: Point, to: Point) => {
      const ctx = canvas.current?.getContext('2d')
      if (!ctx || !covered.current.size) return
      const y0 = from.y - 24
      const y1 = to.y - 24
      ctx.globalCompositeOperation = 'destination-out'
      ctx.lineCap = 'round'
      ctx.lineWidth = BRUSH
      ctx.beginPath()
      ctx.moveTo(from.x, y0)
      ctx.lineTo(to.x + 0.01, y1)
      ctx.stroke()

      const before = covered.current.size
      const steps = Math.ceil(Math.hypot(to.x - from.x, y1 - y0) / 30) || 1
      for (let i = 1; i <= steps; i++) {
        const x = from.x + ((to.x - from.x) * i) / steps
        const y = y0 + ((y1 - y0) * i) / steps
        for (let cy = Math.floor((y - 58) / CELL); cy <= (y + 58) / CELL; cy++) {
          for (let cx = Math.floor((x - 58) / CELL); cx <= (x + 58) / CELL; cx++) {
            const near = Math.hypot((cx + 0.5) * CELL - x, (cy + 0.5) * CELL - y) < 66
            if (near) covered.current.delete(cy * 100 + cx)
          }
        }
      }
      const lifted = before - covered.current.size
      const now = performance.now()
      const still = prefersStillness()
      if (lifted && !still) {
        const { bits, random } = dust.current
        for (let i = 0; i < Math.min(9, lifted * 3); i++) {
          const angle = random() * 6.28
          const push = 60 + random() * 130
          bits.push({
            x: to.x + (random() - 0.5) * 90,
            y: y1 + (random() - 0.5) * 60,
            vx: Math.cos(angle) * push,
            vy: Math.sin(angle) * push - 50,
            size: 3 + random() * 6,
            born: now,
          })
        }
        if (!dust.current.frame) dust.current.frame = requestAnimationFrame(drift)
        if (held.current && now - buzzed.current > 110) {
          buzzed.current = now
          navigator.vibrate?.(7)
        }
      }
      if (covered.current.size < total.current * 0.08) {
        covered.current.clear()
        setDone(true)
      }
    },
    [drift],
  )

  return (
    <div className="overflow-hidden bg-[#EBDCF2]">
      <LaserStage
        ref={stage}
        start={START}
        viewHeight={VIEW_HEIGHT}
        label="Laser. Move it over the face with the arrow keys to clear the carbon."
        onSweep={onSweep}
        onHold={() => {
          held.current = true
        }}
      >
        <Image
          src={PEEL_PICTURE.src}
          alt={PEEL_PICTURE.alt}
          width={ART.w}
          height={ART.h}
          quality={75}
          draggable={false}
          sizes="(max-width: 768px) 100vw, 480px"
          className="block h-auto w-full"
        />
        <canvas
          ref={canvas}
          width={ART.w}
          height={ART.h}
          className={`pointer-events-none absolute left-0 top-0 h-auto w-full transition-opacity duration-500 ${ready && !done ? 'opacity-100' : 'opacity-0'}`}
          aria-hidden
        />
        <canvas
          ref={specks}
          width={ART.w}
          height={ART.h}
          className="pointer-events-none absolute left-0 top-0 h-auto w-full"
          aria-hidden
        />
      </LaserStage>
      <div className="relative flex min-h-[68px] items-center justify-between gap-4 bg-[#7B2D8E] px-4 py-3 text-white">
        <p className="text-pretty text-[13px] leading-snug" role="status">
          {done ? 'Carbon gone, clear skin underneath.' : 'Now clear the carbon off her face'}
        </p>
        <button
          type="button"
          onClick={() => {
            held.current = true
            if (done) cover()
            else stage.current?.play([...ROUTE, REST], 2600)
          }}
          className="min-h-11 shrink-0 rounded-full bg-white px-4 text-[13px] font-semibold text-[#7B2D8E] outline-none transition-colors hover:bg-[#F6EEF9] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#7B2D8E]"
        >
          {done ? 'Start again' : 'Do it for me'}
        </button>
      </div>
    </div>
  )
}
