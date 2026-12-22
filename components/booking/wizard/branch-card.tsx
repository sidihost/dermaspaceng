'use client'

import { Check, MapPin } from 'lucide-react'
import type { ReactNode } from 'react'

// Selectable branch card used by the booking wizard and the
// consultation flow. Leads with the branch's own photography so the
// choice feels like picking a place, not a row in a list. Photo sits
// left on phones (keeps both branches above the fold) and on top from
// `sm` up. Selection is a 2px brand border plus a filled check.
// HD photography of our two studios (also used on the homepage
// locations section). Preferred over the admin-uploaded `image_url`,
// which is a low-resolution phone photo for both branches today.
const BRANCH_PHOTOS: Record<string, string> = {
  vi: '/images/spaces-hd/vi-reception-area.jpg',
  ikoyi: '/images/spaces-hd/ikoyi-reception.jpg',
}

export function branchPhoto(
  id: string | null | undefined,
  fallback?: string | null,
): string | null {
  return (id && BRANCH_PHOTOS[id]) || fallback || null
}

interface BranchCardProps {
  name: string
  address: string
  image?: string | null
  selected: boolean
  onSelect: () => void
  children?: ReactNode
}

export function BranchCard({
  name,
  address,
  image,
  selected,
  onSelect,
  children,
}: BranchCardProps) {
  return (
    <div
      className={[
        'group relative flex h-full overflow-hidden rounded-2xl border-2 bg-white transition-colors sm:flex-col',
        selected
          ? 'border-[#7B2D8E]'
          : 'border-gray-100 hover:border-[#7B2D8E]/30',
      ].join(' ')}
    >
      {/* Whole-card hit area; links inside `children` sit above it. */}
      <button
        type="button"
        onClick={onSelect}
        aria-pressed={selected}
        className="absolute inset-0 z-0 rounded-2xl focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]"
      >
        <span className="sr-only">
          {selected ? `${name} selected` : `Choose ${name}`}
        </span>
      </button>

      <div className="pointer-events-none relative w-28 shrink-0 bg-[#F7F2FA] sm:aspect-[16/10] sm:w-full">
        {image ? (
          // Plain <img>: branch photos can come from admin-managed URLs
          // on hosts next/image isn't configured for.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={image}
            alt={`Dermaspace ${name}`}
            className="absolute inset-0 h-full w-full object-cover"
            loading="lazy"
          />
        ) : (
          <span className="absolute inset-0 flex items-center justify-center text-[#7B2D8E]">
            <MapPin className="h-6 w-6" aria-hidden="true" />
          </span>
        )}
      </div>

      <div className="pointer-events-none relative min-w-0 flex-1 p-4 pr-11 sm:p-5 sm:pr-12">
        <p className="text-[15px] font-semibold text-gray-900 sm:text-base">{name}</p>
        <p className="mt-1 text-[12.5px] leading-relaxed text-gray-500">{address}</p>
        {children ? <div className="mt-3">{children}</div> : null}
      </div>

      <span
        aria-hidden="true"
        className={[
          'pointer-events-none absolute right-3 top-3 flex h-6 w-6 items-center justify-center rounded-full border-2 transition-colors',
          selected
            ? 'border-[#7B2D8E] bg-[#7B2D8E] text-white'
            : 'border-gray-200 bg-white text-transparent',
        ].join(' ')}
      >
        <Check className="h-3.5 w-3.5" strokeWidth={3} />
      </span>
    </div>
  )
}
