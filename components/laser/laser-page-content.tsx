'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Crown, Droplets, Feather, Phone, Shield, Timer } from 'lucide-react'
import { useUserPersonalization } from '@/hooks/use-user-personalization'
import { LogoButterfly } from '@/components/previews/preview-parts'
import { LaserHero } from '@/components/laser/laser-hero'
import RecommendedForYou from '@/components/services/recommended-for-you'
import QuickRebook from '@/components/services/quick-rebook'
import SkinCareTips from '@/components/services/skin-care-tips'

type Audience = 'women' | 'men'

const zoneGroups = [
  {
    title: 'Face and neck',
    zones: [
      { name: 'Chin / Cheeks', women: '50,000', men: '55,000', time: '30 min' },
      { name: 'Neck', women: '35,000', men: '40,000', time: '30 min' },
      { name: 'Upper Lip', women: '20,000', men: '30,000', time: '20 min' },
      { name: 'Nostrils', women: '20,000', men: '20,000', time: '20 min' },
      { name: 'Uni Brow', women: '20,000', men: '20,000', time: '20 min' },
      { name: 'Half Face', women: '60,000', men: '70,000', time: '30 min' },
      { name: 'Full Face', women: '80,000', men: '90,000', time: '30 min' },
    ],
  },
  {
    title: 'Arms and upper body',
    zones: [
      { name: 'Under Arm', women: '50,000', men: '55,000', time: '30 min' },
      { name: 'Half Arm', women: '50,000', men: '60,000', time: '45 min' },
      { name: 'Full Arm', women: '120,000', men: '125,000', time: '1 hr' },
      { name: 'Chest', women: '50,000', men: '55,000', time: '30 min' },
      { name: 'Nipples', women: '30,000', men: '40,000', time: '30 min' },
      { name: 'Half Belly', women: '30,000', men: '40,000', time: '30 min' },
      { name: 'Full Belly', women: '40,000', men: '50,000', time: '40 min' },
      { name: 'Half Back', women: '60,000', men: '70,000', time: '45 min' },
      { name: 'Full Back', women: '100,000', men: '120,000', time: '45 min' },
    ],
  },
  {
    title: 'Bikini area',
    zones: [
      { name: 'Bikini Line', women: '50,000', men: '60,000', time: '30 min' },
      { name: 'Brazilian', women: '90,000', men: '105,000', time: '45 min' },
      {
        name: 'Hollywood + Bell Line + Butt Hole',
        women: '110,000',
        men: '130,000',
        time: '45 min',
        promo: true,
      },
      { name: 'Butt Cheeks', women: '60,000', men: '70,000', time: '45 min' },
      { name: 'Insep', women: '40,000', men: '50,000', time: '30 min' },
    ],
  },
  {
    title: 'Legs',
    zones: [
      { name: 'Half Leg', women: '70,000', men: '70,000', time: '45 min' },
      { name: 'Full Leg', women: '150,000', men: '160,000', time: '1 hr' },
    ],
  },
]

const packageDeals = [
  { name: 'Full Body', women: '500,000', men: '600,000', time: '2 hr' },
  { name: 'Half Body', women: '300,000', men: '350,000', time: '1 hr 30 min' },
  { name: 'Chin + Neck', women: '70,000', men: '90,000', promo: true },
  { name: 'Full Leg + Bikini Line', women: '160,000', men: '170,000', promo: true },
  { name: 'Full Arm + Under Arm', women: '130,000', men: '145,000', promo: true },
  { name: 'Bikini Line + Belly Line', women: '50,000', men: '70,000', promo: true },
  { name: 'Underarm + Hollywood', women: '140,000', men: '150,000', promo: true },
]

const carbonPeel = [
  { name: 'Full Face', price: '200,000' },
  { name: 'Half Face', price: '120,000' },
  { name: 'Full Neck', price: '60,000' },
  { name: 'Half Neck', price: '30,000' },
  { name: 'Full Back', price: '200,000' },
  { name: 'Half Back', price: '100,000' },
  { name: 'Under Arm', price: '50,000' },
  { name: 'Elbow', price: '40,000' },
  { name: 'Knee', price: '40,000' },
]

const treatments = [
  {
    href: '#pricing',
    title: 'Laser Hair Removal',
    copy: 'Long-lasting hair reduction, safe on deeper tones.',
    from: '20,000',
    image: '/images/laser-hair-removal-ng.jpg',
    alt: 'Therapist treating a client\u2019s arm with a laser while both wear protection',
    position: 'object-center',
  },
  {
    href: '#carbon-peel',
    title: 'Hollywood Carbon Peel',
    copy: 'A fast facial for clear, glassy skin.',
    from: '30,000',
    image: '/images/laser/carbon-peel-treatment.jpg',
    alt: 'Client lying down during a facial skin treatment',
    position: 'object-[70%_60%]',
  },
  {
    href: '#packages',
    title: 'Package Deals',
    copy: 'Treat areas together and save on every session.',
    from: '50,000',
    image: '/images/laser/smooth-shoulders-woman.jpg',
    alt: 'Woman with smooth skin on her face and shoulders',
    position: 'object-[50%_35%]',
  },
]

const features = [
  { icon: Timer, title: 'Fast results', description: 'Visible after a few sessions' },
  { icon: Shield, title: 'Safe tech', description: 'FDA-cleared lasers' },
  { icon: Droplets, title: 'Gentle care', description: 'Minimal discomfort' },
  { icon: Feather, title: 'Long-lasting', description: 'Smooth skin for months' },
]

function Heading({ title, caption }: { title: string; caption?: string }) {
  return (
    <div>
      <h2 className="text-balance text-2xl font-bold leading-tight tracking-tight text-gray-900 md:text-3xl">
        {title}
      </h2>
      {caption && (
        <p className="mt-2 max-w-[56ch] text-pretty text-sm leading-relaxed text-gray-600">{caption}</p>
      )}
    </div>
  )
}

/** Women / Men prices. One price per row keeps every name readable. */
function AudienceToggle({
  value,
  onChange,
  name,
}: {
  value: Audience
  onChange: (next: Audience) => void
  name: string
}) {
  return (
    <fieldset className="flex w-full rounded-full bg-[#F6EEF9] p-1 sm:w-auto">
      <legend className="sr-only">Show prices for</legend>
      {(['women', 'men'] as const).map((option) => (
        <label
          key={option}
          className={`flex min-h-10 flex-1 cursor-pointer items-center justify-center rounded-full px-6 text-sm font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#7B2D8E] has-[:focus-visible]:ring-offset-2 ${
            value === option ? 'bg-[#7B2D8E] text-white' : 'text-[#7B2D8E]'
          }`}
        >
          <input
            type="radio"
            name={name}
            checked={value === option}
            onChange={() => onChange(option)}
            className="sr-only"
          />
          {option === 'women' ? 'Women' : 'Men'}
        </label>
      ))}
    </fieldset>
  )
}

/** Names wrap and are never cut; the price keeps its own column. */
function PriceLine({
  name,
  price,
  time,
  promo,
}: {
  name: string
  price: string
  time?: string
  promo?: string | false
}) {
  return (
    <li className="flex items-start justify-between gap-4 border-b border-[#F1E8F5] py-2.5 last:border-b-0">
      <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-1">
        <p className="text-sm font-medium leading-snug text-gray-900">{name}</p>
        {(time || promo) && (
          <p className="flex items-center gap-2 whitespace-nowrap text-xs text-gray-500">
            {time}
            {promo && (
              <span className="rounded-full bg-[#7B2D8E] px-2 py-0.5 text-[10px] font-semibold text-white">
                {promo}
              </span>
            )}
          </p>
        )}
      </div>
      <p className="shrink-0 text-sm font-semibold leading-snug tabular-nums text-[#7B2D8E]">
        &#8358;{price}
      </p>
    </li>
  )
}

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
            : 'Laser hair removal and carbon peels for darker skin tones, by certified therapists in Victoria Island and Ikoyi.'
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
      <section className="isolate bg-white pt-12 md:pt-16">
        <div className="mx-auto max-w-6xl px-4">
          <Heading title="Choose your treatment" />
          <div className="mt-6 grid gap-5 md:grid-cols-3">
            {treatments.map((t, i) => (
              <a
                key={t.title}
                href={t.href}
                className={`group flex ${i ? 'max-md:flex-row' : ''} flex-col overflow-hidden rounded-3xl bg-[#FAF6FC] outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2`}
              >
                <span
                  className={`relative block shrink-0 overflow-hidden bg-[#EBDCF2] md:aspect-[4/5] ${
                    i ? 'max-md:w-32' : 'aspect-[4/3]'
                  }`}
                >
                  <Image
                    src={t.image}
                    alt={t.alt}
                    fill
                    quality={90}
                    sizes="(max-width: 768px) 100vw, 380px"
                    className={`object-cover transition-transform duration-700 motion-safe:group-hover:scale-[1.03] ${t.position}`}
                  />
                </span>
                <span className="flex min-w-0 flex-1 flex-col p-4 sm:p-5">
                  <span className="text-lg font-semibold leading-tight text-gray-900">{t.title}</span>
                  <span className="mt-1.5 flex-1 text-pretty text-sm leading-relaxed text-gray-600">
                    {t.copy}
                  </span>
                  <span className="mt-4 flex items-center justify-between gap-3 text-sm font-semibold text-[#7B2D8E]">
                    <span className="tabular-nums">From &#8358;{t.from}</span>
                    <ArrowRight
                      className="h-5 w-5 transition-transform motion-safe:group-hover:translate-x-1"
                      aria-hidden
                    />
                  </span>
                </span>
              </a>
            ))}
          </div>

          <ul className="mt-8 grid grid-cols-2 gap-x-5 gap-y-6 rounded-3xl bg-[#FAF6FC] p-5 sm:p-7 lg:grid-cols-4">
            {features.map((f) => (
              <li key={f.title} className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:gap-3">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[#7B2D8E] text-white">
                  <f.icon className="h-5 w-5" aria-hidden />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold leading-tight text-gray-900">{f.title}</span>
                  <span className="mt-1 block text-pretty text-[13px] leading-snug text-gray-600">
                    {f.description}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Hair removal prices */}
      <section id="pricing" className="isolate scroll-mt-24 bg-white pt-14 md:pt-20">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <Heading title="Laser hair removal" caption="Price per session. All prices include VAT." />
            <AudienceToggle name="hair-removal-audience" value={audience} onChange={setAudience} />
          </div>

          <div className="mt-7 grid gap-8 lg:grid-cols-[4fr_8fr] lg:gap-10">
            <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-[#EBDCF2] lg:sticky lg:top-28 lg:aspect-[4/5] lg:self-start">
              {(
                [
                  [
                    'women',
                    '/images/laser/waxing-smooth-shoulder.jpg',
                    'Woman with smooth shoulders lifting her hair',
                    'object-[60%_50%]',
                  ],
                  [
                    'men',
                    '/images/laser/smooth-back-man.jpg',
                    'Man with a smooth back and shoulders',
                    'object-[50%_55%]',
                  ],
                ] as const
              ).map(([key, src, alt, position]) => (
                <Image
                  key={key}
                  src={src}
                  alt={audience === key ? alt : ''}
                  fill
                  quality={90}
                  sizes="(max-width: 1024px) 100vw, 380px"
                  className={`object-cover transition-opacity duration-500 motion-reduce:transition-none ${position} ${
                    audience === key ? 'opacity-100' : 'opacity-0'
                  }`}
                />
              ))}
            </div>
            <div className="grid content-start gap-x-10 gap-y-8 sm:grid-cols-2">
              {[zoneGroups.slice(0, 1).concat(zoneGroups.slice(2, 3)), [zoneGroups[1], zoneGroups[3]]].map(
                (column, i) => (
                  <div key={i} className="space-y-8">
                    {column.map((group) => (
                      <div key={group.title}>
                        <h3 className="border-b-2 border-[#7B2D8E] pb-2 text-base font-semibold text-gray-900">
                          {group.title}
                        </h3>
                        <ul>
                          {group.zones.map((z) => (
                            <PriceLine
                              key={z.name}
                              name={z.name}
                              price={z[audience]}
                              time={z.time}
                              promo={'promo' in z && z.promo ? 'Promo' : false}
                            />
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>
                ),
              )}
              <Link
                href="/booking"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-[#7B2D8E] px-6 text-sm font-semibold text-white outline-none transition-colors hover:bg-[#6B2278] focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 sm:col-span-2 sm:justify-self-start"
              >
                Book hair removal
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Packages */}
      <section id="packages" className="isolate mt-14 scroll-mt-24 bg-[#FAF6FC] py-12 md:mt-20 md:py-16">
        <div className="mx-auto max-w-6xl px-4">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
            <Heading title="Package deals" caption="Treat areas together and save on every session." />
            <AudienceToggle name="package-audience" value={audience} onChange={setAudience} />
          </div>
          <ul className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
            {packageDeals.map((d, i) => (
              <li
                key={d.name}
                className={`flex items-center justify-between gap-4 rounded-2xl px-5 py-4 sm:flex-col sm:items-start sm:gap-5 sm:p-5 ${
                  i === 0 ? 'bg-[#7B2D8E] text-white' : 'bg-white text-gray-900'
                } ${i === 0 ? 'sm:col-span-2' : ''} ${i < 3 ? 'lg:col-span-2' : 'lg:col-span-3'}`}
              >
                <div>
                  <p className="text-base font-semibold leading-snug">{d.name}</p>
                  <p className={`mt-1 text-[13px] ${i === 0 ? 'text-white/85' : 'text-gray-600'}`}>
                    {d.time ?? 'Promo price'}
                  </p>
                </div>
                <p
                  className={`shrink-0 text-lg font-semibold leading-none sm:text-2xl tabular-nums ${i === 0 ? 'text-white' : 'text-[#7B2D8E]'}`}
                >
                  &#8358;{d[audience]}
                </p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Carbon peel */}
      <section id="carbon-peel" className="isolate scroll-mt-24 bg-white py-14 md:py-20">
        <div className="mx-auto grid max-w-6xl items-center gap-8 px-4 lg:grid-cols-2 lg:gap-14">
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-[#EBDCF2]">
            <Image
              src="/images/laser/glowing-skin-woman.jpg"
              alt="Woman touching her clear, glowing face"
              fill
              quality={90}
              sizes="(max-width: 1024px) 100vw, 560px"
              className="object-cover object-[50%_45%]"
            />
          </div>
          <div>
            <Heading
              title="Hollywood Carbon Peel"
              caption="New. A fast, glass-skin treatment powered by carbon laser."
            />
            <ul className="mt-4 sm:columns-2 sm:gap-x-10">
              {carbonPeel.map((p) => (
                <PriceLine key={p.name} name={p.name} price={p.price} />
              ))}
            </ul>
            <Link
              href="/booking"
              className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-[#7B2D8E] px-6 text-sm font-semibold text-white outline-none transition-colors hover:bg-[#6B2278] focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 sm:w-auto"
            >
              Book a carbon peel
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      {signedIn && laserTips.length > 0 && (
        <SkinCareTips skinType={preferences?.skinType} tips={laserTips} pageType="laser" />
      )}

      {/* Membership and closing call to action */}
      <section className="isolate bg-white pb-14 md:pb-20">
        <div className="mx-auto grid max-w-6xl gap-4 px-4 md:grid-cols-[5fr_7fr]">
          <div className="flex flex-col justify-between gap-6 rounded-3xl bg-[#F6EEF9] p-6 sm:p-8">
            <div>
              <Crown className="h-7 w-7 text-[#7B2D8E]" aria-hidden />
              <h2 className="mt-4 text-xl font-bold leading-tight text-gray-900">Platinum Subscription</h2>
              <p className="mt-2 text-pretty text-sm leading-relaxed text-gray-600">
                &#8358;500,000+ a year. Discounts on facials, body, waxing and nails. Fully transferable.
              </p>
            </div>
            <Link
              href="/booking"
              className="inline-flex min-h-12 items-center justify-center rounded-full border border-[#7B2D8E] px-6 text-sm font-semibold text-[#7B2D8E] outline-none transition-colors hover:bg-white focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2"
            >
              Subscribe
            </Link>
          </div>
          <div className="relative flex flex-col justify-between gap-6 overflow-hidden rounded-3xl bg-[#7B2D8E] p-6 text-white sm:p-8">
            <LogoButterfly className="pointer-events-none absolute -bottom-6 -right-4 w-44 text-white/10" />
            <div className="relative">
              <h2 className="text-balance text-2xl font-bold leading-tight md:text-3xl">
                {signedIn && user ? `Ready to book, ${user.firstName}?` : 'Ready for smoother skin?'}
              </h2>
              <p className="mt-2 max-w-[44ch] text-pretty text-sm leading-relaxed text-white/85">
                {signedIn
                  ? 'Pick a branch and a time for your next session.'
                  : 'Book a consultation and we\u2019ll guide you to the right treatment.'}
              </p>
            </div>
            <div className="relative flex flex-col gap-3 sm:flex-row">
              <Link
                href="/booking"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full bg-white px-6 text-sm font-semibold text-[#7B2D8E] outline-none transition-colors hover:bg-[#F6EEF9] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#7B2D8E]"
              >
                Book now
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Link>
              <a
                href="tel:+2349061836625"
                className="inline-flex min-h-12 items-center justify-center gap-2 rounded-full border border-white/50 px-6 text-sm font-semibold text-white outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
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
