import Link from 'next/link'
import { ArrowRight, Bell, Check } from 'lucide-react'
import { LogoButterfly, motion } from '@/components/previews/preview-parts'

export interface AttentionItem {
  label: string
  count: number
  href: string
  sub: string
}

/**
 * The dashboard's to-do list. Items arrive most urgent first: the first
 * row is solid purple, the rest are white.
 */
export function AttentionPanel({ items }: { items: AttentionItem[] }) {
  const total = items.reduce((sum, item) => sum + item.count, 0)
  const first = items[0]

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
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item, index) => {
            const urgent = index === 0
            return (
              <li key={item.href} className="flex">
                <Link
                  href={item.href}
                  className={`group relative flex w-full items-center gap-3 overflow-hidden rounded-2xl p-3 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 ${
                    urgent
                      ? 'bg-[#7B2D8E] text-white hover:bg-[#6B2580]'
                      : 'border border-[#7B2D8E]/15 bg-white text-gray-900 hover:border-[#7B2D8E]/50'
                  }`}
                >
                  {urgent && (
                    <LogoButterfly className={`pointer-events-none absolute right-10 top-1/2 w-14 -translate-y-1/2 text-white/15`} />
                  )}
                  <span
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-xl font-semibold tabular-nums ${
                      urgent ? 'bg-white text-[#7B2D8E]' : 'bg-[#F6EEF9] text-[#7B2D8E]'
                    }`}
                  >
                    {item.count.toLocaleString()}
                  </span>
                  <span className="relative min-w-0 flex-1">
                    <span className="block text-[13.5px] font-semibold leading-snug">{item.label}</span>
                    <span className={`mt-0.5 block text-[11.5px] leading-snug ${urgent ? 'text-white/75' : 'text-gray-500'}`}>
                      {item.sub}
                    </span>
                  </span>
                  <ArrowRight
                    className={`relative h-4 w-4 shrink-0 transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none ${urgent ? 'text-white' : 'text-[#7B2D8E]'}`}
                    aria-hidden
                  />
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
