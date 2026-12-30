'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import useSWR from 'swr'
import { ArrowRight, Clock, MapPin, Pause, Play, Snowflake, Star } from 'lucide-react'
import { ChristmasHeroIllustration } from './christmas-hero-illustration'
import { NewYearHeroIllustration } from './new-year-hero-illustration'
import { getHeroSeasonalSlide, getNewYearEdition } from '@/lib/celebrations'
import { getLagosCalendarDate } from '@/lib/birthday'
import { getSwipeStep } from '@/lib/hero-slider'

// Toggle to false (or turn off Festive in Admin) to revert the hero back to the 3 standard slides.
// The slide also switches itself off after Dec 30 (Africa/Lagos).
const CHRISTMAS_HERO_SLIDE_ENABLED = true

const SLIDE_DURATION_MS = 6000

const festiveFetcher = (url: string) =>
  fetch(url, { cache: 'no-store' }).then((r) => r.json())

interface HeroSlide {
  /** The slide's own photo, shown whole. Seasonal slides draw a scene instead. */
  image?: string
  eyebrow: string
  title: string
  highlight: string
  description: string
  secondaryLabel: string
  secondaryHref: string
  festive?: boolean
  /** Which seasonal artwork a festive slide shows (defaults to Christmas) */
  theme?: 'christmas' | 'new-year'
}

const CHRISTMAS_SLIDE: HeroSlide = {
  eyebrow: 'Christmas at Dermaspace',
  title: 'Wrapped in calm,',
  highlight: 'gifted with glow',
  description:
    'Treat yourself or someone special to restorative spa rituals, festive packages, and gift cards this season.',
  secondaryLabel: 'Explore Packages',
  secondaryHref: '/packages',
  festive: true,
  theme: 'christmas',
}

/** New Year slide (Dec 31–Jan 7, Lagos); the year comes from the date. */
function buildNewYearSlide(targetYear: number): HeroSlide {
  return {
    eyebrow: 'New Year at Dermaspace',
    title: 'A fresh year,',
    highlight: 'a fresh glow',
    description: `Start ${targetYear} rested and radiant. Book your first facial, massage or spa package of the year.`,
    secondaryLabel: 'Explore Packages',
    secondaryHref: '/packages',
    festive: true,
    theme: 'new-year',
  }
}

const BASE_SLIDES: HeroSlide[] = [
  {
    image: '/images/hero-1.jpg',
    eyebrow: 'Skin Care',
    title: 'Skin that feels',
    highlight: 'like yours',
    description:
      'Facials, peels and treatments for Lagos weather and Lagos skin. No gimmicks, just results you can see.',
    secondaryLabel: 'View Services',
    secondaryHref: '/services',
  },
  {
    image: '/images/hero-2.jpg',
    eyebrow: 'Body & Spa',
    title: 'An afternoon',
    highlight: 'off your shoulders',
    description:
      'Massages, scrubs and steam in a quiet room. You walk out lighter than you walked in.',
    secondaryLabel: 'View Services',
    secondaryHref: '/services',
  },
  {
    image: '/images/hero-3.jpg',
    eyebrow: 'Therapy',
    title: 'A therapist who',
    highlight: 'knows your skin',
    description:
      'We listen first, recommend second, and build a plan that fits your life.',
    secondaryLabel: 'View Services',
    secondaryHref: '/services',
  },
]

/** The outline of the photo wing: two round corners, two pointed ones. */
const WING_OUTLINE =
  'M0 95V44A44 44 0 0 1 44 0H95A5 5 0 0 1 100 5V56A44 44 0 0 1 56 100H5A5 5 0 0 1 0 95Z'

export default function Hero() {
  const { data: festiveData } = useSWR<{ enabled: boolean }>(
    CHRISTMAS_HERO_SLIDE_ENABLED ? '/api/festive' : null,
    festiveFetcher,
    {
      revalidateOnFocus: false,
      revalidateOnMount: true,
      dedupingInterval: 60_000,
    },
  )

  // One clock reading per mount, so both seasonal checks see the same date.
  const seasonNow = useMemo(() => new Date(), [])

  // The tested rules in lib/celebrations.ts decide the seasonal slide:
  // Christmas Dec 1-30 (Lagos) while Festive is on and the toggle above is
  // true; New Year Dec 31-Jan 7 (Lagos) regardless of Festive.
  const seasonalSlide = getHeroSeasonalSlide({
    festiveEnabled:
      CHRISTMAS_HERO_SLIDE_ENABLED && (festiveData ? festiveData.enabled !== false : true),
    now: seasonNow,
  })

  const showChristmasSlide = seasonalSlide === 'christmas'

  const newYearEdition = useMemo(
    () => getNewYearEdition(getLagosCalendarDate(seasonNow)),
    [seasonNow],
  )

  const newYearSlide = useMemo(
    () => (seasonalSlide === 'new-year' ? buildNewYearSlide(newYearEdition.targetYear) : null),
    [seasonalSlide, newYearEdition],
  )

  const slides = useMemo(
    () => [
      ...(showChristmasSlide ? [CHRISTMAS_SLIDE] : []),
      ...(newYearSlide ? [newYearSlide] : []),
      ...BASE_SLIDES,
    ],
    [showChristmasSlide, newYearSlide],
  )

  const [currentSlide, setCurrentSlide] = useState(0)
  const [isPaused, setIsPaused] = useState(false)
  const [isHovered, setIsHovered] = useState(false)
  const [isKeyboardInside, setIsKeyboardInside] = useState(false)
  const [isInView, setIsInView] = useState(true)
  const [isDocHidden, setIsDocHidden] = useState(false)
  // The first photos load with the page, the rest once it has settled.
  const [isSettled, setIsSettled] = useState(false)
  const sectionRef = useRef<HTMLElement | null>(null)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const remainingRef = useRef(SLIDE_DURATION_MS)

  const safeSlideIndex = currentSlide % slides.length

  const goToSlide = useCallback(
    (index: number) => setCurrentSlide((index + slides.length) % slides.length),
    [slides.length],
  )

  const nextSlide = useCallback(() => goToSlide(safeSlideIndex + 1), [goToSlide, safeSlideIndex])
  const prevSlide = useCallback(() => goToSlide(safeSlideIndex - 1), [goToSlide, safeSlideIndex])

  useEffect(() => {
    const el = sectionRef.current
    if (!el || typeof IntersectionObserver === 'undefined') return
    const observer = new IntersectionObserver(
      ([entry]) => setIsInView(entry.isIntersecting),
      { threshold: 0.05 },
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  // Native listeners: React misses the leave when what was under the pointer
  // has just been replaced (the pause icon, or a slide's words).
  useEffect(() => {
    const el = sectionRef.current
    if (!el) return
    const enter = (e: PointerEvent) => {
      if (e.pointerType === 'mouse') setIsHovered(true)
    }
    const leave = () => setIsHovered(false)
    el.addEventListener('pointerenter', enter)
    el.addEventListener('pointerleave', leave)
    return () => {
      el.removeEventListener('pointerenter', enter)
      el.removeEventListener('pointerleave', leave)
    }
  }, [])

  useEffect(() => {
    const onVis = () => setIsDocHidden(document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setIsSettled(true), 1500)
    return () => window.clearTimeout(timer)
  }, [])

  // Visitors who ask for less motion start on a still slide; Play still works.
  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)')
    const apply = () => setIsPaused(preference.matches)
    apply()
    preference.addEventListener('change', apply)
    return () => preference.removeEventListener('change', apply)
  }, [])

  const isRunning = !isPaused && !isHovered && !isKeyboardInside && isInView && !isDocHidden

  // Declared before the timer below, so every new slide starts with full time.
  useEffect(() => {
    remainingRef.current = SLIDE_DURATION_MS
  }, [safeSlideIndex])

  // After a pause the timer continues where it stopped, like the progress bar.
  useEffect(() => {
    if (!isRunning) return
    const startedAt = Date.now()
    const timer = window.setTimeout(nextSlide, remainingRef.current)
    return () => {
      window.clearTimeout(timer)
      remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAt))
    }
  }, [isRunning, nextSlide])

  const scrollToBooking = () => {
    const bookingSection = document.getElementById('booking-section')
    if (bookingSection) {
      bookingSection.scrollIntoView({ behavior: 'smooth' })
    }
  }

  const active = slides[safeSlideIndex]
  const photoSlides = slides.filter((s) => !s.festive)

  return (
    <section
      ref={sectionRef}
      aria-roledescription="carousel"
      aria-label="Dermaspace highlights"
      onFocus={(e) => {
        if (e.target.matches(':focus-visible')) setIsKeyboardInside(true)
      }}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setIsKeyboardInside(false)
      }}
      onKeyDown={(e) => {
        if (e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return
        if (e.key === 'ArrowRight') nextSlide()
        else if (e.key === 'ArrowLeft') prevSlide()
      }}
      onTouchStart={(e) => {
        const touch = e.touches[0]
        touchStartRef.current =
          e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null
      }}
      onTouchCancel={() => {
        touchStartRef.current = null
      }}
      onTouchEnd={(e) => {
        const start = touchStartRef.current
        touchStartRef.current = null
        if (!start) return
        const touch = e.changedTouches[0]
        const step = getSwipeStep(touch.clientX - start.x, touch.clientY - start.y)
        if (step === 1) nextSlide()
        else if (step === -1) prevSlide()
      }}
      className="relative flex flex-col overflow-hidden bg-derma-600 supports-[overflow:clip]:overflow-clip touch-pan-y touch-pinch-zoom"
    >
      <div className="hero-stage relative">
        {/* The whole slider is the logo's butterfly: the photo is one wing, the
            words sit on the other. Every slide change is one wingbeat. */}
        <div aria-hidden="true" className={`hero-wings ${active.festive ? 'hero-wings-closed' : ''}`}>
          <div key={`beat-${safeSlideIndex}`} className="absolute inset-0">
            <span className="hero-wing-left absolute" />
            <span className="hero-wing-left-hind absolute" />
            <span className="hero-wing-hind absolute" />
            <span className="hero-wing-far absolute inset-0 bg-derma-300" />
            <svg className="hero-wing-rim absolute overflow-visible" viewBox="0 0 100 100" fill="none">
              <path d={WING_OUTLINE} pathLength={1} stroke="currentColor" strokeWidth={0.4} />
            </svg>
            <svg className="hero-wing-body absolute overflow-visible text-white" viewBox="-50 -100 100 150" fill="none">
              <path d="M0-50C4-46 5-20 4 4 3 22 1 38 0 46-1 38-3 22-4 4-5-20-4-46 0-50Z" fill="currentColor" />
              <path
                d="M-2-50C-5-70-16-86-34-90c-7-1-9 7-3 8M2-50C5-70 16-86 34-90c7-1 9 7 3 8"
                stroke="currentColor"
                strokeWidth={1.8}
                strokeLinecap="round"
              />
            </svg>
          </div>
          {photoSlides.map((slide) => {
            const isActive = slide === active
            if (!slide.image || (!isActive && slide !== photoSlides[0] && !isSettled)) return null
            return (
              <div key={slide.image} className={`hero-wing-photo absolute inset-0 overflow-hidden ${isActive ? '' : 'hero-wing-folded'}`}>
                <Image
                  src={slide.image}
                  alt=""
                  fill
                  quality={90}
                  sizes="(min-width: 768px) 700px, 100vw"
                  referrerPolicy="no-referrer"
                  priority={slide === photoSlides[0]}
                  className="object-cover"
                />
              </div>
            )
          })}
        </div>

          {/* Seasonal scene: covers the wings, stays behind the words */}
          {slides.map((slide, index) =>
            slide.festive ? (
              <div
                key={slide.eyebrow}
                className={`pointer-events-none absolute inset-x-0 top-0 -bottom-[73px] transition-opacity duration-500 ${index === safeSlideIndex ? '' : 'opacity-0'}`}
              >
                {slide.theme === 'new-year' ? (
                  <NewYearHeroIllustration
                    year={newYearEdition.targetYear}
                    active={index === safeSlideIndex && isInView && !isDocHidden}
                  />
                ) : (
                  <ChristmasHeroIllustration active={index === safeSlideIndex && isInView && !isDocHidden} />
                )}
              </div>
            ) : null,
          )}

        <div className={`hero-copy relative mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 ${active.festive ? 'max-md:absolute max-md:inset-x-0 max-md:top-6' : ''}`}>
          <div className="max-w-md lg:max-w-2xl">
            <div key={safeSlideIndex}>
              <div className="hero-words mb-2 flex items-center gap-2.5 sm:mb-4 sm:gap-3">
                {active.festive ? (
                  active.theme === 'new-year' ? (
                    <Clock className="size-3.5 shrink-0 text-derma-200" aria-hidden="true" />
                  ) : (
                    <Snowflake className="size-3.5 shrink-0 text-derma-200" aria-hidden="true" />
                  )
                ) : (
                  <span className="h-px w-8 bg-white/70" />
                )}
                <span className={`text-[11px] font-medium uppercase text-white sm:text-xs ${active.festive ? 'tracking-[0.28em]' : 'tracking-[0.32em]'}`}>
                  {active.eyebrow}
                </span>
                {!active.festive && <span className="h-px max-w-20 flex-1 bg-white/40" />}
              </div>

              <h1 className="hero-title mb-2 font-sans font-semibold leading-[1.08] tracking-tight text-white sm:mb-4">
                <span className="hero-line">
                  <span>{active.title}</span>
                </span>{' '}
                <span className="relative inline-block pb-3 sm:pb-4">
                  <span className="hero-line">
                    <span className="font-serif font-normal italic [animation-delay:110ms]">
                      {active.highlight}
                      <span className="text-derma-200">.</span>
                    </span>
                  </span>
                  <svg
                    aria-hidden="true"
                    className="hero-underline pointer-events-none absolute bottom-0 left-0 h-3 w-full text-derma-200"
                    viewBox="0 0 240 12"
                    preserveAspectRatio="none"
                  >
                    <path
                      d="M2 8 C 40 2, 90 12, 130 5 S 210 2, 238 7"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </h1>

              <p className="hero-words hero-description max-w-md text-sm leading-relaxed text-white/85 sm:text-base">
                {active.description}
              </p>
            </div>

            {/* The buttons stay put between slides, so they can always be tapped */}
            <div className="mt-3 flex flex-wrap items-center gap-x-1.5 gap-y-2 max-[389px]:gap-x-1 sm:mt-5 sm:gap-3 md:max-lg:gap-2">
              <button
                type="button"
                onClick={scrollToBooking}
                className="group inline-flex min-h-12 items-center gap-2 rounded-full bg-white py-2 pl-5 pr-2 text-sm font-semibold text-derma-600 outline-offset-2 transition-colors duration-300 hover:bg-derma-100 focus-visible:outline-2 focus-visible:outline-white max-[389px]:gap-1.5 max-[389px]:pl-3 max-[389px]:pr-1.5 md:max-lg:pl-4"
              >
                Book Appointment
                <span className="flex size-8 items-center justify-center rounded-full bg-derma-600 text-white transition-transform duration-300 group-hover:translate-x-0.5">
                  <ArrowRight className="size-4" aria-hidden="true" />
                </span>
              </button>
              <Link
                href={active.secondaryHref}
                className={`inline-flex min-h-12 items-center rounded-full border border-white/60 px-5 text-sm font-semibold text-white outline-offset-2 transition-colors duration-300 hover:border-white focus-visible:outline-2 focus-visible:outline-white max-[389px]:px-2.5 md:max-lg:px-3.5 ${
                  active.festive ? 'bg-derma-900 hover:bg-derma-800' : 'hover:bg-white/10'
                }`}
              >
                {active.secondaryLabel}
              </Link>
            </div>

            <div className="mt-5 hidden flex-wrap items-center gap-x-5 gap-y-2 text-sm text-white/85 sm:flex lg:mt-7">
              <span className="flex items-center gap-2">
                <span className="flex -space-x-2" aria-hidden="true">
                  {[1, 2, 3].map((n) => (
                    <Image
                      key={n}
                      src={`/images/client-${n}.jpg`}
                      alt=""
                      width={56}
                      height={56}
                      referrerPolicy="no-referrer"
                      className="size-7 rounded-full border-2 border-white/80 object-cover"
                    />
                  ))}
                  <span className="flex size-7 items-center justify-center rounded-full border-2 border-white/80 bg-derma-600 text-[10px] font-bold text-white">
                    5K+
                  </span>
                </span>
                <span className="sr-only">5K+</span>
                Happy Clients
              </span>
              <span className="flex items-center gap-2">
                <span className="flex items-center gap-0.5" aria-hidden="true">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <Star key={n} className="size-3.5 fill-white text-white" />
                  ))}
                </span>
                4.9 Rating
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="size-3.5 text-white/80" aria-hidden="true" />
                2 Locations in Lagos
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* One tab per slide; the line fills while its time runs */}
      <div className="relative bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 md:gap-4 lg:gap-7 lg:px-8">
          <span className="hidden whitespace-nowrap text-xs font-medium tabular-nums text-gray-500 min-[360px]:inline" aria-hidden="true">
            <span className="mr-1.5 font-serif text-2xl font-semibold text-derma-600">
              {String(safeSlideIndex + 1).padStart(2, '0')}
            </span>
            / {String(slides.length).padStart(2, '0')}
          </span>
          {/* Phones keep the right side free for the floating chat and music buttons */}
          <div role="group" aria-label="Choose a slide" className="flex min-w-0 flex-1 max-md:mr-[4.5rem] md:gap-2 lg:gap-5">
            {slides.map((slide, i) => {
              const isCurrent = i === safeSlideIndex
              return (
                <button
                  key={slide.eyebrow}
                  type="button"
                  onClick={() => goToSlide(i)}
                  aria-label={`Show ${slide.eyebrow}`}
                  aria-current={isCurrent ? 'true' : undefined}
                  className="group min-w-0 flex-1 lg:flex-auto py-5 text-left max-md:px-1 outline-offset-[-4px] focus-visible:outline-2 focus-visible:outline-derma-600 lg:py-4"
                >
                  <span className="block h-1 overflow-hidden rounded-full bg-derma-200 transition-colors group-hover:bg-derma-300">
                    {isCurrent && (
                      <span
                        className="block h-full origin-left rounded-full bg-derma-600"
                        style={{
                          animation: `hero-slide-progress ${SLIDE_DURATION_MS}ms linear forwards`,
                          animationPlayState: isRunning ? 'running' : 'paused',
                        }}
                      />
                    )}
                  </span>
                  <span className={`mt-2.5 hidden whitespace-nowrap text-sm font-medium lg:block ${isCurrent ? 'text-derma-600' : 'text-gray-600'}`}>
                    {slide.eyebrow}
                  </span>
                </button>
              )
            })}
          </div>
          <span aria-hidden="true" className="hidden whitespace-nowrap text-[10px] font-medium uppercase tracking-[0.4em] text-derma-600 xl:block">
            Dermaspace · Estd. 2019
          </span>
          {/* On phones it sits left, clear of the chat button */}
          <button
            type="button"
            onClick={() => setIsPaused((v) => !v)}
            aria-label={isPaused ? 'Play slides' : 'Pause slides'}
            aria-pressed={isPaused}
            className="flex size-11 flex-shrink-0 items-center justify-center rounded-full text-derma-800 transition-colors hover:bg-derma-100 focus-visible:outline-2 focus-visible:outline-derma-600 max-md:order-first max-md:-ml-3"
          >
            {isPaused ? (
              <Play className="pointer-events-none size-5" aria-hidden="true" />
            ) : (
              <Pause className="pointer-events-none size-5" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </section>
  )
}
