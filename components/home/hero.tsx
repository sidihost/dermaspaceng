'use client'

import { useState, useEffect, useCallback, useRef, useMemo, type CSSProperties } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import useSWR from 'swr'
import { MapPin, Pause, Play, Star } from 'lucide-react'
import { ChristmasHeroIllustration } from './christmas-hero-illustration'
import { NewYearHeroIllustration } from './new-year-hero-illustration'
import { getHeroSeasonalSlide, getNewYearEdition } from '@/lib/celebrations'
import { getLagosCalendarDate } from '@/lib/birthday'
import { getSwipeStep } from '@/lib/hero-slider'
import { FlutteringButterfly } from '@/components/shared/fluttering-butterfly'

// Toggle to false (or turn off Festive in Admin) to revert the hero back to the 3 standard slides.
// The slide also switches itself off after Dec 30 (Africa/Lagos).
const CHRISTMAS_HERO_SLIDE_ENABLED = true

const SLIDE_DURATION_MS = 6000

const festiveFetcher = (url: string) =>
  fetch(url, { cache: 'no-store' }).then((r) => r.json())

interface HeroPhoto {
  src: string
  /** Which part of the photo stays in view inside its petal */
  position?: string
}

interface HeroSlide {
  /** Three photos of its own: the large petal first. Seasonal slides draw a scene instead. */
  photos?: HeroPhoto[]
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
    photos: [
      { src: '/images/hero/skin-1.webp', position: '50% 22%' },
      { src: '/images/hero/skin-2.webp', position: '50% 45%' },
      { src: '/images/hero/skin-3.webp', position: '50% 60%' },
    ],
    eyebrow: 'Skin Care',
    title: 'Skin that feels',
    highlight: 'like yours',
    description:
      'Facials, peels and treatments for Lagos weather and Lagos skin. No gimmicks, just results you can see.',
    secondaryLabel: 'View Services',
    secondaryHref: '/services',
  },
  {
    photos: [
      { src: '/images/hero/body-1.webp', position: '40% 38%' },
      { src: '/images/hero/body-3.webp', position: '45% 75%' },
      { src: '/images/hero/body-2.webp', position: '50% 42%' },
    ],
    eyebrow: 'Body & Spa',
    title: 'An afternoon',
    highlight: 'off your shoulders',
    description:
      'Massages, scrubs and steam in a quiet room. You walk out lighter than you walked in.',
    secondaryLabel: 'View Services',
    secondaryHref: '/services',
  },
  {
    photos: [
      { src: '/images/hero/therapy-1.webp', position: '55% 22%' },
      { src: '/images/hero/therapy-2.webp', position: '50% 45%' },
      { src: '/images/hero/therapy-3.webp', position: '50% 70%' },
    ],
    eyebrow: 'Therapy',
    title: 'A therapist who',
    highlight: 'knows your skin',
    description:
      'We listen first, recommend second, and build a plan that fits your life.',
    secondaryLabel: 'View Services',
    secondaryHref: '/services',
  },
]

/**
 * Three petals that fit together like the wings of the logo's butterfly. Each
 * slide opens them another way (large one left, on top, right) around the
 * point where the butterfly sits, so changing slides reads as one wingbeat.
 */
const G = 'var(--petal-gap)'
const BIG = 'var(--petal-big)'
const MID = 'var(--petal-mid)'
const TIP = 'var(--petal-tip)'

interface PetalPose {
  joint: CSSProperties
  petals: CSSProperties[]
}

const POSES: PetalPose[] = [
  {
    joint: { left: '60%', top: '44%' },
    petals: [
      { left: '0%', top: '0%', width: `calc(60% - ${G})`, height: '100%', borderRadius: `${BIG} ${TIP} ${BIG} ${TIP}` },
      { left: `calc(60% + ${G})`, top: '0%', width: `calc(40% - ${G})`, height: `calc(44% - ${G})`, borderRadius: `${TIP} ${MID} ${TIP} ${MID}` },
      { left: `calc(60% + ${G})`, top: `calc(44% + ${G})`, width: `calc(40% - ${G})`, height: `calc(56% - ${G})`, borderRadius: `${MID} ${TIP} ${MID} ${TIP}` },
    ],
  },
  {
    joint: { left: '44%', top: '58%' },
    petals: [
      { left: '0%', top: '0%', width: '100%', height: `calc(58% - ${G})`, borderRadius: `${BIG} ${TIP} ${BIG} ${TIP}` },
      { left: '0%', top: `calc(58% + ${G})`, width: `calc(44% - ${G})`, height: `calc(42% - ${G})`, borderRadius: `${TIP} ${MID} ${TIP} ${MID}` },
      { left: `calc(44% + ${G})`, top: `calc(58% + ${G})`, width: `calc(56% - ${G})`, height: `calc(42% - ${G})`, borderRadius: `${MID} ${TIP} ${MID} ${TIP}` },
    ],
  },
  {
    joint: { left: '40%', top: '56%' },
    petals: [
      { left: `calc(40% + ${G})`, top: '0%', width: `calc(60% - ${G})`, height: '100%', borderRadius: `${TIP} ${BIG} ${TIP} ${BIG}` },
      { left: '0%', top: '0%', width: `calc(40% - ${G})`, height: `calc(56% - ${G})`, borderRadius: `${MID} ${TIP} ${MID} ${TIP}` },
      { left: '0%', top: `calc(56% + ${G})`, width: `calc(40% - ${G})`, height: `calc(44% - ${G})`, borderRadius: `${TIP} ${MID} ${TIP} ${MID}` },
    ],
  },
]

/** The large petal is wider than the small ones, and full width on the second slide. */
const PETAL_SIZES = [
  '(min-width: 1024px) 820px, (min-width: 768px) 460px, 100vw',
  '(min-width: 1024px) 420px, (min-width: 768px) 240px, 60vw',
  '(min-width: 1024px) 420px, (min-width: 768px) 240px, 60vw',
]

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
  // While a seasonal scene covers the petals they wait on the first photo.
  const activePhoto = Math.max(0, photoSlides.indexOf(active))
  const pose = POSES[activePhoto % POSES.length]
  const ink = active.festive ? 'text-white' : 'text-derma-900'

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
      className="relative flex flex-col overflow-hidden bg-derma-100 supports-[overflow:clip]:overflow-clip touch-pan-y touch-pinch-zoom"
    >
      <div className="relative">
        <div className="hero-stage mx-auto grid max-w-7xl gap-4 px-4 max-md:content-start pb-6 pt-3 md:grid-cols-[1fr_1.1fr] md:items-center md:gap-8 md:py-6 lg:grid-cols-[1fr_1.12fr] lg:gap-12 lg:px-8 lg:py-6">
          {/* The petals */}
          <div aria-hidden="true" className={`hero-petals relative md:order-2 ${active.festive ? 'invisible' : ''}`}>
            {pose.petals.map((shape, petal) => (
              <div key={petal} className="hero-petal absolute overflow-hidden bg-derma-300" style={shape}>
                {photoSlides.map((slide, i) => {
                  const photo = slide.photos?.[petal]
                  if (!photo || (i !== activePhoto && !isSettled)) return null
                  return (
                    <Image
                      key={photo.src}
                      src={photo.src}
                      alt=""
                      fill
                      quality={90}
                      sizes={PETAL_SIZES[petal]}
                      referrerPolicy="no-referrer"
                      priority={i === 0}
                      className={`hero-photo object-cover ${i === activePhoto ? 'z-[1]' : 'hero-photo-waiting'}`}
                      style={{ objectPosition: photo.position }}
                    />
                  )
                })}
              </div>
            ))}
            {/* The butterfly flies to wherever the wings meet */}
            <span
              className="hero-joint absolute z-[2] flex size-16 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-[6px] border-derma-100 bg-derma-600 text-white lg:size-28 lg:border-[10px]"
              style={pose.joint}
            >
              <FlutteringButterfly key={safeSlideIndex} className="hero-flutter size-7 lg:size-12" />
            </span>
          </div>

          {/* Seasonal scene: covers the petals, stays behind the words */}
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

          <div className={`relative ${active.festive ? 'max-md:absolute max-md:inset-x-4 max-md:top-5' : ''}`}>
            <div key={safeSlideIndex} className="min-h-[190px] min-[360px]:min-h-[172px] md:min-h-[220px] lg:min-h-[258px]">
              <h1 className={`font-serif text-[2.2rem] font-medium leading-[1.06] tracking-[-0.02em] min-[360px]:text-[2.4rem] sm:text-5xl md:whitespace-nowrap md:text-[2.5rem] lg:text-[3.2rem] xl:text-[4.15rem] ${ink}`}>
                <span className="hero-line">
                  <span>{active.title}</span>
                </span>{' '}
                <span className="hero-line">
                  <span className={`italic [animation-delay:110ms] ${active.festive ? 'text-derma-200' : 'text-derma-600'}`}>
                    {active.highlight}
                  </span>
                </span>
              </h1>
              <p
                className={`hero-words mt-3 max-w-md text-pretty text-[15px] leading-relaxed lg:mt-4 lg:text-lg ${active.festive ? 'text-white/90' : 'text-gray-700'}`}
              >
                {active.description}
              </p>
            </div>

            {/* The buttons stay put between slides, so they can always be tapped */}
            <div className="mt-4 flex flex-wrap items-center gap-2 lg:mt-6 lg:gap-3">
              <button
                type="button"
                onClick={scrollToBooking}
                className={`inline-flex min-h-12 items-center gap-2 rounded-full px-4 text-sm font-semibold sm:px-5 sm:text-[15px] md:px-4 md:text-sm lg:text-[15px] transition-colors outline-offset-4 focus-visible:outline-2 lg:px-7 ${
                  active.festive
                    ? 'bg-white text-derma-800 hover:bg-derma-100 focus-visible:outline-white'
                    : 'bg-derma-600 text-white hover:bg-derma-800 focus-visible:outline-derma-600'
                }`}
              >
                Book appointment
              </button>
              <Link
                href={active.secondaryHref}
                className={`inline-flex min-h-12 items-center rounded-full px-4 text-sm font-semibold sm:px-5 sm:text-[15px] md:px-4 md:text-sm lg:text-[15px] transition-colors outline-offset-4 focus-visible:outline-2 lg:px-7 ${
                  active.festive
                    ? 'bg-derma-600 text-white hover:bg-derma-500 focus-visible:outline-white'
                    : 'bg-white text-derma-800 hover:bg-derma-200 focus-visible:outline-derma-600'
                }`}
              >
                {active.secondaryLabel}
              </Link>
            </div>

            <div className={`mt-6 hidden items-center gap-5 whitespace-nowrap text-sm lg:flex xl:gap-6 ${active.festive ? 'text-white/90' : 'text-gray-700'}`}>
              <span className="flex items-center gap-2.5">
                <span className="hidden -space-x-2 xl:flex" aria-hidden="true">
                  {[1, 2, 3].map((n) => (
                    <Image
                      key={n}
                      src={`/images/client-${n}.jpg`}
                      alt=""
                      width={64}
                      height={64}
                      referrerPolicy="no-referrer"
                      className={`size-8 rounded-full border-2 object-cover ${active.festive ? 'border-derma-900' : 'border-derma-100'}`}
                    />
                  ))}
                </span>
                5K+ happy clients
              </span>
              <span className="flex items-center gap-1.5">
                <Star className="size-4 fill-current text-derma-500" aria-hidden="true" />
                4.9 rating
              </span>
              <span className="flex items-center gap-1.5">
                <MapPin className="size-4 text-derma-500" aria-hidden="true" />
                2 locations in Lagos
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* One tab per slide; the line fills while its time runs */}
      <div className="relative bg-white">
        <div className="mx-auto flex max-w-7xl items-center gap-2 px-4 md:gap-4 lg:gap-10 lg:px-8">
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
                  className="group min-w-0 flex-1 py-5 text-left max-md:px-1 outline-offset-[-4px] focus-visible:outline-2 focus-visible:outline-derma-600 lg:py-4"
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
                  <span className={`mt-2.5 hidden text-sm lg:block ${isCurrent ? 'font-semibold text-derma-800' : 'text-gray-600'}`}>
                    {slide.eyebrow}
                  </span>
                </button>
              )
            })}
          </div>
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
