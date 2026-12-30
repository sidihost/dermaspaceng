'use client'

import { BellRing } from 'lucide-react'
import { LogoButterfly } from '@/components/previews/preview-parts'
import { HomeScreenSteps } from './home-screen-steps'

/**
 * The notification opt-in: a small picture of the reminder arriving on a
 * phone, then the ask, then one clear button. Flat plum and its tints; no
 * shadows, gradients, sparkle or zap icons.
 */
export function PushPromptCard({
  mode = 'browser',
  now,
  busy,
  onEnable,
  onDismiss,
}: {
  /** `ios-install` swaps the button for the Home Screen steps. */
  mode?: 'browser' | 'ios-install'
  now: Date
  busy: boolean
  onEnable: () => void
  onDismiss: () => void
}) {
  const day = now.toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long' })
  const time = now.toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit', hour12: false })
  return (
    <div className="max-h-[calc(100dvh-176px)] overflow-y-auto rounded-2xl border border-[#E4D3EC] bg-white p-2.5">
      {/* An example reminder on a lock screen. Decorative: the text below says it. */}
      <div aria-hidden="true" className="relative overflow-hidden rounded-xl bg-[#7B2D8E] px-3 pb-3 pt-3 text-center text-white">
        <LogoButterfly className="pointer-events-none absolute -right-7 -top-6 w-32 text-[#8A419C]" />
        <LogoButterfly className="pointer-events-none absolute -bottom-9 -left-9 w-28 -scale-x-100 text-[#8A419C]" />
        <p className="relative text-[11px] font-medium leading-tight text-[#F1E6F5]">{day}</p>
        <p className="relative mt-0.5 text-[32px] font-semibold leading-none tabular-nums tracking-tight">{time}</p>
        <div className="relative mt-3">
          <div className="relative z-[2] flex items-center gap-2.5 rounded-xl bg-white p-2 text-left">
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[#7B2D8E] text-white">
              <LogoButterfly className="w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-baseline justify-between gap-2">
                <span className="truncate text-[12px] font-semibold leading-tight text-gray-900">Facial tomorrow</span>
                <span className="shrink-0 text-[10px] text-gray-500">now</span>
              </span>
              <span className="mt-0.5 block truncate text-[11px] leading-tight text-gray-600">10:00 at Victoria Island</span>
            </span>
          </div>
          <div className="relative z-[1] mx-2.5 -mt-2 h-3.5 rounded-b-xl bg-[#DFC6EA]" />
          <div className="mx-5 -mt-2 h-3.5 rounded-b-xl bg-[#B98ACB]" />
        </div>
      </div>

      <div className="px-2 pb-0.5 pt-3.5 text-center">
        <p className="text-balance text-[15px] font-semibold leading-snug text-gray-900">
          Get a ping before your visit
        </p>
        <p className="mx-auto mt-1 max-w-[30ch] text-pretty text-[12px] leading-snug text-gray-600">
          Booking confirmations, reminders and replies from your therapist.
        </p>
        {mode === 'ios-install' ? (
          <div className="mt-3 rounded-xl bg-[#FAF6FB] p-3 text-left text-[12px] leading-snug text-gray-700">
            <p className="font-semibold text-gray-900">On iPhone and iPad, add Dermaspace first</p>
            <div className="mt-2"><HomeScreenSteps /></div>
          </div>
        ) : (
          <button
            type="button"
            onClick={onEnable}
            disabled={busy}
            className="mt-3 flex min-h-11 w-full items-center justify-center gap-2 rounded-full bg-[#7B2D8E] px-4 text-[13px] font-semibold text-white outline-none transition-colors hover:bg-[#5A1D6A] focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 disabled:opacity-60"
          >
            <BellRing className="size-4 shrink-0" aria-hidden="true" />
            {busy ? 'Turning on…' : 'Turn on notifications'}
          </button>
        )}
        <button
          type="button"
          onClick={onDismiss}
          className="flex min-h-11 w-full items-center justify-center rounded-full text-[13px] font-medium text-gray-700 outline-none transition-colors hover:text-[#7B2D8E] focus-visible:ring-2 focus-visible:ring-[#7B2D8E]"
        >
          {mode === 'ios-install' ? 'Got it' : 'Not now'}
        </button>
      </div>
    </div>
  )
}
