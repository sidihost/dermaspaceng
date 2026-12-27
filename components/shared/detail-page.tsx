import type { ReactNode } from 'react'
import { Check, X } from 'lucide-react'

/**
 * Building blocks for detail pages (gift cards, consultations). Flat brand
 * colour, hairlines, no gradients or shadows. Rules: components/gift-cards/DESIGN.md
 */

/** Brand-purple opening block. `children` sit left, `aside` on the darker curve. */
export function DetailStage({ children, aside, asideClassName = 'lg:grid-cols-[1.15fr_1fr]' }: { children: ReactNode; aside?: ReactNode; asideClassName?: string }) {
  return (
    <header className="relative overflow-hidden rounded-2xl bg-[#7B2D8E] text-white">
      <svg aria-hidden viewBox="0 0 1000 500" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block">
        <path d="M530 0 H1000 V500 H530 C470 390 470 110 530 0Z" fill="#6B2480" />
        <path d="M800 0 H1000 V500 H800 C740 390 740 110 800 0Z" fill="#5A1D6A" />
      </svg>
      <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full lg:hidden">
        <path d="M0 56 C30 46 70 46 100 56 V100 H0Z" fill="#6B2480" />
      </svg>
      <div className={`relative grid items-center gap-4 px-5 py-4 sm:px-6 sm:py-5 lg:gap-8 ${aside ? asideClassName : ''}`}>
        <div className="min-w-0">{children}</div>
        {aside}
      </div>
    </header>
  )
}

export function DetailPanel({ title, action, children, className = '' }: { title: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`min-w-0 rounded-2xl border border-gray-200 bg-white p-4 sm:p-5 ${className}`}>
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2.5">
        <h2 className="text-base font-semibold tracking-tight text-gray-900">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  )
}

export function DetailField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-4 border-t border-gray-100 py-2.5 first:border-t-0 first:pt-0 last:pb-0">
      <dt className="shrink-0 text-xs sm:text-sm text-gray-500">{label}</dt>
      <dd className="min-w-0 text-right text-xs sm:text-sm font-medium text-gray-900 [overflow-wrap:anywhere]">{children || '—'}</dd>
    </div>
  )
}

export type DetailStep = { label: string; detail: string; state: 'done' | 'waiting' | 'stopped' }

export function DetailSteps({ steps, label }: { steps: DetailStep[]; label: string }) {
  return (
    <ol aria-label={label} className={`grid ${steps.length === 3 ? 'lg:grid-cols-3' : steps.length === 5 ? 'lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
      {steps.map((step, i) => {
        const line = step.state === 'done' && steps[i + 1]?.state === 'done' ? 'bg-primary' : 'bg-gray-200'
        return (
          <li key={step.label} className="relative flex gap-3 pb-4 last:pb-0 lg:block lg:pb-0 lg:pr-4">
            {i < steps.length - 1 && (
              <>
                <span aria-hidden className={`absolute bottom-0 left-[13px] top-7 w-0.5 lg:hidden ${line}`} />
                <span aria-hidden className={`absolute left-7 right-0 top-[13px] hidden h-0.5 lg:block ${line}`} />
              </>
            )}
            <span aria-hidden className={`relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${step.state === 'done' ? 'bg-primary text-white' : step.state === 'stopped' ? 'bg-derma-900 text-white' : 'border-2 border-gray-200 bg-white'}`}>
              {step.state === 'done' ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : step.state === 'stopped' ? <X className="h-3.5 w-3.5" strokeWidth={3} /> : <span className="h-1.5 w-1.5 rounded-full bg-gray-300" />}
            </span>
            <div className="min-w-0 lg:mt-2">
              <p className="text-sm font-semibold text-gray-900">
                {step.label}
                <span className="sr-only">{step.state === 'done' ? ', done' : step.state === 'stopped' ? ', stopped' : ', waiting'}</span>
              </p>
              <p className="mt-0.5 text-xs text-gray-500 first-letter:uppercase">{step.detail}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
}
