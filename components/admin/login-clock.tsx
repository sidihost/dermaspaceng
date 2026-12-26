'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import { PATTERN as C, beadPath, circlePath, petalPath, trianglePath } from '@/lib/pattern-rings'
import { bucketLoginHours, formatClockHour, type LoginHour } from '@/lib/login-clock'
import '@/components/pattern/pattern.css'

export interface LoginStats {
  signins24h: number
  failed24h: number
  signups7d: number
  unique24h: number
}

const EMPTY_PETAL = 92
const MAX_PETAL = 158

/**
 * The last 24 hours as a flower. One petal per hour of the day, midnight at
 * the top: the longer the petal, the more sign-ins. Gold beads are failed
 * attempts. Tapping a petal reads that hour out in the panel.
 */
export function LoginClock({ hours, stats }: { hours: LoginHour[]; stats: LoginStats }) {
  const [picked, setPicked] = useState<number | null>(null)
  const byHour = useMemo(() => bucketLoginHours(hours), [hours])
  const peak = Math.max(1, ...byHour.map((h) => h.signins))
  const now = new Date().getHours()
  const shown = picked === null ? null : byHour[picked]

  const tiles = [
    { label: 'Sign-ins', span: '24h', value: stats.signins24h },
    { label: 'Unique', span: '24h', value: stats.unique24h },
    { label: 'Failed', span: '24h', value: stats.failed24h, gold: stats.failed24h > 0 },
    { label: 'New signups', span: '7d', value: stats.signups7d },
  ]

  return (
    <section className="overflow-hidden rounded-2xl bg-[#4A1458] text-white">
      <div className="flex items-center gap-3.5 p-4 sm:gap-9 sm:p-6">
        <svg
          viewBox="-196 -196 392 392"
          className="w-[42%] max-w-[216px] shrink-0"
          role="group"
          aria-label="Sign-ins by hour of the day, last 24 hours"
        >
          <path d={circlePath(194)} fill={C.purple} />
          <path d={trianglePath(170, 184, 72)} fill={C.plum} />
          <path d={circlePath(171)} fill={C.plum} />
          <path d={petalPath(62, EMPTY_PETAL, 24, 'all', { width: 0.86 })} fill={C.purple} />
          {byHour.map((h, i) => {
            const outer = h.signins
              ? EMPTY_PETAL + 10 + (MAX_PETAL - EMPTY_PETAL - 10) * (h.signins / peak)
              : 0
            const active = picked === i
            return (
              <g key={i} transform={`rotate(${i * 15})`}>
                {h.signins > 0 && (
                  <path
                    className="ds-hour"
                    style={{ '--i': i } as CSSProperties}
                    d={`${petalPath(62, outer, 24, 'all', { width: 0.9 }).split('Z')[0]}Z`}
                    fill={active ? C.gold : i % 2 ? C.lilac : C.ivory}
                  />
                )}
                {h.failed > 0 && <circle cy={-164} r={Math.min(9, 4 + h.failed)} fill={C.gold} />}
                <path
                  d="M0 0L-23 -176A178 178 0 0 1 23 -176Z"
                  fill="transparent"
                  className="cursor-pointer outline-none"
                  role="button"
                  tabIndex={0}
                  aria-label={`${formatClockHour(i)}: ${h.signins} sign-ins, ${h.failed} failed`}
                  aria-pressed={active}
                  onClick={() => setPicked(active ? null : i)}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter' && e.key !== ' ') return
                    e.preventDefault()
                    setPicked(active ? null : i)
                  }}
                />
              </g>
            )
          })}
          <g className="pointer-events-none" textAnchor="middle">
            <path d={circlePath(60)} fill={C.purple} />
            <path d={beadPath(53, 24, 2.2)} fill={C.gold} />
            {/* small hand on the current hour */}
            <path d="M-7 -60L0 -74L7 -60Z" fill={C.gold} transform={`rotate(${now * 15})`} />
            <text y={shown ? 6 : 13} fontSize="38" fontWeight="700" fill="#fff">
              {shown ? shown.signins : stats.signins24h}
            </text>
            {shown && (
              <text y="28" fontSize="19" fill={C.mist}>
                {formatClockHour(picked ?? 0)}
              </text>
            )}
          </g>
        </svg>

        <div className="min-w-0 flex-1">
          <dl className="grid grid-cols-1 gap-2.5 min-[360px]:grid-cols-2 min-[360px]:gap-x-3 min-[360px]:gap-y-4 sm:grid-cols-4 sm:gap-6">
            {tiles.map((t) => (
              <div key={t.label} className="flex flex-col-reverse justify-end">
                <dt className="mt-0.5 text-xs leading-snug text-white/75">
                  {t.label} <span className="whitespace-nowrap">· {t.span}</span>
                </dt>
                <dd className={cn('text-2xl font-bold tabular-nums', t.gold && 'text-[#F0B44C]')}>
                  {t.value}
                </dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 hidden text-sm leading-relaxed text-white/75 sm:block" aria-live="polite">
            {shown
              ? `${formatClockHour(picked ?? 0)}: ${shown.signins} signed in, ${shown.failed} failed.`
              : 'Each petal is an hour of the day, midnight at the top. Longer means more sign-ins; gold beads are failed attempts. Tap one to read it.'}
          </p>
        </div>
      </div>
      <p
        className="border-t border-white/15 px-4 py-2.5 text-xs leading-relaxed text-white/75 sm:hidden"
        aria-live="polite"
      >
        {shown
          ? `${formatClockHour(picked ?? 0)}: ${shown.signins} signed in, ${shown.failed} failed.`
          : 'One petal per hour, midnight at the top. Gold beads are failed attempts. Tap a petal.'}
      </p>
    </section>
  )
}
