'use client'

import { Playfair_Display } from 'next/font/google'
import Link from 'next/link'
import { ArrowRight, Check, Loader2, Lock } from 'lucide-react'
import { cn } from '@/lib/utils'
import { AuthArt, type AuthSceneName } from '@/components/auth/auth-art'
import { SplitText } from '@/components/motion/split-text'

/** True italic for the accent word, loaded only on the pages that use it. */
const accent = Playfair_Display({ subsets: ['latin'], style: 'italic', weight: '600', display: 'swap' })

export const DERMASPACE_LOGO =
  'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/Dermaspace-9.png-EdcQ7u5ESh5sPzpgMsL9Sep8NnY0iu.webp'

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

/** Phone and tablet: the logo, then a strip of the picture (`slim` on the longest page). */
export function AuthBand({ scene, slim }: { scene: AuthSceneName; slim?: boolean }) {
  return (
    <div className="px-4 pt-4 sm:mx-auto sm:max-w-xl sm:pt-6 lg:hidden">
      <Link href="/" className="flex justify-center" aria-label="Dermaspace home">
        <img src={DERMASPACE_LOGO} alt="Dermaspace" className="h-8 w-auto" />
      </Link>
      <AuthArt
        scene={scene}
        layout="band"
        className={cn(
          'mt-4 rounded-[20px]',
          slim ? 'h-[clamp(64px,9.5svh,84px)] sm:h-[130px]' : 'h-[clamp(72px,13svh,116px)] sm:h-[190px]',
        )}
      />
    </div>
  )
}

const FACTS = [
  ['12k+', 'Treatments'],
  ['4.9', 'Avg rating'],
  ['24/7', 'Derma AI'],
]

/** Desktop side panel: the illustration over a solid caption block. */
export function AuthPanel({ scene, children }: { scene: AuthSceneName; children: React.ReactNode }) {
  return (
    <aside className="relative hidden bg-white lg:block">
      {/* Stays in view, whole, while a tall form scrolls beside it. */}
      <div className="sticky top-[68px] h-[calc(100vh-116px)] min-h-[600px] p-4 pl-0">
        <div className="flex h-full flex-col overflow-hidden rounded-[28px] bg-[#4A1458] text-white">
          <AuthArt scene={scene} layout="panel" className="min-h-0 flex-1" />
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

/** Desktop only: the illustration, full height, beside the short pages. Pair with `lg:mr-[50%]` on the content. */
export function AuthSideArt({ scene }: { scene: AuthSceneName }) {
  return (
    <div className="absolute inset-y-0 right-0 hidden w-1/2 p-4 lg:block">
      <AuthArt scene={scene} layout="tall" className="h-full rounded-[28px]" />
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
        {full ? (
          <Check className="h-6 w-6" strokeWidth={3} />
        ) : (
          <Lock className="h-6 w-6" strokeWidth={2.25} />
        )}
      </span>
    </div>
  )
}
