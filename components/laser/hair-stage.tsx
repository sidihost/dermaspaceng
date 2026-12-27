'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import { Butterfly } from '@/components/laser/butterfly'
import { LaserStage, prefersStillness, type LaserStageHandle } from '@/components/laser/laser-stage'
import { ART, distanceToSegment, growHairs, type Hair, type Point } from '@/components/laser/laser-motion'
import { BACK_PICTURE, SMOKE_PUFF } from '@/components/laser/laser-pictures'
import { StageBar } from '@/components/laser/stage-bar'

const START = { x: 330, y: 890 }
const REACH = 74
const FALL = 320
const PLUME = 1100

/** Where each butterfly settles, and how much skin has to be clear first. */
const PERCHES = [
  { x: 190, y: 1000, size: 15, turn: -24, at: 0.1 },
  { x: 700, y: 905, size: 13, turn: 28, at: 0.24 },
  { x: 440, y: 1085, size: 19, turn: 10, at: 0.38 },
  { x: 920, y: 640, size: 16, turn: 38, at: 0.52 },
  { x: 130, y: 1190, size: 12, turn: -40, at: 0.64 },
  { x: 872, y: 262, size: 13, turn: -34, at: 0.76 },
  { x: 585, y: 62, size: 17, turn: 12, at: 0.88 },
]

/** Clears everything, bottom of the back up to the wrist. */
const ROUTE: Point[] = [
  { x: 720, y: 1230 }, { x: 40, y: 1310 }, { x: 40, y: 1190 }, { x: 760, y: 1110 }, { x: 780, y: 990 },
  { x: 40, y: 1070 }, { x: 40, y: 950 }, { x: 840, y: 880 }, { x: 660, y: 800 }, { x: 120, y: 850 },
  { x: 250, y: 740 }, { x: 640, y: 830 }, { x: 920, y: 830 }, { x: 800, y: 690 }, { x: 970, y: 690 },
  { x: 880, y: 560 }, { x: 1000, y: 560 }, { x: 930, y: 440 }, { x: 1000, y: 340 }, { x: 860, y: 350 },
  { x: 900, y: 210 }, { x: 760, y: 210 }, { x: 740, y: 90 }, { x: 650, y: 70 },
]
/** Out of the way once the skin is clear, so nothing covers her. */
const REST = { x: 860, y: 1130 }

function blade(ctx: CanvasRenderingContext2D, h: Hair, grown: number) {
  const cos = Math.cos(h.angle)
  const sin = Math.sin(h.angle)
  const length = h.length * grown
  const half = h.width / 2
  const midX = h.x + (cos * length) / 2 - sin * h.bend * grown
  const midY = h.y + (sin * length) / 2 + cos * h.bend * grown
  ctx.moveTo(h.x - sin * half, h.y + cos * half)
  ctx.quadraticCurveTo(midX - sin * half * 0.8, midY + cos * half * 0.8, h.x + cos * length, h.y + sin * length)
  ctx.quadraticCurveTo(midX + sin * half * 0.8, midY - cos * half * 0.8, h.x + sin * half, h.y - cos * half)
}

type Cloud = Point & { born: number; turn: number }

type Growth = { hairs: Hair[]; gone: Float64Array; left: number; regrownAt: number; frame: number }

/** A woman's back with fine hair the visitor clears by moving the laser. */
export function HairStage() {
  const canvas = useRef<HTMLCanvasElement>(null)
  const stage = useRef<LaserStageHandle>(null)
  const growth = useRef<Growth>({ hairs: [], gone: new Float64Array(0), left: 0, regrownAt: -1e4, frame: 0 })
  const tip = useRef<Point>(START)
  const touched = useRef(false)
  const buzzed = useRef(0)
  const plume = useRef<{ picture: HTMLImageElement | null; clouds: Cloud[] }>({ picture: null, clouds: [] })
  const [clear, setClear] = useState(0)
  const [held, setHeld] = useState(false)
  const done = clear >= 1

  const paint = useCallback((now: number) => {
    const g = growth.current
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    const scale = ctx.canvas.width / ART.w
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.clearRect(0, 0, ART.w, ART.h)
    const grown = Math.min(1, (now - g.regrownAt) / 700)
    let moving = grown < 1
    ctx.beginPath()
    g.hairs.forEach((h, i) => {
      if (!g.gone[i]) blade(ctx, h, grown)
    })
    ctx.fillStyle = '#1D0C07'
    ctx.fill()
    ctx.beginPath()
    g.hairs.forEach((h, i) => {
      const age = now - g.gone[i]
      if (g.gone[i] && age < FALL) {
        moving = true
        blade(ctx, h, Math.min(1, 1 - age / FALL))
      }
    })
    ctx.fillStyle = '#F6EEF9'
    ctx.fill()
    // A little smoke rises where hair has just gone.
    const { picture, clouds } = plume.current
    plume.current.clouds = clouds.filter((c) => now - c.born < PLUME)
    for (const c of picture ? plume.current.clouds : []) {
      const age = Math.max(0, (now - c.born) / PLUME)
      const size = 90 + age * 230
      moving = true
      ctx.save()
      ctx.globalAlpha = 0.75 * (1 - age) * Math.min(1, age * 8)
      ctx.translate(c.x + Math.sin(c.turn) * 50 * age, c.y - 210 * age)
      ctx.rotate(c.turn + age)
      ctx.drawImage(picture!, -size / 2, -size / 2, size, size)
      ctx.restore()
    }
    g.frame = moving ? requestAnimationFrame(paint) : 0
  }, [])

  const repaint = useCallback(() => {
    if (!growth.current.frame) growth.current.frame = requestAnimationFrame(paint)
  }, [paint])

  useEffect(() => {
    const g = growth.current
    g.hairs = growHairs()
    g.gone = new Float64Array(g.hairs.length)
    g.left = g.hairs.length
    const picture = new window.Image()
    picture.onload = () => {
      plume.current.picture = picture
    }
    picture.src = SMOKE_PUFF
    const observer = new ResizeObserver(([entry]) => {
      const el = canvas.current
      if (!el) return
      el.width = Math.round(entry.contentRect.width * Math.min(2, window.devicePixelRatio || 1))
      el.height = Math.round((el.width * ART.h) / ART.w)
      paint(performance.now())
    })
    if (canvas.current) observer.observe(canvas.current)
    // One short pass shows what the laser does before anyone touches it.
    const demo = window.setTimeout(() => {
      if (!touched.current && !prefersStillness()) {
        stage.current?.play([{ x: 560, y: 940 }, { x: 330, y: 960 }], 560)
      }
    }, 1200)
    return () => {
      observer.disconnect()
      window.clearTimeout(demo)
      cancelAnimationFrame(g.frame)
      g.frame = 0
    }
  }, [paint])

  const onSweep = useCallback(
    (from: Point, to: Point) => {
      const g = growth.current
      const now = performance.now()
      const before = g.left
      tip.current = to
      const lightFrom = { x: from.x, y: from.y - 18 }
      const lightTo = { x: to.x, y: to.y - 18 }
      g.hairs.forEach((h, i) => {
        if (!g.gone[i] && distanceToSegment(h, lightFrom, lightTo) < REACH) {
          g.gone[i] = now
          g.left--
        }
      })
      if (g.left === before) return
      const { clouds } = plume.current
      if (!prefersStillness() && now - (clouds.at(-1)?.born ?? 0) > 80) {
        clouds.push({ x: to.x, y: to.y - 30, born: now, turn: now % 6.28 })
      }
      if (touched.current && now - buzzed.current > 110 && !prefersStillness()) {
        buzzed.current = now
        navigator.vibrate?.(7)
      }
      // The last few strays go in a wave, so nobody has to hunt for them.
      if (g.left && g.left < g.hairs.length * 0.07) {
        g.hairs.forEach((h, i) => {
          if (!g.gone[i]) g.gone[i] = now + Math.hypot(h.x - to.x, h.y - to.y) * 0.6
        })
        g.left = 0
      }
      setClear(Math.floor((1 - g.left / g.hairs.length) * 50) / 50)
      repaint()
    },
    [repaint],
  )

  const hold = () => {
    touched.current = true
    setHeld(true)
  }

  const regrow = () => {
    const g = growth.current
    g.gone.fill(0)
    g.left = g.hairs.length
    g.regrownAt = prefersStillness() ? -1e4 : performance.now()
    setClear(0)
    repaint()
  }

  return (
    <div className="bg-[#7B2D8E]">
      <LaserStage
        ref={stage}
        start={START}
        label="Laser. Move it over the skin with the arrow keys to clear the hair."
        onSweep={onSweep}
        guide={!held}
        onHold={hold}
      >
        <Image
          src={BACK_PICTURE.src}
          alt={BACK_PICTURE.alt}
          width={ART.w}
          height={ART.h}
          priority
          quality={75}
          draggable={false}
          sizes="(max-width: 768px) 100vw, 440px"
          className="block h-auto w-full"
        />
        <canvas ref={canvas} className="pointer-events-none absolute inset-0 size-full" aria-hidden />
        {PERCHES.map((perch) => (
          <Visitor key={perch.at} perch={perch} here={clear >= perch.at} from={tip} />
        ))}
      </LaserStage>

      <StageBar
        className="bg-[#5A1D6A]"
        progress={clear}
        done={done}
        title={done ? 'All smooth.' : held ? 'Keep sliding' : 'Hold the laser'}
        text={done ? 'Real skin takes a few sessions.' : held ? 'Clear every last hair' : 'Slide it over the hair'}
        onPlay={() => {
          hold()
          if (done) regrow()
          else stage.current?.play([...ROUTE, REST], 2400)
        }}
      />
    </div>
  )
}

/** A butterfly that leaves the laser tip and settles on cleared skin. */
function Visitor({
  perch,
  here,
  from,
}: {
  perch: (typeof PERCHES)[number]
  here: boolean
  from: { current: Point }
}) {
  const el = useRef<HTMLSpanElement>(null)
  const [flying, setFlying] = useState(false)

  useEffect(() => {
    const node = el.current
    const scale = (node?.parentElement?.clientWidth ?? 0) / ART.w
    if (!here || !node || prefersStillness()) return
    const x = (from.current.x - perch.x) * scale
    const y = (from.current.y - perch.y) * scale
    setFlying(true)
    const flight = node.animate(
      [
        { transform: `translate(${x}px, ${y}px) rotate(${perch.turn - 50}deg) scale(0.1)` },
        { transform: `translate(${x * 0.8 - 46}px, ${y * 0.6 - 74}px) rotate(${perch.turn + 34}deg) scale(1.05)`, offset: 0.35 },
        { transform: `translate(${x * 0.25 + 38}px, ${y * 0.2 - 44}px) rotate(${perch.turn - 22}deg) scale(1.12)`, offset: 0.72 },
        { transform: `translate(0, 0) rotate(${perch.turn}deg) scale(1)` },
      ],
      { duration: 2100, easing: 'ease-in-out' },
    )
    flight.onfinish = () => setFlying(false)
    return () => flight.cancel()
  }, [here, from, perch])

  return (
    <span
      ref={el}
      className={`pointer-events-none absolute transition-opacity duration-300 ${here ? 'opacity-100' : 'opacity-0'}`}
      style={{
        left: `${(perch.x / ART.w) * 100 - perch.size / 2}%`,
        top: `calc(${(perch.y / ART.h) * 100}% - ${perch.size / 4}%)`,
        width: `${perch.size}%`,
        transform: `rotate(${perch.turn}deg)`,
      }}
    >
      {here && <Butterfly flying={flying} className="block h-auto w-full" />}
    </span>
  )
}
