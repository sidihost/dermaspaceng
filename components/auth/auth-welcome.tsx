'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { AuthArt, scenePicture, type AuthSceneName } from '@/components/auth/auth-art'
import { AccentTitle, AuthHeading, AuthTopBar } from '@/components/auth/auth-shell'

type Showing = { scene: AuthSceneName; plain: string; accentText: string; line: string }

const SHOWS = {
  signin: [
    {
      scene: 'hello',
      plain: 'Skincare,',
      accentText: 'sorted.',
      line: 'Your bookings, gift cards and skin advice, all in one place.',
    },
    {
      scene: 'products',
      plain: 'Facials',
      accentText: 'that glow.',
      line: 'Treatments matched to your skin, and care to keep it going at home.',
    },
    {
      scene: 'calm',
      plain: 'Massages',
      accentText: 'that melt.',
      line: 'Swedish, deep tissue and more. Lie back and let the week go.',
    },
  ],
  signup: [
    {
      scene: 'glow',
      plain: 'A glow',
      accentText: 'that lasts.',
      line: 'Personalised treatments and a routine that fits your life.',
    },
    {
      scene: 'poise',
      plain: 'Facials',
      accentText: 'for you.',
      line: 'Tell us about your skin once, and every visit starts from there.',
    },
    {
      scene: 'products',
      plain: 'Skincare',
      accentText: 'that fits.',
      line: 'Ask Derma AI about your skin any time, day or night.',
    },
  ],
} satisfies Record<string, Showing[]>

const EACH_MS = 3800

/** Plays through the pictures once, then rests on the first. Still when motion is reduced. */
export function useAuthShow(mode: keyof typeof SHOWS, playing: boolean) {
  const show: Showing[] = SHOWS[mode]
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    if (!playing || turn >= show.length) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    new Image().src = scenePicture(show[(turn + 1) % show.length].scene)
    const t = setTimeout(() => setTurn(turn + 1), EACH_MS)
    return () => clearTimeout(t)
  }, [playing, turn, show])
  const index = turn % show.length
  return {
    ...show[index],
    marks: (
      <div className="ds-show-marks" aria-hidden="true">
        {show.map((s, i) => (
          <span key={s.scene} data-on={i === index} />
        ))}
      </div>
    ),
  }
}

/** The first screen of both account pages: a big hello, the picture, and every way in. */
export function AuthWelcome({
  plain,
  accentText,
  line,
  show,
  other,
  error,
  onUseEmail,
  children,
}: {
  plain: string
  accentText: string
  line: string
  show: ReturnType<typeof useAuthShow>
  other: { question: string; label: string; href: string }
  error?: React.ReactNode
  onUseEmail: () => void
  /** The provider buttons. */
  children: React.ReactNode
}) {
  return (
    <section className="mx-auto flex min-h-svh w-full max-w-[600px] flex-col px-5 pb-[clamp(10px,2svh,18px)] pt-[clamp(10px,2svh,18px)] sm:pt-6 lg:min-h-0 lg:max-w-[488px] lg:justify-center lg:py-6">
      <AuthTopBar href={other.href} label={other.label} />

      <AuthHeading className="mt-[clamp(8px,2.6svh,28px)] text-[clamp(30px,min(9.8vw,4.8svh),42px)] leading-[1.06] text-gray-900 sm:text-5xl lg:mt-0">
        <span className="flex flex-col">
          <AccentTitle plain={plain} accentText={accentText} />
        </span>
      </AuthHeading>
      <p className="mt-[clamp(4px,1svh,10px)] text-pretty text-[15px] leading-relaxed text-gray-600 sm:text-base">{line}</p>

      {/* Takes whatever height the phone has left, so the buttons always fit on one screen. */}
      <div className="relative mt-[clamp(20px,4.4svh,42px)] min-h-[100px] flex-1 max-lg:max-h-[400px] lg:hidden">
        <AuthArt scene={show.scene} layout="card" className="!absolute inset-0 rounded-[26px]">
          <div className="flex h-full flex-col justify-between py-[clamp(14px,2.6svh,24px)]">
            <p
              key={show.plain + show.accentText}
              className="flex max-w-[52%] flex-col text-[clamp(20px,3svh,27px)] font-bold leading-[1.1] tracking-tight sm:text-4xl"
            >
              <AccentTitle plain={show.plain} accentText={show.accentText} inherit />
            </p>
            {show.marks}
          </div>
        </AuthArt>
      </div>

      {error && <div className="mt-4 lg:mt-6">{error}</div>}

      <div className="mt-[clamp(12px,2svh,18px)] lg:mt-8">{children}</div>
      <button
        type="button"
        onClick={onUseEmail}
        className="mx-auto mt-[clamp(0px,0.7svh,6px)] min-h-[44px] rounded-xl px-5 text-[15px] font-semibold text-[#7B2D8E] hover:underline focus-visible:outline-3 focus-visible:outline-[#C79BDB]"
      >
        Use email instead
      </button>

      <p className="mt-auto text-balance pt-1 text-center text-xs leading-relaxed text-gray-500 lg:mt-1">
        By continuing you agree to our{' '}
        <Link href="/terms" className="underline underline-offset-2 hover:text-[#7B2D8E]">
          Terms
        </Link>{' '}
        and{' '}
        <Link href="/privacy" className="underline underline-offset-2 hover:text-[#7B2D8E]">
          Privacy Policy
        </Link>
        .
      </p>
      <p className="mt-8 hidden text-center text-sm text-gray-600 lg:block">
        {other.question}{' '}
        <Link href={other.href} className="font-semibold text-[#7B2D8E] hover:underline">
          {other.label}
        </Link>
      </p>
    </section>
  )
}
