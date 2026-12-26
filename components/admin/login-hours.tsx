'use client'

import { useMemo, useState, type CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import { bucketLoginHours, formatClockHour, type LoginHour } from '@/lib/login-clock'
import '@/components/motion/motion.css'

export interface LoginStats {
  signins24h: number
  failed24h: number
  signups7d: number
  unique24h: number
}

/**
 * The last 24 hours, one bar per hour, ending with the current hour.
 * Purple is sign-ins, red is failed attempts. Tapping a bar reads it out.
 */
export function LoginHours({ hours, stats }: { hours: LoginHour[]; stats: LoginStats }) {
  const [picked, setPicked] = useState<number | null>(null)
  const bars = useMemo(() => {
    const byHour = bucketLoginHours(hours)
    const now = new Date().getHours()
    return Array.from({ length: 24 }, (_, i) => {
      const hour = (now + 1 + i) % 24
      return { hour, ...byHour[hour] }
    })
  }, [hours])
  const peak = Math.max(1, ...bars.map((b) => b.signins + b.failed))
  const shown = bars.find((b) => b.hour === picked)

  const tiles = [
    { label: 'Sign-ins', span: '24h', value: stats.signins24h },
    { label: 'Unique', span: '24h', value: stats.unique24h },
    { label: 'Failed', span: '24h', value: stats.failed24h, alert: stats.failed24h > 0 },
    { label: 'New signups', span: '7d', value: stats.signups7d },
  ]

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-4 sm:p-6">
      <dl className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-4">
        {tiles.map((t) => (
          <div key={t.label} className="flex flex-col-reverse justify-end">
            <dt className="mt-0.5 text-xs text-gray-600">
              {t.label} · {t.span}
            </dt>
            <dd className={cn('text-2xl font-bold tabular-nums text-gray-900', t.alert && 'text-[#C2255C]')}>
              {t.value}
            </dd>
          </div>
        ))}
      </dl>

      <div
        className="mt-5 flex h-[112px] items-stretch border-b border-gray-200 sm:h-[136px]"
        role="group"
        aria-label="Sign-ins by hour, last 24 hours"
      >
        {bars.map((b, i) => {
          const active = picked === b.hour
          const total = b.signins + b.failed
          return (
            <button
              key={b.hour}
              type="button"
              aria-pressed={active}
              aria-label={`${formatClockHour(b.hour)}: ${b.signins} sign-ins, ${b.failed} failed`}
              onClick={() => setPicked(active ? null : b.hour)}
              className="group flex min-w-0 flex-1 cursor-pointer flex-col justify-end px-px outline-none sm:px-1"
            >
              <span
                className={cn(
                  'ds-bar flex w-full flex-col overflow-hidden rounded-t-[5px] transition-opacity group-hover:opacity-100 group-focus-visible:ring-2 group-focus-visible:ring-[#7B2D8E] group-focus-visible:ring-offset-2',
                  shown && !active && 'opacity-35',
                )}
                style={{ '--i': i, height: total ? `${8 + (92 * total) / peak}%` : '4px' } as CSSProperties}
              >
                {b.failed > 0 && <span className="bg-[#C2255C]" style={{ flexGrow: b.failed }} />}
                {b.signins > 0 && <span className="bg-[#7B2D8E]" style={{ flexGrow: b.signins }} />}
                {total === 0 && <span className="flex-1 bg-[#EFE6F2]" />}
              </span>
            </button>
          )
        })}
      </div>
      <div className="mt-1.5 flex text-[11px] tabular-nums text-gray-500" aria-hidden="true">
        {bars
          .filter((_, i) => i % 6 === 0)
          .map((b) => (
            <span key={b.hour} className="flex-1">
              {formatClockHour(b.hour)}
            </span>
          ))}
      </div>
      <p className="mt-3 text-xs leading-relaxed text-gray-600" aria-live="polite">
        {shown
          ? `${formatClockHour(shown.hour)}: ${shown.signins} signed in, ${shown.failed} failed.`
          : 'Purple is sign-ins, red is failed attempts. Tap a bar to read that hour.'}
      </p>
    </section>
  )
}
