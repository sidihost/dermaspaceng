'use client'

import { useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, BicepsFlexed, Clock, Crown, Feather, HeartHandshake, Layers, Mars, Phone, ShieldCheck, Timer, Venus } from 'lucide-react'
import { useUserPersonalization } from '@/hooks/use-user-personalization'
import { LogoButterfly } from '@/components/previews/preview-parts'
import { LaserHero } from '@/components/laser/laser-hero'
import {
  AREA_PICTURES,
  CARBON_LASER_PICTURE,
  FULL_BODY_PICTURE,
  TREATMENT_PICTURES,
} from '@/components/laser/laser-pictures'
import {
  BackIcon,
  BellyIcon,
  BikiniIcon,
  ElbowIcon,
  FaceIcon,
  FaceMaskIcon,
  FullBodyIcon,
  HalfBackIcon,
  HalfBodyIcon,
  HalfFaceIcon,
  HalfNeckIcon,
  HandpieceIcon,
  KneeIcon,
  LegIcon,
  NeckIcon,
  UnderarmIcon,
  type LaserIcon,
} from '@/components/laser/laser-icons'
import RecommendedForYou from '@/components/services/recommended-for-you'
import QuickRebook from '@/components/services/quick-rebook'
import SkinCareTips from '@/components/services/skin-care-tips'

type Audience = 'women' | 'men'

const zoneGroups = [
  {
    title: 'Face and neck',
    tab: 'Face' as const,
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
    tab: 'Body' as const,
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
    tab: 'Bikini' as const,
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
    tab: 'Legs' as const,
    zones: [
      { name: 'Half Leg', women: '70,000', men: '70,000', time: '45 min' },
      { name: 'Full Leg', women: '150,000', men: '160,000', time: '1 hr' },
    ],
  },
]

const packageDeals = [
  { name: 'Full Body', icons: [FullBodyIcon], women: '500,000', men: '600,000', time: '2 hr' },
  { name: 'Half Body', icons: [HalfBodyIcon], women: '300,000', men: '350,000', time: '1 hr 30 min' },
  { name: 'Chin + Neck', icons: [FaceIcon, NeckIcon], women: '70,000', men: '90,000', promo: true },
  { name: 'Full Leg + Bikini Line', icons: [LegIcon, BikiniIcon], women: '160,000', men: '170,000', promo: true },
  { name: 'Full Arm + Under Arm', icons: [BicepsFlexed, UnderarmIcon], women: '130,000', men: '145,000', promo: true },
  { name: 'Bikini Line + Belly Line', icons: [BikiniIcon, BellyIcon], women: '50,000', men: '70,000', promo: true },
  { name: 'Underarm + Hollywood', icons: [UnderarmIcon, BikiniIcon], women: '140,000', men: '150,000', promo: true },
]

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
    picture: TREATMENT_PICTURES.hairRemoval,
  },
  {
    href: '#carbon-peel',
    icon: FaceMaskIcon,
    title: 'Hollywood Carbon Peel',
    copy: 'A fast facial for clear, glassy skin.',
    from: '30,000',
    picture: TREATMENT_PICTURES.carbonPeel,
  },
  {
    href: '#packages',
    icon: Layers,
    title: 'Package Deals',
    copy: 'Treat areas together and save on every session.',
    from: '50,000',
    picture: TREATMENT_PICTURES.packages,
  },
]

const features = [
  { icon: Timer, title: 'Fast results', description: 'Visible after a few sessions' },
  { icon: ShieldCheck, title: 'Safe tech', description: 'FDA-cleared lasers' },
  { icon: HeartHandshake, title: 'Gentle care', description: 'Minimal discomfort' },
  { icon: Feather, title: 'Long-lasting', description: 'Smooth skin for months' },
]

/** Section header: its icon in a lens, then a two-voice title. */
function Heading({
  icon: Icon,
  title,
  accent,
  caption,
}: {
  icon: LaserIcon
  title: string
  accent: string
  caption?: string
}) {
  return (
    <div className="flex flex-col items-center text-center">
      <span className="grid size-[52px] place-items-center rounded-full border-2 border-dashed border-[#C79BDB]">
        <span className="grid size-10 place-items-center rounded-full bg-[#7B2D8E] text-white">
          <Icon className="size-5" strokeWidth={1.75} aria-hidden />
        </span>
      </span>
      <h2 className="mt-3 text-balance text-2xl font-bold leading-tight tracking-tight text-gray-900 md:text-3xl">
        {title} <span className="font-serif italic text-[#7B2D8E]">{accent}</span>
      </h2>
      {caption && (
        <p className="mt-1.5 max-w-[46ch] text-pretty text-sm leading-relaxed text-gray-600">{caption}</p>
      )}
    </div>
  )
}

/** Women / Men prices. One price at a time keeps every name readable. */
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
    <fieldset className="mx-auto flex w-full max-w-[260px] rounded-full bg-[#EBDCF2] p-1">
      <legend className="sr-only">Show prices for</legend>
      {(['women', 'men'] as const).map((option) => {
        const Icon = option === 'women' ? Venus : Mars
        return (
          <label
            key={option}
            className={`flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#7B2D8E] has-[:focus-visible]:ring-offset-2 ${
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
            <Icon className="size-4" aria-hidden />
            {option === 'women' ? 'Women' : 'Men'}
          </label>
        )
      })}
    </fieldset>
  )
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
  const [area, setArea] = useState(0)
  const signedIn = isLoggedIn && !isLoading
  const zoneGroup = zoneGroups[area]
  const areaPicture = AREA_PICTURES[zoneGroup.tab][audience]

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
      <section className="isolate bg-white pt-10 md:pt-14">
        <div className="mx-auto max-w-4xl px-4">
          <h2 className="text-center text-2xl font-bold leading-tight tracking-tight text-gray-900 md:text-3xl">
            Choose your <span className="font-serif italic text-[#7B2D8E]">treatment</span>
          </h2>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {treatments.map((t) => (
              <a
                key={t.title}
                href={t.href}
                className="group flex flex-col overflow-hidden rounded-2xl bg-[#4A1458] text-white outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2"
              >
                <span className="relative block aspect-[3/2] overflow-hidden rounded-b-[50%_9%] bg-[#9A5BAA]">
                  <Image
                    src={t.picture.src}
                    alt={t.picture.alt}
                    fill
                    quality={90}
                    sizes="(max-width: 768px) 100vw, 420px"
                    className="object-cover transition-transform duration-700 motion-safe:group-hover:scale-[1.04]"
                  />
                </span>
                <span className="flex flex-1 items-end justify-between gap-4 p-4 md:flex-col md:items-stretch">
                  <span>
                    <span className="block text-lg font-bold leading-tight">{t.title}</span>
                    <span className="mt-1 block text-pretty text-[13px] leading-snug text-[#EBDCF2]">{t.copy}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-3 rounded-full bg-white py-1.5 pl-4 pr-1.5 text-[#7B2D8E] md:justify-between">
                    <span>
                      <span className="block text-[10px] font-medium leading-tight">From</span>
                      <span className="block text-sm font-bold leading-tight tabular-nums">&#8358;{t.from}</span>
                    </span>
                    <span className="grid size-8 place-items-center rounded-full bg-[#7B2D8E] text-white transition-colors group-hover:bg-[#4A1458]">
                      <ArrowRight className="size-4" aria-hidden />
                    </span>
                  </span>
                </span>
              </a>
            ))}
          </div>

          <ul className="mt-4 grid grid-cols-2 gap-x-4 gap-y-5 rounded-2xl bg-[#F6EEF9] px-4 py-6 text-center text-gray-900 md:grid-cols-4">
            {features.map((f) => (
              <li key={f.title} className="flex flex-col items-center">
                <span className="grid size-11 place-items-center rounded-full bg-[#7B2D8E] text-white">
                  <f.icon className="size-5" strokeWidth={1.75} aria-hidden />
                </span>
                <span className="mt-2 block text-sm font-semibold leading-tight">{f.title}</span>
                <span className="mt-0.5 block text-balance text-xs leading-snug text-gray-600">{f.description}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* Hair removal prices */}
      <section id="pricing" className="isolate scroll-mt-20 bg-white py-12 md:py-16">
        <div className="mx-auto max-w-4xl px-4">
          <Heading
            icon={HandpieceIcon}
            title="Laser"
            accent="hair removal"
            caption="Tap an area to see its prices. Each price is for one session and includes VAT."
          />
          <div className="mt-5">
            <AudienceToggle name="hair-removal-audience" value={audience} onChange={setAudience} />
          </div>

          <fieldset className="mx-auto mt-6 grid max-w-md grid-cols-4 gap-2">
            <legend className="sr-only">Body area</legend>
            {zoneGroups.map((g, i) => (
              <label
                key={g.title}
                className={`flex cursor-pointer flex-col items-center gap-2 rounded-xl text-[13px] font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#7B2D8E] has-[:focus-visible]:ring-offset-2 ${
                  i === area ? 'text-[#7B2D8E]' : 'text-gray-600 hover:text-[#7B2D8E]'
                }`}
              >
                <input
                  type="radio"
                  name="laser-area"
                  aria-label={g.title}
                  checked={i === area}
                  onChange={() => setArea(i)}
                  className="sr-only"
                />
                <span
                  className={`rounded-full border-[3px] p-[3px] transition-colors ${
                    i === area ? 'border-[#7B2D8E]' : 'border-[#EBDCF2]'
                  }`}
                >
                  <span className="relative block size-16 overflow-hidden rounded-full bg-[#9A5BAA]">
                    <Image src={AREA_PICTURES[g.tab][audience].src} alt="" fill sizes="110px" className="object-cover" />
                  </span>
                </span>
                {g.tab}
              </label>
            ))}
          </fieldset>

          <div className="mt-5 overflow-hidden rounded-2xl bg-[#F6EEF9] md:grid md:grid-cols-2">
            <div className="relative aspect-[3/2] overflow-hidden rounded-b-[50%_9%] bg-[#9A5BAA] md:aspect-auto md:rounded-none md:rounded-r-[9%_50%]">
              <Image
                key={areaPicture.src}
                src={areaPicture.src}
                alt={areaPicture.alt}
                fill
                quality={90}
                sizes="(max-width: 768px) 100vw, 720px"
                className="object-cover"
              />
            </div>
            <div className="min-w-0">
              <div className="px-4 pb-1 pt-4 md:px-6">
                <h3 className="text-[15px] font-bold text-gray-900">{zoneGroup.title}</h3>
                <ul className="mt-1 divide-y divide-[#E4D3EC] md:min-h-[440px]">
                  {zoneGroup.zones.map((z) => (
                    <li key={z.name} className="flex items-center justify-between gap-4 py-2">
                      <div className="min-w-0">
                        <p className="text-[13px] font-semibold leading-snug text-gray-900">
                          {z.name}
                          {'promo' in z && z.promo && (
                            <span className="ml-2 inline-block rounded-full bg-[#7B2D8E] px-2 py-0.5 align-middle text-[10px] font-semibold leading-snug text-white">
                              Promo
                            </span>
                          )}
                        </p>
                        <p className="flex items-center gap-1 text-[11px] text-gray-600">
                          <Clock className="size-3" aria-hidden />
                          {z.time}
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-bold tabular-nums text-[#7B2D8E]">&#8358;{z[audience]}</p>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
          <div className="mt-5 flex flex-col sm:items-center">
            <Link href="/booking" className={plumButton}>
              Book hair removal
              <ArrowRight className="h-4 w-4" aria-hidden />
            </Link>
          </div>
        </div>
      </section>

      {/* Packages */}
      <section id="packages" className="isolate scroll-mt-20 bg-[#F6EEF9] py-12 md:py-16">
        <div className="mx-auto max-w-4xl px-4">
          <Heading
            icon={Layers}
            title="Package"
            accent="deals"
            caption="Treat areas together and save on every session."
          />
          <div className="mt-5">
            <AudienceToggle name="package-audience" value={audience} onChange={setAudience} />
          </div>
          <ul className="mt-5 grid grid-cols-2 gap-3 md:grid-cols-3">
            {packageDeals.map((d, i) =>
              i === 0 ? (
                <li
                  key={d.name}
                  className="col-span-2 overflow-hidden rounded-2xl bg-[#4A1458] text-white md:col-span-3 md:grid md:grid-cols-[3fr_2fr]"
                >
                  <div className="relative aspect-[3/2] overflow-hidden rounded-b-[50%_9%] bg-[#9A5BAA] md:rounded-none md:rounded-r-[9%_50%]">
                    <Image
                      src={FULL_BODY_PICTURE.src}
                      alt={FULL_BODY_PICTURE.alt}
                      fill
                      quality={90}
                      sizes="(max-width: 768px) 100vw, 560px"
                      className="object-cover"
                    />
                  </div>
                  <div className="flex items-end justify-between gap-4 p-4 md:flex-col md:items-start md:justify-center md:p-8">
                    <div>
                      <p className="text-lg font-bold leading-snug">{d.name}</p>
                      <p className="text-xs text-[#EBDCF2]">{d.time}</p>
                    </div>
                    <p className="text-2xl font-bold leading-none tabular-nums">&#8358;{d[audience]}</p>
                  </div>
                </li>
              ) : (
                <li key={d.name} className="flex flex-col rounded-2xl bg-white p-4 text-gray-900">
                  <span className="flex items-center gap-1.5 text-[#7B2D8E]">
                    {d.icons.map((Icon, n) => (
                      <span
                        key={n}
                        className={`grid size-10 place-items-center rounded-full border-2 border-white bg-[#F1E4F6] ${n ? '-ml-3.5' : ''}`}
                      >
                        <Icon className="size-5" strokeWidth={1.75} />
                      </span>
                    ))}
                  </span>
                  <p className="mt-2.5 text-balance text-[13px] font-semibold leading-snug">{d.name}</p>
                  <p className="text-[11px] text-gray-600">{d.time ?? 'Promo price'}</p>
                  <p className="mt-auto pt-2.5 text-base font-bold leading-none tabular-nums text-[#7B2D8E]">
                    &#8358;{d[audience]}
                  </p>
                </li>
              ),
            )}
          </ul>
        </div>
      </section>

      {/* Carbon peel */}
      <section id="carbon-peel" className="isolate scroll-mt-20 bg-white py-12 md:py-16">
        <div className="mx-auto max-w-4xl px-4">
          <Heading
            icon={FaceMaskIcon}
            title="Hollywood"
            accent="carbon peel"
            caption="New. A fast, glass-skin treatment powered by carbon laser."
          />
          <div className="mt-6 grid items-stretch gap-3 md:grid-cols-2 md:gap-4">
            <div className="relative aspect-[3/2] overflow-hidden rounded-2xl rounded-b-[50%_9%] bg-[#9A5BAA] md:aspect-auto md:rounded-2xl">
              <Image
                src={CARBON_LASER_PICTURE.src}
                alt={CARBON_LASER_PICTURE.alt}
                fill
                quality={90}
                sizes="(max-width: 768px) 100vw, 720px"
                className="object-cover md:object-[36%_50%]"
              />
            </div>
            <ul className="grid grid-cols-3 gap-2">
              {carbonPeel.map((c) => (
                <li
                  key={c.name}
                  className="flex flex-col items-center rounded-xl bg-[#F6EEF9] px-1.5 py-3 text-center"
                >
                  <c.icon className="size-6 text-[#7B2D8E]" strokeWidth={1.75} />
                  <p className="mt-1.5 text-xs font-semibold leading-tight text-gray-900">{c.name}</p>
                  <p className="mt-0.5 text-xs font-bold tabular-nums text-[#7B2D8E]">&#8358;{c.price}</p>
                </li>
              ))}
            </ul>
          </div>
          <div className="mt-5 flex flex-col sm:items-center">
            <Link href="/booking" className={plumButton}>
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
      <section className="isolate bg-white pb-12 md:pb-16">
        <div className="mx-auto grid max-w-4xl gap-4 px-4 md:grid-cols-[5fr_7fr]">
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
