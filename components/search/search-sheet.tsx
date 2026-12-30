'use client'

import { useId, useLayoutEffect, useRef } from 'react'
import * as Dialog from '@radix-ui/react-dialog'
import Link from 'next/link'
import {
  CalendarCheck,
  CalendarClock,
  ChevronRight,
  Flower2,
  Gift,
  Heart,
  LayoutDashboard,
  Leaf,
  MessageCircle,
  Wallet,
  X,
} from 'lucide-react'
import { ConcernPhotos, RecentSearches, SearchAnswers, SearchField, walkResults } from './search-parts'
import { useServiceSearch } from './use-service-search'

const SHORTCUTS = [
  { icon: CalendarClock, label: 'Bookings', href: '/dashboard/bookings' },
  { icon: Wallet, label: 'Wallet', href: '/dashboard/wallet' },
  { icon: Heart, label: 'Favourites', href: '/dashboard?tab=favorites' },
  { icon: LayoutDashboard, label: 'Account', href: '/dashboard' },
]

const LINKS = [
  { icon: CalendarCheck, label: 'Book a visit', href: '/booking' },
  { icon: MessageCircle, label: 'Free consultation', href: '/consultation' },
  { icon: Flower2, label: 'All treatments', href: '/services' },
  { icon: Gift, label: 'Packages', href: '/packages' },
  { icon: Leaf, label: 'Membership', href: '/membership' },
]

function SheetBody({ signedIn, close }: { signedIn: boolean; close: () => void }) {
  const search = useServiceSearch()
  const inputId = useId()
  const row = 'outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7B2D8E]'

  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={walkResults}>
      <div className="shrink-0 px-5 pb-4 pt-2">
        <div className="flex items-center justify-between">
          <Dialog.Title className="text-[22px] font-bold leading-tight tracking-tight text-gray-900">
            What can we <span className="font-serif italic text-[#7B2D8E]">help with?</span>
          </Dialog.Title>
          <Dialog.Close
            aria-label="Close search"
            className="-mr-2 grid size-11 place-items-center rounded-full text-gray-700 outline-none hover:bg-[#F6EEF9] focus-visible:ring-2 focus-visible:ring-[#7B2D8E]"
          >
            <X className="size-5" aria-hidden="true" />
          </Dialog.Close>
        </div>
        <SearchField search={search} id={inputId} autoFocus className="mt-2 h-13" />
      </div>

      {/* Dragging the list puts the keyboard away, so its last rows can be reached. */}
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-6 pt-1"
        onTouchMove={() => {
          const el = document.activeElement
          if (el instanceof HTMLInputElement) el.blur()
        }}
      >
        {search.status === 'idle' ? (
          <div className="space-y-7">
            <RecentSearches search={search} />

            <section aria-label="Ideas">
              <h3 className="mb-3 text-[15px] font-semibold text-gray-900">Start with how you feel</h3>
              <ConcernPhotos search={search} />
            </section>

            {signedIn && (
              <section aria-label="Your account">
                <h3 className="mb-3 text-[15px] font-semibold text-gray-900">Yours</h3>
                <ul className="grid grid-cols-4 gap-2">
                  {SHORTCUTS.map(({ icon: Icon, label, href }) => (
                    <li key={label}>
                      <Link
                        href={href}
                        onClick={close}
                        className={`flex flex-col items-center gap-1.5 rounded-2xl bg-[#F6EEF9] px-1 py-3 text-[#7B2D8E] ${row}`}
                      >
                        <Icon className="size-5" strokeWidth={1.75} aria-hidden="true" />
                        <span className="text-[13px] font-medium text-gray-900">{label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <ul className="divide-y divide-[#F1E8F5] border-y border-[#F1E8F5]">
              {LINKS.map(({ icon: Icon, label, href }) => (
                <li key={label}>
                  <Link
                    href={href}
                    onClick={close}
                    className={`flex items-center gap-3 rounded-xl py-3.5 text-[15px] font-medium text-gray-900 ${row}`}
                  >
                    <Icon className="size-5 text-[#7B2D8E]" strokeWidth={1.75} aria-hidden="true" />
                    <span className="flex-1">{label}</span>
                    <ChevronRight className="size-4 text-gray-400" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <SearchAnswers
            search={search}
            onOpen={() => {
              search.remember()
              close()
            }}
          />
        )}
      </div>
    </div>
  )
}

/** Search on phones, opened from the bottom bar. */
export function SearchSheet({
  open,
  onClose,
  signedIn,
}: {
  open: boolean
  onClose: () => void
  signedIn: boolean
}) {
  // The field takes focus as the sheet mounts, which is what raises the phone
  // keyboard, so note who had it before that.
  const opener = useRef<HTMLElement | null>(null)
  useLayoutEffect(() => {
    if (open) opener.current = document.activeElement as HTMLElement | null
  }, [open])

  return (
    <Dialog.Root open={open} onOpenChange={(next) => !next && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-black/40 data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:animate-in data-[state=open]:fade-in-0 motion-reduce:animate-none md:hidden" />
        <Dialog.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => {
            e.preventDefault()
            opener.current?.focus({ preventScroll: true })
          }}
          className="fixed inset-x-0 bottom-0 z-[60] flex h-[88dvh] flex-col overflow-hidden rounded-t-3xl bg-white pb-[env(safe-area-inset-bottom)] outline-none duration-300 data-[state=closed]:animate-out data-[state=closed]:slide-out-to-bottom data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom motion-reduce:animate-none md:hidden"
        >
          <div className="mx-auto mt-3 h-1 w-10 shrink-0 rounded-full bg-[#D9B8E6]" aria-hidden="true" />
          <SheetBody signedIn={signedIn} close={onClose} />
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
