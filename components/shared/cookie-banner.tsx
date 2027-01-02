'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
import { useConsent } from './consent-provider'
import { NO_OPTIONAL_CONSENT, OPEN_COOKIE_SETTINGS, type ConsentChoices } from '@/lib/cookie-consent'

const purposes: { key: keyof ConsentChoices; title: string; description: string }[] = [
  { key: 'analytics', title: 'Analytics & page history', description: 'Our visit counter and, when enabled, our own masked public-page session replays for admins, plus Google Analytics and Microsoft Clarity. Page history may link to your signed-in profile. Replay hides text and inputs and excludes private pages.' },
  { key: 'marketing', title: 'Marketing & third-party chat', description: 'Allows advertising pixels (Meta and TikTok) and Tawk chat when enabled. Google Tag Manager and custom scripts require both analytics and marketing.' },
  { key: 'device', title: 'Device recognition', description: 'Allows Fingerprint to recognise this browser on the integration-check page. It is not needed to book or sign in.' },
]
const action = 'min-h-11 rounded-full px-3 text-sm font-semibold focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600'
// The same weight for yes and no, so neither is steered towards.
const choice = `${action} bg-derma-100 text-derma-800 hover:bg-derma-200`
const quiet = `${action} text-derma-800 underline underline-offset-4 hover:text-derma-600`

export function CookieSettingsButton({ className }: { className?: string }) {
  const { ready } = useConsent()
  return <button type="button" disabled={!ready} aria-busy={!ready} className={className} onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS))}>Cookie settings</button>
}

export function CookieBanner() {
  const pathname = usePathname()
  const { consent, ready, save } = useConsent()
  const [opened, setOpened] = useState(false)
  const [customise, setCustomise] = useState(false)
  const [choices, setChoices] = useState<ConsentChoices>(NO_OPTIONAL_CONSENT)
  const heading = useRef<HTMLHeadingElement>(null)
  const returnFocus = useRef<HTMLElement | null>(null)
  const suppressed = /^\/(admin|staff|offline|maintenance|blocked)(\/|$)/.test(pathname || '')
  const visible = ready && (opened || (!consent && !suppressed))

  useEffect(() => {
    const open = () => {
      returnFocus.current = document.activeElement as HTMLElement
      setChoices(consent || NO_OPTIONAL_CONSENT)
      setCustomise(true)
      setOpened(true)
    }
    window.addEventListener(OPEN_COOKIE_SETTINGS, open)
    return () => window.removeEventListener(OPEN_COOKIE_SETTINGS, open)
  }, [consent])
  useEffect(() => { if (opened) heading.current?.focus() }, [opened])

  const choose = (value: ConsentChoices) => {
    void save(value)
    setOpened(false)
    setCustomise(false)
    returnFocus.current?.focus()
  }

  return (
    <>
      {visible && (
        <section role="region" aria-live="polite" aria-labelledby="cookie-heading" aria-describedby="cookie-description"
          onKeyDown={event => {
            if (event.key === 'Escape' && opened && consent) {
              setOpened(false)
              returnFocus.current?.focus()
            }
          }}
          className={`fixed inset-x-0 bottom-0 z-[80] flex max-h-[75dvh] flex-col rounded-t-3xl border border-derma-200 bg-white px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-4 text-gray-900 sm:inset-x-auto sm:bottom-6 sm:left-6 sm:rounded-[2.5rem_1.5rem_1.5rem_1.5rem] sm:p-5 ${customise ? 'sm:w-[440px]' : 'sm:w-[360px]'}`}>
          <div className="min-h-0 overflow-y-auto">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-derma-600 text-white">
                <BrandButterfly className="size-4" />
              </span>
              <h2 id="cookie-heading" ref={heading} tabIndex={-1} className="font-sans text-base font-semibold leading-tight text-derma-900 outline-none">Your privacy, your choice</h2>
            </div>
            <p id="cookie-description" className="mt-2 text-[13px] leading-normal text-gray-700">
              Essential cookies keep sign-in and bookings working. May we also use optional ones to measure visits, show relevant ads and recognise your device?{' '}
              <Link href="/cookies" className="whitespace-nowrap font-medium text-derma-800 underline underline-offset-2">Cookies & privacy</Link>
            </p>
            {customise && (
              <div className="mt-3 divide-y divide-derma-100 border-t border-derma-100">
                <div className="py-2.5">
                  <p className="flex justify-between text-[13px] font-semibold">Essential cookies <span className="font-normal text-gray-600">Always on</span></p>
                  <p className="mt-0.5 text-xs leading-normal text-gray-600">Sign-in, security, bookings and saving this choice. Not used for advertising.</p>
                </div>
                {purposes.map(purpose => (
                  <label key={purpose.key} className="flex cursor-pointer items-start justify-between gap-4 py-2.5">
                    <span><span className="text-[13px] font-semibold">{purpose.title}</span><span className="mt-0.5 block text-xs leading-normal text-gray-600">{purpose.description}</span></span>
                    <input type="checkbox" checked={choices[purpose.key]}
                      onChange={event => setChoices(value => ({ ...value, [purpose.key]: event.target.checked }))}
                      className="mt-0.5 size-5 shrink-0 accent-derma-600" />
                  </label>
                ))}
                <p className="pt-2.5 text-xs leading-normal text-gray-600">Your choice lasts 6 months. Change it anytime in Cookie settings, at the bottom of the site.</p>
              </div>
            )}
          </div>
          <div className="mt-3 grid shrink-0 grid-cols-2 gap-2">
            <button type="button" className={choice} onClick={() => choose(NO_OPTIONAL_CONSENT)}>Reject optional</button>
            <button type="button" className={choice} onClick={() => choose({ analytics: true, marketing: true, device: true })}>Accept all</button>
            {customise
              ? <button type="button" className={`${choice} col-span-2`} onClick={() => choose(choices)}>Save preferences</button>
              : <button type="button" className={`${quiet} col-span-2 -mb-2`} onClick={() => { setChoices(consent || NO_OPTIONAL_CONSENT); setCustomise(true) }}>Choose cookies</button>}
            {opened && consent && <button type="button" className={`${quiet} col-span-2 -mb-2`} onClick={() => { setOpened(false); returnFocus.current?.focus() }}>Close settings</button>}
          </div>
        </section>
      )}
    </>
  )
}
