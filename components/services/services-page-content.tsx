'use client'

import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight } from 'lucide-react'
import { useUserPersonalization } from '@/hooks/use-user-personalization'
import FavoriteButton from '@/components/favorite-button'
import { naira } from '@/components/previews/preview-data'
import { useLiveTreatments } from '@/components/previews/use-live-treatments'
import { SERVICES_CATALOG } from '@/lib/services-catalog'
import PersonalizedHero from './personalized-hero'
import RecommendedForYou from './recommended-for-you'
import QuickRebook from './quick-rebook'
import SkinCareTips from './skin-care-tips'
import ServiceCTA from './service-cta'
// Semantic search bar — sits right under the hero so visitors who
// browse by concern (not by category name) have a clear entry point
// before they have to commit to one of the four category cards.
import SemanticServiceSearch from './semantic-service-search'

const BODY_PHOTO =
  'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/beautiful-african-woman-resting-relaxing-with-sea-salt-back-spa-salon-5-768x512-1.jpg-qzDnc9aVQiTjypUgkMMu2l5wqwyRZG.webp'

// preferenceKeys map to dashboard preference options: 'Facials', 'Body Treatments', 'Massages', 'Manicure & Pedicure', 'Waxing', 'Laser'
// `show` lists the treatments each card prices; names, times and prices come from the live catalog.
const serviceCategories = [
  {
    id: 'facials',
    title: 'Facial Treatments',
    short: 'Facials',
    preferenceKeys: ['Facials'], // Matches dashboard preferences
    description: 'From deep cleansing to acne care, matched to your skin.',
    image: '/images/services/facial-care.jpg',
    thumb: 'object-[62%_50%]',
    imagePosition: 'object-[75%_50%]',
    href: '/services/facial-treatments',
    slugs: ['facial-treatments'],
    show: ['deep-cleansing-facial', 'acne-facial', 'hydra-facial'],
  },
  {
    id: 'body',
    title: 'Body Treatments',
    short: 'Body',
    preferenceKeys: ['Body Treatments', 'Massages'], // Matches dashboard preferences
    description: 'Massages, scrubs and steam that let your whole body rest.',
    image: BODY_PHOTO,
    thumb: 'object-[18%_50%]',
    imagePosition: 'object-[25%_50%]',
    href: '/services/body-treatments',
    slugs: ['body-treatments'],
    show: ['swedish-massage', 'hot-stone-massage', 'detox-body-scrub-steam'],
  },
  {
    id: 'nails',
    title: 'Nail Care',
    short: 'Nails',
    preferenceKeys: ['Manicure & Pedicure'], // Matches dashboard preferences
    description: 'Neat manicures and pedicures, finished by hand.',
    image: '/images/dermaspace-nail-care-hd.jpg',
    thumb: 'object-[60%_45%]',
    imagePosition: 'object-[center_62%]',
    href: '/services/nail-care',
    slugs: ['nail-care'],
    show: ['classic-manicure', 'jelly-pedicure', 'gel-polish'],
  },
  {
    id: 'waxing',
    title: 'Waxing',
    short: 'Waxing',
    preferenceKeys: ['Waxing'], // Matches dashboard preferences
    description: 'Warm wax and a gentle hand, from brows to full body.',
    image: '/images/services/waxing-pot.jpg',
    thumb: 'object-[60%_50%]',
    imagePosition: 'object-[70%_50%]',
    href: '/services/waxing',
    slugs: ['waxing'],
    show: ['underarm-wax', 'full-leg-wax', 'full-body-wax'],
  },
  {
    id: 'laser',
    title: 'Laser',
    short: 'Laser',
    preferenceKeys: ['Laser'], // Matches dashboard preferences
    description: 'Hair removal and carbon peels for women and men.',
    image: '/images/laser/dermaspace-therapist.webp',
    thumb: 'object-center',
    imagePosition: 'object-[50%_72%]',
    href: '/laser-tech',
    slugs: ['laser-hair-removal', 'laser-package-deals', 'hollywood-peel'],
    show: ['laser-upper-lip', 'laser-full-body', 'full-face-carbon-peel'],
  },
]

export default function ServicesPageContent() {
  const {
    isLoggedIn,
    isLoading,
    preferences,
    recentBookings,
    recentServices,
    lastVisitDate,
    skinTips,
    getGreetingMessage,
    getPersonalizedSubtitle,
  } = useUserPersonalization()
  const { catalog = SERVICES_CATALOG } = useLiveTreatments()

  return (
    <>
      {/* Personalized Hero Section */}
      <PersonalizedHero
        isLoggedIn={isLoggedIn}
        isLoading={isLoading}
        greeting={getGreetingMessage()}
        subtitle={getPersonalizedSubtitle()}
        skinType={preferences?.skinType}
      />

      {/* Jump to a category */}
      <nav aria-label="Service categories" className="bg-white">
        <ul className="mx-auto grid max-w-md grid-cols-5 gap-1 px-4 pb-1 pt-5 md:pt-7">
          {serviceCategories.map((c) => (
            <li key={c.id}>
              <a
                href={`#${c.id}`}
                className="group flex flex-col items-center gap-1.5 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2"
              >
                <span className="rounded-full border-2 border-[#D9B8E6] p-[3px] transition-colors group-hover:border-[#7B2D8E]">
                  <span className="relative block size-11 overflow-hidden rounded-full bg-[#EBDCF2] md:size-12">
                    <Image
                      src={c.image}
                      alt=""
                      fill
                      quality={90}
                      sizes="160px"
                      referrerPolicy="no-referrer"
                      className={`object-cover ${c.thumb}`}
                    />
                  </span>
                </span>
                <span className="text-xs font-semibold text-gray-900">{c.short}</span>
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {/* Semantic search — first thing a visitor sees after the hero.
          Concern-first ("I get spots before my period") routes to the
          right treatment + blog article via Upstash Vector. */}
      <SemanticServiceSearch />

      {/* Recommended For You Section - Only for logged-in users with preferences */}
      {isLoggedIn && !isLoading && preferences && (
        <RecommendedForYou
          skinType={preferences.skinType}
          concerns={preferences.concerns}
          preferredServices={preferences.preferredServices}
          tips={skinTips}
          pageType="services"
        />
      )}

      {/* Quick Rebook Section - Only for logged-in users with booking history */}
      {isLoggedIn && !isLoading && recentServices.length > 0 && (
        <QuickRebook
          recentServices={recentServices}
          lastVisitDate={lastVisitDate}
          recentBookings={recentBookings}
        />
      )}

      {/* Categories: a wide photo with its price card resting on it, side to side */}
      <section className="bg-[#FAF6FC] py-10 md:py-14">
        <div className="mx-auto max-w-4xl px-4">
          <h2 className="text-center text-2xl font-bold leading-tight tracking-tight text-gray-900 md:text-3xl">
            {isLoggedIn && !isLoading ? 'All' : 'Choose your'}{' '}
            <span className="font-serif italic text-[#7B2D8E]">
              {isLoggedIn && !isLoading ? 'services' : 'treatment'}
            </span>
          </h2>
          <div className="mt-6 space-y-6 md:mt-8 md:space-y-8">
            {serviceCategories.map((category, i) => {
              const favourite =
                isLoggedIn &&
                preferences?.preferredServices?.some((pref) => category.preferenceKeys.includes(pref))
              const all = catalog
                .filter((c) => category.slugs.includes(c.slug))
                .flatMap((c) => c.treatments)
              const listed = category.show
                .map((id) => all.find((t) => t.id === id))
                .filter((t) => t !== undefined)
              const flip = i % 2 === 1
              return (
                <article
                  key={category.id}
                  id={category.id}
                  className="group relative scroll-mt-24 md:grid md:grid-cols-12 md:items-center"
                >
                  <div
                    className={`relative aspect-[16/11] overflow-hidden rounded-2xl bg-[#EBDCF2] md:row-start-1 md:aspect-[16/10] ${
                      flip ? 'md:col-span-8 md:col-start-5' : 'md:col-span-8 md:col-start-1'
                    }`}
                  >
                    <Image
                      src={category.image}
                      alt=""
                      fill
                      quality={90}
                      sizes="(max-width: 768px) 120vw, 600px"
                      referrerPolicy="no-referrer"
                      className={`object-cover ${category.imagePosition} transition-transform duration-700 motion-safe:group-hover:scale-[1.03]`}
                    />
                    {favourite && (
                      <span className="absolute left-3 top-3 rounded-full bg-[#7B2D8E] px-3 py-1 text-xs font-semibold text-white">
                        Your favourite
                      </span>
                    )}
                    <div className={`absolute top-3 z-20 ${flip ? 'right-3' : 'right-3 md:left-3 md:right-auto'}`}>
                      <FavoriteButton
                        itemType="category"
                        itemId={category.href}
                        label={category.title}
                        href={category.href}
                        variant="overlay"
                      />
                    </div>
                  </div>

                  <div
                    className={`relative mx-3 -mt-10 rounded-2xl bg-white p-4 md:row-start-1 md:mx-0 md:mt-0 md:p-5 ${
                      flip ? 'md:col-span-5 md:col-start-1' : 'md:col-span-5 md:col-start-8'
                    }`}
                  >
                    <h3 className="text-lg font-bold leading-tight text-gray-900">
                      {/* The whole card is the link; the heart sits above it. */}
                      <Link
                        href={category.href}
                        className="outline-none after:absolute after:inset-0 after:z-10 after:rounded-2xl focus-visible:after:ring-2 focus-visible:after:ring-[#7B2D8E] focus-visible:after:ring-offset-2"
                      >
                        {category.title}
                      </Link>
                    </h3>
                    <p className="mt-1 text-pretty text-[13px] leading-snug text-gray-600">
                      {category.description}
                    </p>
                    <ul className="mt-3 divide-y divide-[#F1E8F5] border-y border-[#F1E8F5]">
                      {listed.map((t) => (
                        <li key={t.id} className="flex items-center justify-between gap-4 py-2">
                          <span className="min-w-0">
                            <span className="block text-[13px] font-semibold leading-snug text-gray-900">{t.name}</span>
                            <span className="block text-[11px] text-gray-600">{t.duration}</span>
                          </span>
                          <span className="shrink-0 text-[13px] font-semibold tabular-nums text-[#7B2D8E]">
                            {naira(t.priceFrom)}
                          </span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-3 flex items-center justify-between gap-3 text-[13px] font-semibold text-[#7B2D8E]">
                      See all {all.length} treatments
                      <span className="grid size-8 shrink-0 place-items-center rounded-full bg-[#7B2D8E] text-white transition-colors group-hover:bg-[#4A1458]">
                        <ArrowRight
                          className="size-4 transition-transform motion-safe:group-hover:translate-x-0.5"
                          aria-hidden
                        />
                      </span>
                    </p>
                  </div>
                </article>
              )
            })}
          </div>
        </div>
      </section>

      {/* Skin Care Tips Section - Only for logged-in users */}
      {isLoggedIn && !isLoading && skinTips.length > 0 && (
        <SkinCareTips skinType={preferences?.skinType} tips={skinTips} pageType="services" />
      )}

      {/* CTA Section */}
      <ServiceCTA />
    </>
  )
}
