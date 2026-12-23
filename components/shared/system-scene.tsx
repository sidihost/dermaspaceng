import type { ReactNode } from 'react'
import { Mail, Phone } from 'lucide-react'
import { DERMASPACE_BRANCHES, DERMASPACE_EMAIL } from '@/lib/system-status'

/** Button styles for the deep purple system pages. */
export const sceneButton = {
  primary:
    'inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white px-7 text-sm font-semibold text-[#5A1D6A] transition-colors hover:bg-[#F3E8F7] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white cursor-pointer',
  secondary:
    'inline-flex h-12 items-center justify-center gap-2 rounded-full border border-[#E9D5FF]/40 px-7 text-sm font-semibold text-white transition-colors hover:border-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-white',
} as const

interface SystemSceneProps {
  /** Square photographic cut-out. Offline it is an inline data URI. */
  artSrc: string
  status: string
  title: string
  description: string
  /** Live note or return time, set under the description. */
  note?: ReactNode
  actions: ReactNode
  children?: ReactNode
}

/**
 * Full-page layout for offline, maintenance and error. It shares the gift card
 * stage: flat deep purple, the card's curve, one large photo. No logo.
 * Server-safe, so /maintenance ships no client code for it.
 */
export function SystemScene({ artSrc, status, title, description, note, actions, children }: SystemSceneProps) {
  return (
    <div className="relative isolate flex min-h-[100svh] w-full flex-col overflow-hidden bg-[#3D1048] text-white">
      <svg aria-hidden="true" viewBox="0 0 1000 600" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 -z-10 hidden h-full w-full lg:block">
        <path d="M560 0 H1000 V600 H560 C480 468 480 132 560 0Z" fill="#4A1558" />
        <path d="M770 0 H1000 V600 H770 C690 468 690 132 770 0Z" fill="#5A1D6A" />
      </svg>
      <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[46svh] w-full lg:hidden">
        <path d="M0 0 H100 V84 C70 100 30 100 0 84Z" fill="#4A1558" />
        <path d="M0 0 H100 V50 C70 66 30 66 0 50Z" fill="#5A1D6A" />
      </svg>

      <div className="flex h-[40svh] min-h-[220px] shrink-0 items-end justify-center overflow-hidden lg:absolute lg:inset-y-0 lg:right-0 lg:h-auto lg:w-1/2 lg:items-center lg:overflow-visible">
        {/* Plain img: next/image would need the network while offline. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={artSrc}
          alt=""
          width={880}
          height={880}
          className="aspect-square h-[min(38svh,88vw)] w-auto max-w-none select-none object-contain lg:h-[min(76svh,44vw)]"
        />
      </div>

      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col px-6 pb-8 pt-10 sm:px-10 lg:px-14 lg:pb-12 lg:pt-14">
        <div className="flex flex-1 flex-col justify-center lg:max-w-[46%]">
          <p className="text-sm font-medium text-[#E9D5FF]">{status}</p>
          <h1 className="mt-3 font-serif text-[40px] font-semibold leading-[1.06] tracking-tight text-balance sm:text-5xl lg:mt-5 lg:text-[68px]">
            {title}
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-[#E9D5FF] text-pretty lg:mt-6 lg:text-lg">
            {description}
          </p>
          {note}
          <div className="mt-7 flex flex-col gap-3 sm:flex-row lg:mt-9">{actions}</div>
          {children}
        </div>

        <address className="mt-10 grid grid-cols-2 gap-x-6 gap-y-5 border-t border-[#E9D5FF]/20 pt-6 text-sm not-italic lg:max-w-[46%]">
          {DERMASPACE_BRANCHES.map((branch) => (
            <div key={branch.name} className="min-w-0">
              <p className="font-semibold">{branch.name}</p>
              <a
                href={branch.phoneHref}
                className="mt-1 inline-flex min-h-8 items-center gap-1.5 whitespace-nowrap text-[13px] text-[#E9D5FF] hover:text-white hover:underline sm:text-sm"
              >
                <Phone className="hidden h-3.5 w-3.5 shrink-0 sm:block" aria-hidden="true" />
                {branch.phoneDisplay}
              </a>
            </div>
          ))}
          <a
            href={`mailto:${DERMASPACE_EMAIL}`}
            className="col-span-2 inline-flex w-fit items-center gap-2 text-[#E9D5FF] hover:text-white hover:underline"
          >
            <Mail className="h-4 w-4 shrink-0" aria-hidden="true" />
            {DERMASPACE_EMAIL}
          </a>
        </address>
      </div>
    </div>
  )
}
