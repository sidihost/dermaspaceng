'use client'

import { useEffect, useState } from 'react'
import { Playfair_Display } from 'next/font/google'
import Link from 'next/link'
import { ArrowRight, Check, Loader2, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { SplitText } from '@/components/motion/split-text'

/** True italic for the accent word, loaded only on the pages that use it. */
const accent = Playfair_Display({ subsets: ['latin'], style: 'italic', weight: '600', display: 'swap' })

export const DERMASPACE_LOGO =
  'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Dermaspace-9.png-EdcQ7u5ESh5sPzpgMsL9Sep8NnY0iu.webp'

/** Our own rooms, photographed at the spa. */
const PHOTOS = {
  armchairs: { src: '/images/auth/armchairs.webp', focus: 'object-[50%_30%]' },
  reception: { src: '/images/auth/reception.webp', focus: 'object-[40%_22%] lg:object-[34%_50%]' },
  treatmentRoom: { src: '/images/auth/treatment-room.webp', focus: 'object-[60%_88%]' },
} as const

export type AuthPhotoName = keyof typeof PHOTOS

export const SIGN_IN_PHOTOS: AuthPhotoName[] = ['reception', 'armchairs', 'treatmentRoom']

const HOLD_MS = 6500

/** Heading in the house style: plain words, then one accent word in italics. */
export function AccentTitle({
  plain,
  accentText,
  onDark,
}: {
  plain: string
  accentText: string
  onDark?: boolean
}) {
  return (
    <>
      <SplitText>{plain}</SplitText>{' '}
      <SplitText
        start={plain.length}
        className={cn(accent.className, 'text-[1.12em]', onDark ? 'text-[#DCC3E6]' : 'text-[#7B2D8E]')}
      >
        {accentText}
      </SplitText>
    </>
  )
}

/** Walks through the list, one photo at a time. Stays on the first when motion is reduced. */
export function useRotatingPhoto(names: AuthPhotoName[]): AuthPhotoName {
  const [at, setAt] = useState(0)
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // Fetch the next photo during the hold, so the wipe never shows a gap.
    const to = (at + 1) % names.length
    const next = new Image()
    next.src = PHOTOS[names[to]].src
    let live = true
    const t = setTimeout(() => {
      next.decode().then(
        () => live && setAt(to),
        () => {},
      )
    }, HOLD_MS)
    return () => {
      live = false
      clearTimeout(t)
    }
  }, [at, names])
  return names[at]
}

/** A photo that wipes in over the one before it, then drifts slowly. */
export function AuthPhoto({
  name,
  className,
  focus,
}: {
  name: AuthPhotoName
  className?: string
  /** Overrides which part of the photo stays in view. */
  focus?: string
}) {
  const [shown, setShown] = useState<{ now: AuthPhotoName; before?: AuthPhotoName }>({ now: name })
  if (shown.now !== name) setShown({ now: name, before: shown.now })
  const layers = shown.before ? [shown.before, shown.now] : [shown.now]
  return (
    <div className={cn('relative overflow-hidden bg-[#EFE6F2]', className)} aria-hidden="true">
      {layers.map((layer) => (
        <div
          key={layer}
          className={cn('absolute inset-0 overflow-hidden', layer === shown.now && 'ds-photo-in')}
        >
          <img
            src={PHOTOS[layer].src}
            alt=""
            className={cn('ds-photo h-full w-full object-cover', focus ?? PHOTOS[layer].focus)}
          />
        </div>
      ))}
    </div>
  )
}

/** Phone and tablet: the logo, then a slim photo. */
export function AuthBand({ photo }: { photo: AuthPhotoName }) {
  return (
    <div className="px-4 pt-4 sm:mx-auto sm:max-w-xl sm:pt-6 lg:hidden">
      <Link href="/" className="flex justify-center" aria-label="Dermaspace home">
        <img src={DERMASPACE_LOGO} alt="Dermaspace" className="h-8 w-auto" />
      </Link>
      <AuthPhoto name={photo} className="mt-4 h-[116px] rounded-[20px] sm:h-[190px]" />
    </div>
  )
}

const FACTS = [
  ['12k+', 'Treatments'],
  ['4.9', 'Avg rating'],
  ['24/7', 'Derma AI'],
]

/** Desktop side panel: one real photo of the spa over a solid caption block. */
export function AuthPanel({ photo, children }: { photo: AuthPhotoName; children: React.ReactNode }) {
  return (
    <aside className="relative hidden bg-white lg:block">
      {/* Stays in view, whole, while a tall form scrolls beside it. */}
      <div className="sticky top-[68px] h-[calc(100vh-116px)] min-h-[600px] p-4 pl-0">
        <div className="flex h-full flex-col overflow-hidden rounded-[28px] bg-[#4A1458] text-white">
          <AuthPhoto name={photo} className="min-h-0 flex-1" />
          <div className="px-10 pb-9 pt-8 xl:px-12">
            {children}
            <dl className="mt-7 grid max-w-md grid-cols-3 gap-5 border-t border-white/15 pt-6">
              {FACTS.map(([value, label]) => (
                <div key={label} className="flex flex-col-reverse justify-end">
                  <dt className="mt-1.5 text-xs text-white/75">{label}</dt>
                  <dd className="text-2xl font-bold leading-none">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
    </aside>
  )
}

/** Desktop only: a tall photo beside the short pages. Pair with `lg:mr-[50%]` on the content. */
export function AuthSidePhoto({ name }: { name: AuthPhotoName }) {
  return (
    <div className="absolute inset-y-0 right-0 hidden w-1/2 p-4 lg:block">
      <AuthPhoto name={name} className="h-full rounded-[28px]" />
    </div>
  )
}

/** Main action on the account pages. */
export function AuthButton({
  busy,
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return (
    <button {...props} aria-busy={busy} className={cn('ds-btn text-sm font-semibold', className)}>
      {children}
      <AuthButtonDisc busy={busy} />
    </button>
  )
}

export function AuthButtonDisc({ busy }: { busy?: boolean }) {
  return (
    <span className="ds-btn-disc" aria-hidden="true">
      {busy ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : (
        <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.75} />
      )}
    </span>
  )
}

/** A padlock inside a ring that fills as the code is typed. */
export function CodeRing({ filled, total }: { filled: number; total: number }) {
  const full = filled >= total
  return (
    <div className="relative mx-auto mb-5 h-[84px] w-[84px]" aria-hidden="true">
      <svg viewBox="0 0 84 84" className="h-full w-full -rotate-90">
        <circle cx="42" cy="42" r="38" fill="none" stroke="#EFE6F2" strokeWidth="5" />
        <circle
          className="ds-code-ring"
          cx="42"
          cy="42"
          r="38"
          fill="none"
          stroke="#7B2D8E"
          strokeWidth="5"
          strokeLinecap="round"
          pathLength={1}
          strokeDasharray="1 2"
          strokeDashoffset={1 - Math.min(1, filled / total)}
          opacity={filled ? 1 : 0}
        />
      </svg>
      <span
        key={full ? 'full' : 'open'}
        className="ds-pop absolute inset-[13px] grid place-items-center rounded-full bg-[#7B2D8E] text-white"
      >
        {full ? <Check className="h-6 w-6" strokeWidth={3} /> : <Lock className="h-6 w-6" strokeWidth={2.25} />}
      </span>
    </div>
  )
}
