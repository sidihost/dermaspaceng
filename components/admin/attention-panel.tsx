import Link from 'next/link'
import { ArrowRight, Bell, Check, type LucideIcon } from 'lucide-react'
import { LogoButterfly, motion } from '@/components/previews/preview-parts'

export interface AttentionItem {
  label: string
  count: number
  href: string
  sub: string
  action: string
  icon: LucideIcon
}

/**
 * The dashboard's to-do list. Items arrive most urgent first: the first
 * gets the large purple card, the rest sit beside it as quieter rows.
 */
export function AttentionPanel({ items }: { items: AttentionItem[] }) {
  const total = items.reduce((sum, item) => sum + item.count, 0)
  const [first, ...rest] = items
  // With one other item, its row becomes a second tall card on wide screens.
  const solo = rest.length === 1

  return (
    <section aria-labelledby="attention-heading">
      <div className="mb-3 flex items-center justify-between gap-3 sm:mb-4">
        <div className="flex items-center gap-2">
          <Bell className="h-4 w-4 text-[#7B2D8E]" aria-hidden />
          <h2 id="attention-heading" className="text-[15px] font-semibold text-gray-900">
            Needs your attention
          </h2>
        </div>
        {total > 0 && (
          <p className="text-xs font-medium text-gray-500">
            <span className="font-semibold tabular-nums text-[#7B2D8E]">{total.toLocaleString()}</span> to do
          </p>
        )}
      </div>

      {!first ? (
        <div className="relative flex items-center gap-4 overflow-hidden rounded-3xl bg-[#F6EEF9] p-5">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#7B2D8E] text-white">
            <Check className="h-6 w-6" aria-hidden />
          </span>
          <div className="relative z-10">
            <p className="text-base font-semibold text-gray-900">You&apos;re all caught up</p>
            <p className="mt-0.5 text-[13px] text-gray-600">Nothing is waiting on you right now.</p>
          </div>
          <LogoButterfly className={`absolute -right-3 top-2 w-24 text-[#E3CCEC] ${motion.flutter}`} />
        </div>
      ) : (
        <div className={`grid gap-3 ${rest.length ? 'lg:grid-cols-[1.1fr_1fr]' : ''}`}>
          <Link
            href={first.href}
            className="group relative flex min-h-[220px] flex-col justify-between overflow-hidden rounded-3xl bg-[#7B2D8E] p-5 text-white outline-none transition-colors hover:bg-[#6B2580] focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 sm:p-6"
          >
            <span aria-hidden className="pointer-events-none absolute -right-14 -top-16 h-56 w-56 rounded-full border border-white/15" />
            <span aria-hidden className="pointer-events-none absolute -right-6 -top-8 h-40 w-40 rounded-full bg-white/[0.07]" />
            <LogoButterfly className={`pointer-events-none absolute right-6 top-7 w-20 text-[#E9D5F2] sm:w-24 ${motion.flutter}`} />

            <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15">
              <first.icon className="h-5 w-5" aria-hidden />
            </span>

            <span className="relative mt-5 block">
              <span className="block text-6xl font-semibold leading-none tracking-tight tabular-nums">
                {first.count.toLocaleString()}
              </span>
              <span className="mt-3 block text-lg font-semibold">{first.label}</span>
              <span className="mt-1 block text-[13px] text-white/75">{first.sub}</span>
            </span>

            <span className="relative mt-5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-white text-sm font-semibold text-[#7B2D8E] sm:w-auto sm:self-start sm:px-6">
              {first.action}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1 motion-reduce:transform-none" aria-hidden />
            </span>
          </Link>

          {rest.length > 0 && (
            <ul className="flex flex-col gap-3">
              {rest.map((item) => (
                <li key={item.href} className="flex flex-1">
                  <Link
                    href={item.href}
                    className={`group relative flex w-full items-center gap-4 rounded-3xl border border-[#7B2D8E]/15 bg-white p-3 pr-4 outline-none transition-colors hover:border-[#7B2D8E]/50 focus-visible:ring-2 focus-visible:ring-[#7B2D8E] ${solo ? 'lg:flex-col lg:items-start lg:justify-between lg:p-6' : ''}`}
                  >
                    <span className={`flex min-h-[84px] w-[84px] shrink-0 flex-col items-center justify-center self-stretch rounded-2xl bg-[#F6EEF9] text-[#7B2D8E] ${solo ? 'lg:h-32 lg:w-32 lg:self-start' : ''}`}>
                      <item.icon className="h-4 w-4" aria-hidden />
                      <span className={`mt-1.5 text-[30px] font-semibold leading-none tabular-nums ${solo ? 'lg:text-6xl' : ''}`}>
                        {item.count.toLocaleString()}
                      </span>
                    </span>
                    <span className={`min-w-0 flex-1 ${solo ? 'lg:flex-none' : ''}`}>
                      <span className={`block text-[15px] font-semibold leading-snug text-gray-900 ${solo ? 'lg:text-lg' : ''}`}>{item.label}</span>
                      <span className="mt-1 block text-xs leading-relaxed text-gray-500">{item.sub}</span>
                    </span>
                    <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#7B2D8E] text-white ${solo ? 'lg:absolute lg:bottom-6 lg:right-6' : ''}`}>
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  )
}
