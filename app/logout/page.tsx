'use client'

/**
 * /logout: every sign-out button comes here through `logoutAndRedirect`.
 * It ends the session, then says goodbye with the two things people do next.
 * A caller that named its own destination is sent straight there.
 */

import * as React from 'react'
import Image from 'next/image'
import { useSearchParams } from 'next/navigation'
import { FlutteringButterfly } from '@/components/shared/fluttering-butterfly'
import { performLogout } from '@/lib/logout'
import { sanitizeSafeInternalPath } from '@/lib/auth-onboarding'

type Stage = 'busy' | 'done' | 'failed'

const WORDS: Record<Stage, { title: string; text: string }> = {
  busy: { title: 'Signing you out', text: 'One moment.' },
  done: { title: 'See you soon', text: 'You are signed out on this device. Your bookings are saved for when you come back.' },
  failed: { title: 'You may still be signed in', text: 'We could not reach Dermaspace. Check your connection, then try again.' },
}

const BUTTON =
  'inline-flex min-h-12 items-center justify-center rounded-full px-6 text-[15px] font-semibold transition-colors outline-offset-4 focus-visible:outline-2 focus-visible:outline-white'

function LogoutScreen() {
  const redirectTo = sanitizeSafeInternalPath(useSearchParams().get('redirect'), '/')
  const [stage, setStage] = React.useState<Stage>('busy')
  const started = React.useRef(false)

  const signOut = React.useCallback(async () => {
    setStage('busy')
    // Long enough to read, so the screen never flickers past.
    const [ended] = await Promise.all([performLogout(), new Promise((resolve) => setTimeout(resolve, 900))])
    if (ended && redirectTo !== '/') window.location.replace(redirectTo)
    else setStage(ended ? 'done' : 'failed')
  }, [redirectTo])

  React.useEffect(() => {
    if (started.current) return
    started.current = true
    void signOut()
  }, [signOut])

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-9 md:grid-cols-2 md:items-center md:gap-14 lg:gap-20">
      <div className="relative mx-auto h-[min(42dvh,340px)] w-full max-w-sm md:order-2 md:h-[min(70dvh,560px)] md:max-w-none">
        <div className="absolute inset-0 overflow-hidden rounded-[9rem_2rem_9rem_2rem] bg-derma-800 md:rounded-[15rem_3rem_15rem_3rem]">
          <Image
            src="/images/hero-2.jpg"
            alt=""
            fill
            priority
            quality={90}
            sizes="(min-width: 768px) 560px, 384px"
            className="object-cover"
            style={{ objectPosition: '30% 40%' }}
          />
        </div>
        <span className="absolute -bottom-5 right-7 flex size-20 items-center justify-center rounded-full border-[6px] border-derma-900 bg-white text-derma-600 md:-left-12 md:bottom-auto md:right-auto md:top-1/2 md:size-28 md:-translate-y-1/2 md:border-8">
          <FlutteringButterfly className={`size-9 md:size-12 ${stage === 'busy' ? 'flutter-busy' : ''}`} />
        </span>
      </div>

      <div className="md:min-h-[260px]">
        <div role="status" aria-live="polite">
          <h1 key={stage} className="font-serif text-[2.6rem] font-medium leading-[1.08] tracking-[-0.02em] md:text-6xl lg:text-7xl">
            <span className="hero-line">
              <span>{WORDS[stage].title}</span>
            </span>
          </h1>
          <p className="mt-3 max-w-sm text-pretty text-base leading-relaxed text-derma-200 md:mt-5 md:text-lg">{WORDS[stage].text}</p>
        </div>
        <div className={`mt-7 flex flex-wrap gap-3 ${stage === 'busy' ? 'invisible' : 'hero-words'}`}>
          {stage === 'failed' ? (
            <button type="button" onClick={() => void signOut()} className={`${BUTTON} bg-white text-derma-800 hover:bg-derma-100`}>
              Try again
            </button>
          ) : (
            <>
              {/* Plain links on purpose: a full page load drops everything the last session left in memory. */}
              <a href="/signin" className={`${BUTTON} bg-white text-derma-800 hover:bg-derma-100`}>Sign in again</a>
              <a href="/" className={`${BUTTON} bg-derma-800 text-white hover:bg-derma-700`}>Go to homepage</a>
            </>
          )}
        </div>
      </div>
    </div>
  )
}

export default function LogoutPage() {
  return (
    <main className="flex min-h-[100dvh] items-center overflow-hidden bg-derma-900 px-6 py-8 text-white md:px-12">
      <React.Suspense fallback={null}>
        <LogoutScreen />
      </React.Suspense>
    </main>
  )
}
