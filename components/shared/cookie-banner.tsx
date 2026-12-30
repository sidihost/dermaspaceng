'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { BrandButterfly } from '@/components/shared/brand-butterfly'
import { useConsent } from './consent-provider'
import { NO_OPTIONAL_CONSENT, OPEN_COOKIE_SETTINGS, type ConsentChoices } from '@/lib/cookie-consent'

const purposes: { key: keyof ConsentChoices; title: string; description: string }[] = [
  { key: 'analytics', title: 'Analytics & page history', description: 'Umami, Google Analytics and Microsoft Clarity help measure visits. Includes signup-step analytics and page history linked to your signed-in profile for staff.' },
  { key: 'marketing', title: 'Marketing & third-party chat', description: 'Allows advertising pixels (Meta and TikTok) and Tawk chat when enabled. Google Tag Manager and custom scripts require both analytics and marketing.' },
  { key: 'device', title: 'Device recognition', description: 'Allows Fingerprint to recognise this browser on the integration-check page. It is not needed to book or sign in.' },
]
const action = 'min-h-11 sm:min-w-36 rounded-full border border-[#7B2D8E] px-5 py-2.5 text-sm font-medium text-[#5A1D6A] hover:bg-[#F8F2FB] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]'

export function CookieSettingsButton({ className }: { className?: string }) {
  return <button type="button" className={className} onClick={() => window.dispatchEvent(new Event(OPEN_COOKIE_SETTINGS))}>Cookie settings</button>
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
    save(value)
    setOpened(false)
    setCustomise(false)
    returnFocus.current?.focus()
  }

  return (
    <>
      {/* Also available to signed-in customers, whose site footer is hidden. */}
      {!visible && ready && !suppressed && (
        <CookieSettingsButton className="fixed bottom-20 left-3 z-[55] min-h-11 rounded-full border border-[#7B2D8E]/30 bg-white px-4 text-xs font-medium text-[#5A1D6A] md:bottom-4" />
      )}
      {visible && (
        <section role="dialog" aria-modal="false" aria-live="polite" aria-labelledby="cookie-heading" aria-describedby="cookie-description"
          onKeyDown={event => {
            if (event.key === 'Escape' && opened && consent) {
              setOpened(false)
              returnFocus.current?.focus()
            }
          }}
          className="fixed inset-x-0 bottom-0 z-[80] max-h-[85dvh] overflow-hidden border-t border-[#7B2D8E]/25 bg-white px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-5 text-gray-900 sm:px-8 sm:pt-6">
          <div className="mx-auto flex max-h-[calc(85dvh-3rem)] max-w-5xl flex-col">
            <div className="min-h-0 overflow-y-auto">
            <div className="grid grid-cols-[2rem_1fr] items-start gap-x-3 sm:grid-cols-[3rem_1fr] sm:gap-x-4">
              <BrandButterfly className="mt-0.5 h-7 w-8 text-[#7B2D8E] sm:row-span-3 sm:h-10 sm:w-12" />
                <h2 id="cookie-heading" ref={heading} tabIndex={-1} className="text-lg font-semibold leading-snug text-[#5A1D6A] outline-none sm:text-xl">Your privacy, your choice</h2>
                <p id="cookie-description" className="col-span-2 mt-3 max-w-3xl text-sm sm:col-span-1 sm:col-start-2 sm:mt-2 leading-relaxed text-gray-600">
                  Essential cookies keep sign-in and bookings working. With your permission, we also measure visits, use marketing tools or recognise your device. Optional tools stay off until you choose.
                </p>
                <p className="col-span-2 mt-2 text-xs leading-relaxed text-gray-600 sm:col-span-1 sm:col-start-2">
                  Change your mind anytime in Cookie settings. Your choice lasts 6 months.{' '}
                  <Link href="/cookies" className="font-medium text-[#5A1D6A] underline underline-offset-2">Cookies & privacy</Link>
                </p>
            </div>
            {customise && (
              <div className="mt-5 grid gap-4 border-t border-gray-200 pt-4 sm:grid-cols-2">
                <div><p className="text-sm font-semibold">Essential cookies <span className="ml-2 text-xs font-normal text-gray-500">Always on</span></p><p className="mt-1 text-xs leading-relaxed text-gray-600">Sign-in, security, bookings and saving this choice. Not used for advertising.</p></div>
                {purposes.map(purpose => (
                  <label key={purpose.key} className="flex cursor-pointer items-start gap-3">
                    <input type="checkbox" checked={choices[purpose.key]}
                      onChange={event => setChoices(value => ({ ...value, [purpose.key]: event.target.checked }))}
                      className="mt-1 h-5 w-5 shrink-0 accent-[#7B2D8E]" />
                    <span><span className="text-sm font-semibold">{purpose.title}</span><span className="mt-1 block text-xs leading-relaxed text-gray-600">{purpose.description}</span></span>
                  </label>
                ))}
              </div>
            )}
            </div>
            <div className="mt-4 grid shrink-0 grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end sm:gap-3">
              <button type="button" className={action} onClick={() => choose(NO_OPTIONAL_CONSENT)}>Reject optional</button>
              <button type="button" className={action} onClick={() => choose({ analytics: true, marketing: true, device: true })}>Accept all</button>
              {customise
                ? <button type="button" className={`${action} col-span-2`} onClick={() => choose(choices)}>Save preferences</button>
                : <button type="button" className={`${action} col-span-2 border-transparent underline underline-offset-4`} onClick={() => { setChoices(consent || NO_OPTIONAL_CONSENT); setCustomise(true) }}>Choose cookies</button>}
              {opened && consent && <button type="button" className={`${action} col-span-2 border-transparent`} onClick={() => { setOpened(false); returnFocus.current?.focus() }}>Close settings</button>}
            </div>
          </div>
        </section>
      )}
    </>
  )
}
