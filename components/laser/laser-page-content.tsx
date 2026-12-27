'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, Crown, Feather, HeartHandshake, Layers, Phone, ShieldCheck, Timer } from 'lucide-react'
import { useUserPersonalization } from '@/hooks/use-user-personalization'
import { LogoButterfly } from '@/components/previews/preview-parts'
import { BodyFigure } from '@/components/laser/body-figure'
import { AudienceToggle, BodyPrices } from '@/components/laser/body-prices'
import { PACKAGE_ZONES, ZONES } from '@/components/laser/body-zones'
import { CarbonStage } from '@/components/laser/carbon-stage'
import { LaserHero } from '@/components/laser/laser-hero'
import { packageDeals, type Audience } from '@/components/laser/laser-prices'
import {
  BackIcon,
  ElbowIcon,
  FaceIcon,
  FaceMaskIcon,
  HalfBackIcon,
  HalfFaceIcon,
  HalfNeckIcon,
  HandpieceIcon,
  KneeIcon,
  NeckIcon,
  UnderarmIcon,
} from '@/components/laser/laser-icons'
import RecommendedForYou from '@/components/services/recommended-for-you'
import QuickRebook from '@/components/services/quick-rebook'
import SkinCareTips from '@/components/services/skin-care-tips'

const carbonPeel = [
  { name: 'Full Face', icon: FaceIcon, price: '200,000' },
  { name: 'Half Face', icon: HalfFaceIcon, price: '120,000' },
  { name: 'Full Neck', icon: NeckIcon, price: '60,000' },
  { name: 'Half Neck', icon: HalfNeckIcon, price: '30,000' },
  { name: 'Full Back', icon: BackIcon, price: '200,000' },
  { name: 'Half Back', icon: HalfBackIcon, price: '100,000' },
  { name: 'Under Arm', icon: UnderarmIcon, price: '50,000' },
  { name: 'Elbow', icon: ElbowIcon, price: '40,000' },
  { name: 'Knee', icon: KneeIcon, price: '40,000' },
]

const treatments = [
  {
    href: '#pricing',
    icon: HandpieceIcon,
    title: 'Laser Hair Removal',
    copy: 'Long-lasting hair reduction for women and men.',
    from: '20,000',
  },
  {
    href: '#carbon-peel',
    icon: FaceMaskIcon,
    title: 'Hollywood Carbon Peel',
    copy: 'A fast facial for clear, glassy skin.',
    from: '30,000',
  },
  {
    href: '#packages',
    icon: Layers,
    title: 'Package Deals',
    copy: 'Treat areas together and save on every session.',
    from: '50,000',
  },
]

const features = [
  { icon: Timer, title: 'Fast results', description: 'Visible after a few sessions' },
  { icon: ShieldCheck, title: 'Safe tech', description: 'FDA-cleared lasers' },
  { icon: HeartHandshake, title: 'Gentle care', description: 'Minimal discomfort' },
  { icon: Feather, title: 'Long-lasting', description: 'Smooth skin for months' },
]

/** The areas a package lights up on the figure. */
function litAreas(name: string, audience: Audience) {
  const { zones = [], area } = PACKAGE_ZONES[name]
  return [
    ...zones.map((zone) => ({ path: ZONES[zone].area[audience], wash: !!ZONES[zone].wash?.includes(audience) })),
    ...(area ? [{ path: area[audience], wash: false }] : []),
  ]
}

const plumButton =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#7B2D8E] px-6 text-sm font-semibold text-white outline-none transition-colors hover:bg-[#6B2278] focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2'

export default function LaserPageContent() {
  const {
    isLoggedIn,
    isLoading,
    user,
    preferences,
    recentBookings,
    recentServices,
    lastVisitDate,
    laserTips,
    getGreetingMessage,
  } = useUserPersonalization()
  const [audience, setAudience] = useState<Audience>('women')
  const signedIn = isLoggedIn && !isLoading

  const isLaser = (s: { categoryName: string; treatmentName: string }) =>
    /laser|hair removal/i.test(s.categoryName) || /laser/i.test(s.treatmentName)
  const laserRecentServices = recentServices.filter(isLaser)
  const skin = preferences?.skinType?.toLowerCase()

  // `isolate` on each section gives it its own paint layer: Chrome on
  // Android ghosts plain white sections under the sticky blurred header.
  return (
    <>
      <LaserHero
        greeting={signedIn ? getGreetingMessage() : undefined}
        subtitle={
          signedIn && skin
            ? `Laser hair removal and carbon peels, tuned to your ${skin} skin by certified therapists in Victoria Island and Ikoyi.`
            : 'Laser hair removal and carbon peels for women and men, by certified therapists in Victoria Island and Ikoyi.'
        }
      />

      {signedIn && preferences && laserTips.length > 0 && (
        <RecommendedForYou
          skinType={preferences.skinType}
          concerns={preferences.concerns}
          tips={laserTips}
          pageType="laser"
        />
      )}
      {signedIn && laserRecentServices.length > 0 && (
        <QuickRebook
          recentServices={laserRecentServices}
          lastVisitDate={lastVisitDate}
          recentBookings={recentBookings.filter((b) => b.services.some(isLaser))}
        />
      )}

      {/* Treatments */}
      <nav aria-label="Laser treatments" className="isolate bg-white">
        <ul className="mx-auto max-w-5xl divide-y divide-[#EBDCF2] px-4 md:grid md:grid-cols-3 md:gap-x-10 md:divide-y-0 md:py-3">
          {treatments.map((t) => (
            <li key={t.title}>
              <a
                href={t.href}
                className="group flex items-center gap-3.5 rounded-xl py-4 outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]"
              >
                <span className="grid size-11 shrink-0 place-items-center rounded-full bg-[#7B2D8E] text-white">
                  <t.icon className="size-5" strokeWidth={1.75} aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[15px] font-bold leading-tight text-gray-900 group-hover:text-[#7B2D8E]">
                    {t.title}
                  </span>
                  <span className="mt-0.5 block text-pretty text-xs leading-snug text-gray-600">{t.copy}</span>
                </span>
                <span className="shrink-0 text-right text-[#7B2D8E]">
                  <span className="block text-[11px] leading-tight">From</span>
                  <span className="block text-sm font-bold leading-tight tabular-nums">&#8358;{t.from}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <BodyPrices audience={audience} onAudience={setAudience} />

      {/* Packages */}
      <section id="packages" className="isolate scroll-mt-20 bg-[#F6EEF9] py-12 md:py-16">
        <div className="mx-auto max-w-5xl px-4">
          <div className="text-center">
            <h2 className="text-balance text-2xl font-bold leading-tight tracking-tight text-gray-900 md:text-3xl">
              Package <span className="font-serif italic text-[#7B2D8E]">deals</span>
            </h2>
            <p className="mt-1.5 text-pretty text-sm leading-relaxed text-gray-600">
              Treat areas together and save on every session.
            </p>
          </div>
          <div className="mt-5">
            <AudienceToggle name="package-audience" value={audience} onChange={setAudience} />
          </div>
          <ul className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-4">
            {packageDeals.map((d, i) => (
              <li
                key={d.name}
                className={`flex overflow-hidden rounded-2xl bg-white text-gray-900 ${i ? 'flex-col' : 'col-span-2'}`}
              >
                <span className={`block bg-[#4A1458] ${i ? '' : 'w-1/2 shrink-0'}`}>
                  <BodyFigure
                    audience={audience}
                    view={PACKAGE_ZONES[d.name].view}
                    camera={PACKAGE_ZONES[d.name].camera}
                    lit={litAreas(d.name, audience)}
                    frame={{ w: 1000, h: i ? 940 : 1090 }}
                    title={`${d.name} lit on a figure`}
                  />
                </span>
                <span className={`flex flex-1 flex-col p-3.5 ${i ? '' : 'justify-end'}`}>
                  <span className={`text-balance font-semibold leading-snug ${i ? 'text-[13px]' : 'text-lg'}`}>{d.name}</span>
                  <span className="text-[11px] text-gray-600">{d.time ?? 'Promo price'}</span>
                  <span
                    className={`pt-2 font-bold leading-none tabular-nums text-[#7B2D8E] ${i ? 'mt-auto text-base' : 'text-[22px]'}`}
                  >
                    &#8358;{d[audience]}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Carbon peel */}
      <section id="carbon-peel" className="isolate scroll-mt-20 bg-white pt-12 md:py-16">
        <div className="mx-auto max-w-5xl md:grid md:grid-cols-[440px_1fr] md:items-center md:gap-x-12 md:px-4">
          <div className="px-4 text-center md:col-start-2 md:self-end md:px-0 md:text-left">
            <h2 className="text-balance text-2xl font-bold leading-tight tracking-tight text-gray-900 md:text-3xl">
              Hollywood <span className="font-serif italic text-[#7B2D8E]">carbon peel</span>
            </h2>
            <p className="mt-1.5 text-pretty text-sm leading-relaxed text-gray-600">
              New. A fast, glass-skin treatment powered by carbon laser.
            </p>
          </div>
          <div className="mt-5 md:col-start-1 md:row-span-2 md:row-start-1 md:mt-0 md:overflow-hidden md:rounded-2xl">
            <CarbonStage />
          </div>
          <div className="px-4 pb-12 pt-5 md:col-start-2 md:self-start md:px-0 md:pb-0">
            <ul className="grid grid-cols-3 gap-2">
              {carbonPeel.map((c) => (
                <li key={c.name} className="flex flex-col items-center rounded-xl bg-[#F6EEF9] px-1.5 py-3 text-center">
                  <c.icon className="size-6 text-[#7B2D8E]" strokeWidth={1.75} />
                  <p className="mt-1.5 text-xs font-semibold leading-tight text-gray-900">{c.name}</p>
                  <p className="mt-0.5 text-xs font-bold tabular-nums text-[#7B2D8E]">&#8358;{c.price}</p>
                </li>
              ))}
            </ul>
            <div className="mt-5 flex flex-col sm:items-center md:items-start">
              <Link href="/booking" className={plumButton}>
                Book a carbon peel
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="isolate bg-white pb-10" aria-label="Why laser">
        <ul className="mx-auto grid max-w-5xl grid-cols-2 gap-x-4 gap-y-6 px-4 text-gray-900 md:grid-cols-4">
          {features.map((f) => (
            <li key={f.title} className="flex items-start gap-2.5">
              <f.icon className="mt-0.5 size-5 shrink-0 text-[#7B2D8E]" strokeWidth={1.75} aria-hidden />
              <span>
                <span className="block text-sm font-semibold leading-tight">{f.title}</span>
                <span className="mt-0.5 block text-pretty text-xs leading-snug text-gray-600">{f.description}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {signedIn && laserTips.length > 0 && (
        <SkinCareTips skinType={preferences?.skinType} tips={laserTips} pageType="laser" />
      )}

      {/* Membership and closing call to action */}
      <section className="isolate bg-white pb-12 md:pb-16">
        <div className="mx-auto grid max-w-5xl gap-4 px-4 md:grid-cols-[5fr_7fr]">
          <div className="flex flex-col justify-between gap-6 rounded-2xl bg-[#F6EEF9] p-5">
            <div>
              <span className="grid size-11 place-items-center rounded-full bg-[#7B2D8E] text-white">
                <Crown className="size-5" strokeWidth={1.75} aria-hidden />
              </span>
              <h2 className="mt-4 text-lg font-bold leading-tight text-gray-900">Platinum Subscription</h2>
              <p className="mt-2 text-pretty text-sm leading-relaxed text-gray-600">
                &#8358;500,000+ a year. Discounts on facials, body, waxing and nails. Fully transferable.
              </p>
            </div>
            <Link
              href="/booking"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#7B2D8E] px-6 text-sm font-semibold text-[#7B2D8E] outline-none transition-colors hover:bg-white focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2"
            >
              Subscribe
            </Link>
          </div>
          <div className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-2xl bg-[#7B2D8E] p-5 text-white">
            <LogoButterfly className="pointer-events-none absolute -bottom-6 -right-4 w-32 text-white/10" />
            <div className="relative">
              <h2 className="text-balance text-lg font-bold leading-tight md:text-xl">
                {signedIn && user ? `Ready to book, ${user.firstName}?` : 'Ready for smoother skin?'}
              </h2>
              <p className="mt-2 max-w-[44ch] text-pretty text-sm leading-relaxed text-white/85">
                {signedIn
                  ? 'Pick a branch and a time for your next session.'
                  : 'Book a consultation and we\u2019ll guide you to the right treatment.'}
              </p>
            </div>
            <div className="relative flex flex-col gap-3 whitespace-nowrap sm:flex-row sm:flex-wrap">
              <Link
                href="/booking"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#7B2D8E] outline-none transition-colors hover:bg-[#F6EEF9] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#7B2D8E]"
              >
                Book now
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <a
                href="tel:+2349061836625"
                className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-white/50 px-6 text-sm font-semibold text-white outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
              >
                <Phone className="h-4 w-4" aria-hidden />
                +234 906 183 6625
              </a>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
