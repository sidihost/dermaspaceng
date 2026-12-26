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
  inherit,
}: {
  plain: string
  accentText: string
  onDark?: boolean
  /** On the illustration, which sets its own accent colour. */
  inherit?: boolean
}) {
  return (
    <>
      <SplitText>{plain}</SplitText>{' '}
      <SplitText
        start={plain.length}
        className={cn(
          accent.className,
          'text-[1.12em]',
          inherit ? 'text-[var(--accent)]' : onDark ? 'text-[#DCC3E6]' : 'text-[#7B2D8E]',
        )}
      >
        {accentText}
      </SplitText>
    </>
  )
}

/** Phone and tablet: the logo on the left, the other account page on the right. */
export function AuthTopBar({ href, label }: { href?: string; label?: string }) {
  return (
    <div className="flex items-center justify-between lg:hidden">
      <Link href="/" aria-label="Dermaspace home">
        <img src={DERMASPACE_LOGO} alt="Dermaspace" className="-ml-2 h-9 w-auto" />
      </Link>
      {href && (
        <Link
          href={href}
          className="-mr-3 rounded-xl px-3 py-2.5 text-[15px] font-semibold text-[#7B2D8E] hover:underline focus-visible:outline-3 focus-visible:outline-[#C79BDB]"
        >
          {label}
        </Link>
      )}
    </div>
  )
}

/** Phone and tablet: the heading on a strip of the picture (`slim` on the longest page). */
export function AuthBand({
  scene,
  plain,
  accentText,
  slim,
}: {
  scene: AuthSceneName
  plain: string
  accentText: string
  slim?: boolean
}) {
  return (
    <AuthArt
      scene={scene}
      layout="band"
      className={cn(
        'mt-6 rounded-[22px] lg:hidden',
        slim ? 'h-[clamp(80px,13svh,112px)] sm:h-[150px]' : 'h-[clamp(96px,calc(34svh_-_130px),152px)] sm:h-[190px]',
      )}
    >
      <AuthHeading key={plain} className="flex max-w-[62%] flex-col text-[25px] leading-[1.1] sm:text-4xl">
        <AccentTitle plain={plain} accentText={accentText} inherit />
      </AuthHeading>
    </AuthArt>
  )
}

/** The page's heading. It is drawn once for phones and once for desktop; only one is ever shown. */
export function AuthHeading({ className, children }: { className?: string; children: React.ReactNode }) {
  return (
    <h1 tabIndex={-1} data-auth-heading className={cn('font-bold tracking-tight outline-none', className)}>
      {children}
    </h1>
  )
}

/** Desktop side panel: the illustration over a solid caption block. */
export function AuthPanel({
  scene,
  plain,
  accentText,
  line,
  marks,
}: {
  scene: AuthSceneName
  plain: string
  accentText: string
  line: string
  marks?: React.ReactNode
}) {
  return (
    <aside className="relative hidden bg-white lg:block">
      {/* Stays in view, whole, while a tall form scrolls beside it. */}
      <div className="sticky top-[68px] h-[calc(100vh-116px)] min-h-[600px] p-4 pl-0">
        <div className="flex h-full flex-col overflow-hidden rounded-[28px] bg-[#4A1458] text-white">
          <AuthArt scene={scene} layout="panel" className="min-h-0 flex-1" />
          <div className="relative z-10 min-h-[212px] bg-[#4A1458] px-10 pb-9 pt-8 xl:px-12">
            <div key={plain + accentText}>
              <h2 className="text-balance text-4xl font-bold leading-[1.1] tracking-tight xl:text-5xl">
                <AccentTitle plain={plain} accentText={accentText} onDark />
              </h2>
              <p className="ds-rise mt-3 max-w-md text-pretty text-base leading-relaxed text-white/85">{line}</p>
            </div>
            {marks && <div className="mt-6">{marks}</div>}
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
