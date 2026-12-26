'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Mandala } from '@/components/pattern/mandala'
import { Butterfly } from '@/components/pattern/butterfly'
import { AccentTitle, AuthButton, AuthSides, DERMASPACE_LOGO } from '@/components/auth/auth-pattern'

/** Long enough to see the butterfly react, short enough not to feel slow. */
const EXIT_MS = 520

export function StaySignedIn({ target, account, days }: { target: string; account: string; days: number }) {
  const [answer, setAnswer] = useState<'yes' | 'no' | null>(null)
  const [failed, setFailed] = useState<'yes' | 'no' | null>(null)

  const choose = async (stay: boolean) => {
    if (answer) return
    const picked = stay ? 'yes' : 'no'
    setAnswer(picked)
    setFailed(null)
    try {
      const [res] = await Promise.all([
        fetch('/api/auth/stay-signed-in', {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ stay }),
        }),
        new Promise((done) => setTimeout(done, EXIT_MS)),
      ])
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      window.location.replace(target)
    } catch {
      setAnswer(null)
      setFailed(picked)
    }
  }

  return (
    <div className="relative min-h-screen overflow-hidden bg-white">
      <AuthSides />
      <main
        className="ds-stay relative mx-auto flex min-h-screen w-full max-w-sm flex-col items-center px-5 pb-8 pt-7 text-center lg:justify-center lg:pt-8"
        data-answer={answer ?? undefined}
      >
        <Link href="/" aria-label="Dermaspace home">
          <img src={DERMASPACE_LOGO} alt="Dermaspace" className="h-8 w-auto md:h-9" />
        </Link>

        <h1 className="mt-6 text-2xl font-bold text-gray-900 md:text-3xl">
          <AccentTitle plain="Stay" accentText="signed in?" />
        </h1>
        {account && <p className="mt-2 max-w-full truncate text-[15px] text-gray-600">{account}</p>}

        <Mandala variant="halo" className="my-6 w-[248px]">
          <div className="ds-land w-[52%]">
            <Butterfly mood={answer ? 'busy' : 'idle'} />
          </div>
        </Mandala>

        <p className="text-pretty text-[15px] leading-relaxed text-gray-600">
          Skip having to sign in every time. Yes keeps you signed in on this device for {days} days.
        </p>

        {failed && (
          <p
            role="alert"
            className="mt-4 w-full rounded-xl border border-[#7B2D8E]/20 bg-[#FAF6FB] p-3.5 text-sm text-[#5A1D6A]"
          >
            We couldn&apos;t save your answer, so you&apos;re still signed in for up to 30 days. Try again, or{' '}
            <a href={target} className="font-semibold underline underline-offset-2">
              continue
            </a>
            .
          </p>
        )}

        <div className="mt-6 w-full space-y-3">
          <AuthButton
            type="button"
            busy={answer === 'yes'}
            disabled={answer !== null}
            onClick={() => choose(true)}
          >
            Yes
          </AuthButton>
          <button
            type="button"
            disabled={answer !== null}
            onClick={() => choose(false)}
            className="ds-btn-plain text-sm font-semibold text-gray-700"
          >
            No
          </button>
        </div>

        <p className="mt-5 text-pretty text-xs leading-relaxed text-gray-500">
          Not your device? Choose No and you&apos;ll be signed out when the browser closes, or after 24 hours.
        </p>
        <nav className="mt-6 flex gap-6 text-sm text-gray-600" aria-label="Help and policies">
          <Link href="/contact" className="hover:text-[#7B2D8E] hover:underline">
            Help
          </Link>
          <Link href="/terms" className="hover:text-[#7B2D8E] hover:underline">
            Terms
          </Link>
          <Link href="/privacy" className="hover:text-[#7B2D8E] hover:underline">
            Privacy
          </Link>
        </nav>
      </main>
    </div>
  )
}
