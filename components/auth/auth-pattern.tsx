'use client'

import { Playfair_Display } from 'next/font/google'
import Link from 'next/link'
import { ArrowRight, Loader2 } from 'lucide-react'
import { cn } from '@/lib/utils'
import { petalPath, beadPath, circlePath, PATTERN as C } from '@/lib/pattern-rings'
import { Mandala, ScallopEdge } from '@/components/pattern/mandala'
import { Butterfly, type ButterflyMood } from '@/components/pattern/butterfly'
import { SplitText } from '@/components/pattern/split-text'

/** True italic for the accent word, loaded only on the pages that use it. */
const accent = Playfair_Display({ subsets: ['latin'], style: 'italic', weight: '600', display: 'swap' })

export const DERMASPACE_LOGO =
  'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Dermaspace-9.png-EdcQ7u5ESh5sPzpgMsL9Sep8NnY0iu.webp'

/** Heading in the house style: plain words, then one accent word in italics. */
export function AccentTitle({
  plain,
  accentText,
  gold,
}: {
  plain: string
  accentText: string
  gold?: boolean
}) {
  return (
    <>
      <SplitText>{plain}</SplitText>{' '}
      <SplitText
        start={plain.length}
        className={cn(accent.className, 'text-[1.12em]', gold ? 'text-[#F0B44C]' : 'text-[#7B2D8E]')}
      >
        {accentText}
      </SplitText>
    </>
  )
}

/** Phone and tablet: short patterned band with the logo tab. */
export function AuthBand({ mood }: { mood: ButterflyMood }) {
  return (
    <div className="relative h-[150px] w-full overflow-hidden bg-[#7B2D8E] sm:h-[180px] lg:hidden">
      <Mandala variant="night" className="absolute left-[70%] top-[54%] -ml-[230px] -mt-[230px] w-[460px]">
        <Butterfly mood={mood} className="w-[41%]" />
      </Mandala>
      <Link
        href="/"
        aria-label="Dermaspace home"
        className="absolute left-0 top-0 rounded-br-[22px] bg-white py-3 pl-4 pr-5"
      >
        <img src={DERMASPACE_LOGO} alt="Dermaspace" className="h-8 w-auto" />
      </Link>
      <ScallopEdge className="bottom-0" />
    </div>
  )
}

/** Desktop side panel. */
export function AuthPanel({ mood }: { mood: ButterflyMood }) {
  return (
    <aside className="relative hidden bg-[#4A1458] text-white lg:block">
      {/* Stays in view, whole, while a tall form scrolls beside it. */}
      <div className="sticky top-[68px] flex h-[calc(100vh-116px)] min-h-[600px] flex-col overflow-hidden bg-[#7B2D8E]">
        <div className="relative min-h-0 flex-1 overflow-hidden">
          <Mandala variant="night" className="absolute left-1/2 top-[47%] -ml-[400px] -mt-[400px] w-[800px]">
            <Butterfly mood={mood} className="w-[45%]" />
          </Mandala>
        </div>
        <div className="relative z-10 bg-[#4A1458] px-12 pb-9 pt-7">
          <ScallopEdge color="#4A1458" className="-top-[7px]" />
          <h2 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight xl:text-5xl">
            <AccentTitle plain="Skincare," accentText="sorted." gold />
          </h2>
          <p className="mt-3 max-w-md text-pretty text-base leading-relaxed text-white/85">
            Personalised treatments, expert dermatologists, and a regimen that fits your life — all in one
            place.
          </p>
          <dl className="mt-6 grid max-w-md grid-cols-3 gap-5">
            {[
              ['12k+', 'Treatments'],
              ['4.9', 'Avg rating'],
              ['24/7', 'Derma AI'],
            ].map(([value, label]) => (
              <div key={label} className="flex flex-col-reverse border-l-2 border-[#F0B44C] pl-3.5">
                <dt className="mt-1.5 text-xs text-white/70">{label}</dt>
                <dd className="text-2xl font-bold leading-none">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </aside>
  )
}

/** Main action on the sign-in pages. */
export function AuthButton({
  busy,
  children,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & { busy?: boolean }) {
  return (
    <button {...props} aria-busy={busy} className={cn('ds-btn text-sm font-semibold', className)}>
      {children}
      <span className="ds-btn-disc" aria-hidden="true">
        {busy ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : (
          <ArrowRight className="h-3.5 w-3.5" strokeWidth={2.75} />
        )}
      </span>
    </button>
  )
}

/** Half mandalas on both sides of the narrow auth pages. Desktop only. */
export function AuthSides() {
  return (
    <div className="pointer-events-none absolute inset-0 hidden overflow-hidden lg:block" aria-hidden="true">
      <Mandala variant="garland" className="absolute left-0 top-1/2 -ml-[330px] -mt-[330px] w-[660px]" />
      <Mandala variant="bloom" className="absolute left-full top-1/2 -ml-[330px] -mt-[330px] w-[660px]" />
    </div>
  )
}

/** A flower with one petal per character: it opens as the code is typed. */
export function CodeFlower({ filled, total }: { filled: number; total: number }) {
  return (
    <svg
      viewBox="-100 -100 200 200"
      className="ds-code-flower mx-auto mb-4 h-[124px] w-[124px]"
      data-full={filled >= total}
      aria-hidden="true"
    >
      <path className="ds-code-beads" d={beadPath(93, 28, 2.6)} fill={C.gold} />
      <g className="ds-code-petals">
        {Array.from({ length: total }, (_, i) => (
          <path
            key={i}
            className="ds-code-petal"
            data-lit={i < filled}
            d={petalPath(26, 84, total, 'all', { width: 0.86, offset: i }).split('Z')[0] + 'Z'}
          />
        ))}
      </g>
      <path d={circlePath(33)} fill="#fff" />
      <path d={circlePath(28)} fill={C.plum} />
      <path
        d="M-7 -3V-8a7 7 0 0 1 14 0v5"
        fill="none"
        stroke={C.gold}
        strokeWidth="4"
        strokeLinecap="round"
      />
      <rect x="-11.5" y="-4" width="23" height="17" rx="4.5" fill={C.ivory} />
      <circle cy="3.5" r="2.6" fill={C.plum} />
      <rect x="-1.2" y="3.5" width="2.4" height="5" rx="1.2" fill={C.plum} />
    </svg>
  )
}
