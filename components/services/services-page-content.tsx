'use client'

import Link from 'next/link'
import Image from 'next/image'
import { ArrowRight, Clock, Star } from 'lucide-react'
import { useUserPersonalization } from '@/hooks/use-user-personalization'
import FavoriteButton from '@/components/favorite-button'
import PersonalizedHero from './personalized-hero'
import RecommendedForYou from './recommended-for-you'
import QuickRebook from './quick-rebook'
import SkinCareTips from './skin-care-tips'
import ServiceCTA from './service-cta'
// Semantic search bar — sits right under the hero so visitors who
// browse by concern (not by category name) have a clear entry point
// before they have to commit to one of the four category cards.
import SemanticServiceSearch from './semantic-service-search'

// preferenceKeys map to dashboard preference options: 'Facials', 'Body Treatments', 'Massages', 'Manicure & Pedicure', 'Waxing', 'Laser'
const serviceCategories = [
  {
    title: 'Body Treatments',
    preferenceKeys: ['Body Treatments', 'Massages'], // Matches dashboard preferences
    description: 'Massages, scrubs and therapy sessions that let your whole body rest.',
    image:
      'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/beautiful-african-woman-resting-relaxing-with-sea-salt-back-spa-salon-5-768x512-1.jpg-qzDnc9aVQiTjypUgkMMu2l5wqwyRZG.webp',
    imagePosition: 'object-center',
    href: '/services/body-treatments',
    treatments: [
      'Hot Stone Massage',
      'Thai Massage',
      'Sports Massage',
      'Detox Body Scrub',
      'Pregnancy Massage',
      'Reflexology',
    ],
    duration: 'From 60 mins',
    rating: 4.9,
  },
  {
    title: 'Facial Treatments',
    preferenceKeys: ['Facials'], // Matches dashboard preferences
    description: 'From deep cleansing to chemical peels, matched to your skin.',
    image: '/images/laser/facial-cleanse.jpg',
    imagePosition: 'object-center',
    href: '/services/facial-treatments',
    treatments: [
      'Deep Cleansing Facial',
      'Hydra Facial',
      'Acne Facial',
      'Microneedling',
      'Chemical Peels',
      'Signature Facial',
    ],
    duration: 'From 45 mins',
    rating: 4.8,
  },
  {
    title: 'Nail Care',
    preferenceKeys: ['Manicure & Pedicure'], // Matches dashboard preferences
    description: 'Neat manicures and pedicures for healthy, beautiful nails.',
    image: '/images/dermaspace-nail-care-hd.jpg',
    imagePosition: 'object-[center_62%]',
    href: '/services/nail-care',
    treatments: [
      'Hot Wax Mani-Pedi',
      'Jelly Pedicure',
      'Classic Manicure',
      'Classic Pedicure',
      'Gel Polish',
      'Nail Art',
    ],
    duration: 'From 30 mins',
    rating: 4.7,
  },
  {
    title: 'Waxing',
    preferenceKeys: ['Waxing'], // Matches dashboard preferences
    description: 'Gentle strip and hot wax that leaves skin smooth.',
    image: '/images/laser/waxing-smooth-shoulder.jpg',
    imagePosition: 'object-center',
    href: '/services/waxing',
    treatments: ['Full Body Wax', 'Brazilian Wax', 'Bikini Wax', 'Arm Wax', 'Leg Wax', 'Underarm Wax'],
    duration: 'From 15 mins',
    rating: 4.8,
  },
  {
    title: 'Laser',
    preferenceKeys: ['Laser'], // Matches dashboard preferences
    description: 'Hair removal and carbon peels, safe on deeper skin tones.',
    image: '/images/laser-hair-removal-ng.jpg',
    imagePosition: 'object-center',
    href: '/laser-tech',
    treatments: ['Laser Hair Removal', 'Hollywood Carbon Peel', 'Package Deals'],
    duration: 'From 20 mins',
    rating: null,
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

      {/* Categories: two large, then three. Everything is readable in full. */}
      <section className="bg-white pb-14 pt-8 md:pb-20">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="text-2xl font-bold leading-tight tracking-tight text-gray-900 md:text-3xl">
            {isLoggedIn && !isLoading ? 'All services' : 'Choose your treatment'}
          </h2>
          <div className="mt-6 grid gap-x-5 gap-y-9 sm:grid-cols-2 lg:grid-cols-6">
            {serviceCategories.map((category, i) => {
              const favourite =
                isLoggedIn &&
                preferences?.preferredServices?.some((pref) => category.preferenceKeys.includes(pref))
              return (
                <article
                  key={category.title}
                  className={`group relative flex flex-col ${i < 2 ? 'lg:col-span-3' : 'lg:col-span-2'} ${
                    i === 4 ? 'sm:col-span-2' : ''
                  }`}
                >
                  <div
                    className={`relative aspect-[4/3] overflow-hidden rounded-3xl bg-[#EBDCF2] ${
                      i < 2 ? 'lg:aspect-[16/11]' : i === 4 ? 'sm:aspect-[16/8] lg:aspect-[4/3]' : ''
                    }`}
                  >
                    <Image
                      src={category.image}
                      alt=""
                      fill
                      quality={90}
                      priority={i === 0}
                      sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 570px"
                      referrerPolicy="no-referrer"
                      className={`object-cover ${category.imagePosition} transition-transform duration-700 motion-safe:group-hover:scale-[1.03]`}
                    />
                    {favourite && (
                      <span className="absolute left-3 top-3 rounded-full bg-[#7B2D8E] px-3 py-1 text-xs font-semibold text-white">
                        Your favourite
                      </span>
                    )}
                    <div className="absolute right-3 top-3 z-20">
                      <FavoriteButton
                        itemType="category"
                        itemId={category.href}
                        label={category.title}
                        href={category.href}
                        variant="overlay"
                      />
                    </div>
                  </div>

                  <div className="flex items-start justify-between gap-4 pt-4">
                    <h3 className="text-xl font-bold leading-tight text-gray-900">
                      {/* The whole card is the link; the heart sits above it. */}
                      <Link
                        href={category.href}
                        className="outline-none after:absolute after:inset-0 after:z-10 after:rounded-3xl focus-visible:after:ring-2 focus-visible:after:ring-[#7B2D8E] focus-visible:after:ring-offset-2"
                      >
                        {category.title}
                      </Link>
                    </h3>
                    <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#F6EEF9] text-[#7B2D8E] transition-colors group-hover:bg-[#7B2D8E] group-hover:text-white">
                      <ArrowRight className="h-5 w-5" aria-hidden />
                    </span>
                  </div>
                  <p className="mt-1 text-pretty text-sm leading-relaxed text-gray-600">
                    {category.description}
                  </p>
                  <p className="mt-2.5 text-pretty text-sm leading-relaxed text-gray-900">
                    {category.treatments.join(', ')}
                  </p>
                  <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] font-semibold text-[#7B2D8E]">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-4 w-4" aria-hidden />
                      {category.duration}
                    </span>
                    {category.rating && (
                      <span className="inline-flex items-center gap-1.5 tabular-nums">
                        <Star className="h-4 w-4 fill-current" aria-hidden />
                        {category.rating}
                        <span className="sr-only">out of 5</span>
                      </span>
                    )}
                  </p>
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
