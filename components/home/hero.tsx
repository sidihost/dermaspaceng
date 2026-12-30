'use client'

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import useSWR from 'swr'
import { ArrowRight, ChevronLeft, ChevronRight, Clock, MapPin, Snowflake, Star } from 'lucide-react'
import { ChristmasHeroIllustration } from './christmas-hero-illustration'
import { NewYearHeroIllustration } from './new-year-hero-illustration'
import { getHeroSeasonalSlide, getNewYearEdition } from '@/lib/celebrations'
import { getLagosCalendarDate } from '@/lib/birthday'
import { getRimPearls, getSwipeStep, getThumbnailOrigin } from '@/lib/hero-slider'

// Toggle to false (or turn off Festive in Admin) to revert the hero back to the 3 standard slides.
// The slide also switches itself off after Dec 30 (Africa/Lagos).
const CHRISTMAS_HERO_SLIDE_ENABLED = true

const SLIDE_DURATION_MS = 6000

const festiveFetcher = (url: string) =>
  fetch(url, { cache: 'no-store' }).then((r) => r.json())

interface HeroSlide {
  image: string
  eyebrow: string
  title: string
  highlight: string
  description: string
  secondaryLabel: string
  secondaryHref: string
  festive?: boolean
  /** Which seasonal artwork a festive slide shows (defaults to Christmas) */
  theme?: 'christmas' | 'new-year'
  /** Photo slides: the wide version of the picture, with more room beside the person */
  wide?: string
  /** Photo slides: cut-out of the part that steps in front of the circle (desktop) */
  front?: string
  /** Photo slides: size and position of both, so every face stays whole and clear of the circle */
  frame?: string
  /** Photo slides: crop of the small arch in the rail */
  thumb?: string
}

const CHRISTMAS_SLIDE: HeroSlide = {
  image: '/images/hero-christmas-luxury-3d.jpg',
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
    image: '',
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
    thumb: 'object-[45%_30%] scale-110',
    wide: '/images/hero-wide-1.jpg',
    front: '/images/hero-front-1.webp',
    frame: 'aspect-[3072/1664] h-[112vw] left-[-19.3vw] top-[-4.9vw] max-[389px]:h-[115.9vw] max-[389px]:left-[-23.5vw] max-[389px]:top-[-5.1vw] max-[349px]:h-[93.3vw] max-[349px]:left-0 max-[349px]:top-[-4.9vw] sm:h-[602px] sm:left-[calc(0%+12px)] sm:top-[-38px] md:h-[885px] md:left-[calc(48%-540px)] md:top-[-38px] lg:h-[calc(1.625*var(--h))] lg:[--h:max(600px,31vw)] lg:left-[calc(98px-1.293*var(--h))] lg:top-[min(-10px,470px-0.8*var(--h))]',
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
    thumb: 'object-[22%_50%] scale-110',
    wide: '/images/hero-wide-2.jpg',
    front: '/images/hero-front-2.webp',
    frame: 'aspect-[2048/1664] h-[181.3vw] left-[-64.3vw] top-[-27.5vw] max-[389px]:h-[199vw] max-[389px]:left-[-80.4vw] max-[389px]:top-[-30.3vw] max-[349px]:h-[142.7vw] max-[349px]:left-[-29.6vw] max-[349px]:top-[-21.8vw] sm:h-[804px] sm:left-[calc(30%-279px)] sm:top-[-122px] md:h-[1163px] md:left-[calc(25%-479px)] md:top-[-76px] lg:h-[calc(1.625*var(--h))] lg:[--h:max(660px,51.5vw)] lg:left-[calc(85px-1.029*var(--h))] lg:top-[min(-6px,470px-0.72*var(--h))]',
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
    thumb: 'object-[62%_50%] scale-110',
    wide: '/images/hero-wide-3.jpg',
    front: '/images/hero-front-3.webp',
    frame: 'aspect-[2560/1664] h-[116.6vw] left-[-24.2vw] top-[-3.7vw] max-[389px]:h-[125.2vw] max-[389px]:left-[-33.4vw] max-[389px]:top-[-4vw] max-[349px]:h-[101.4vw] max-[349px]:left-[-8.2vw] max-[349px]:top-[-3.3vw] sm:h-[602px] sm:left-[calc(0%+14px)] sm:top-[-34px] md:h-[802px] md:left-[calc(0%-87px)] md:top-[-25px] lg:h-[calc(1.625*var(--h))] lg:[--h:max(590px,37vw)] lg:max-xl:[--h:520px] lg:left-[calc(98px-1.107*var(--h))] lg:top-[min(-6px,462px-0.79*var(--h))]',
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
 * Splits a string into animated characters.
 * Each character is wrapped in a span with a staggered reveal delay.
 * Spaces keep their width so the mask reveals cleanly per letter.
 */
function AnimatedText({
  text,
  baseDelay = 0,
  step = 28,
  italic = false,
  className = '',
}: {
  text: string
  baseDelay?: number
  step?: number
  italic?: boolean
  className?: string
}) {
  const words = text.split(' ')
  let charOffset = 0

  return (
    <span
      className={`inline-block ${className}`}
      aria-label={text}
    >
      {words.map((word, wordIdx) => {
        const wordStart = charOffset
        charOffset += word.length + 1
        return (
          <span key={`word-${wordIdx}`}>
            <span className="inline-block whitespace-nowrap">
              {word.split('').map((char, i) => (
                <span
                  key={`${char}-${wordStart + i}`}
                  aria-hidden="true"
                  className="inline-block overflow-hidden align-baseline"
                  style={{
                    // Wide side padding with matching negative side margins:
                    // the reveal mask no longer clips italic swashes (the "f"
                    // in "gifted" used to render as "gilted") while letter
                    // spacing stays exactly as before (net +0.03em per side).
                    padding: '0.08em 0.12em 0.14em',
                    margin: '-0.08em -0.09em',
                    lineHeight: '1.08em',
                  }}
                >
                  <span
                    className={`inline-block ${italic ? 'italic' : ''}`}
                    style={{
                      animationName: 'hero-char-in',
                      animationDuration: '420ms',
                      animationTimingFunction: 'cubic-bezier(0.2, 0.8, 0.2, 1)',
                      animationFillMode: 'both',
                      animationDelay: `${baseDelay + (wordStart + i) * step}ms`,
                    }}
                  >
                    {char}
                  </span>
                </span>
              ))}
            </span>
            {wordIdx < words.length - 1 ? '\u00A0' : null}
          </span>
        )
      })}
    </span>
  )
}

/** Rim pearls per layout: where the circle's edge is in view differs. */
const RIM_PEARLS = [
  { className: 'sm:hidden', pearls: getRimPearls(36, -100, -36, 495) },
  { className: 'hidden sm:block lg:hidden', pearls: getRimPearls(36, -50, 5, 496) },
  { className: 'hidden lg:block', pearls: getRimPearls(34, -34, 15, 488.9) },
]

/**
 * The solid plum circle that holds the words on photo slides. Its deep plum
 * rim carries pearls that light up one by one while the slide's time runs, and
 * hairline rings ripple outward once per slide. It is placed relative to the
 * text block, so the words stay on it however they wrap.
 */
function HeroCircle({
  visible,
  slideKey,
  isRunning,
}: {
  visible: boolean
  slideKey: number
  isRunning: boolean
}) {
  return (
    <div
      aria-hidden="true"
      className={`absolute -z-10 pointer-events-none transition-opacity duration-500 left-[calc(74px-98vw)] top-[-26px] size-[196vw] sm:left-[-470px] sm:top-[-166px] sm:size-[1000px] lg:left-[-473px] lg:top-[-284px] lg:size-[1120px] ${
        visible ? 'opacity-100' : 'opacity-0 delay-300'
      }`}
    >
      <div key={slideKey}>
        <span className="hero-ripple-wave absolute -inset-2 lg:-inset-[26px] rounded-full border border-white" />
        <span className="hero-ripple hidden sm:block absolute -inset-[26px] lg:-inset-[62px] rounded-full border border-white/50 [animation-delay:120ms]" />
        <span className="hero-ripple hidden sm:block absolute -inset-[17px] lg:-inset-[44px] rounded-full border border-white/80" />
      </div>
      <span className="absolute -inset-2 lg:-inset-[26px] rounded-full bg-[#5A1D6A]" />
      <span className="absolute inset-0 rounded-full bg-[#7B2D8E]" />
      {/* Very wide screens: plum all the way to the left edge */}
      <span className="hidden lg:block absolute inset-y-0 right-1/2 w-screen bg-[#7B2D8E]" />
      {visible &&
        RIM_PEARLS.map(({ className, pearls }) => (
          <svg
            key={className}
            viewBox="0 0 1000 1000"
            className={`absolute -left-2 -top-2 size-[calc(100%+16px)] lg:-left-[26px] lg:-top-[26px] lg:size-[calc(100%+52px)] overflow-visible ${className}`}
          >
            {pearls.map((pearl, i) => (
              <circle key={i} cx={pearl.x} cy={pearl.y} r="2.6" fill="#9B4DB0" />
            ))}
            <g key={slideKey} fill="#FFFFFF">
              {pearls.map((pearl, i) => (
                <circle
                  key={i}
                  cx={pearl.x}
                  cy={pearl.y}
                  r="3"
                  style={{
                    animation: `hero-pearl 260ms ease-out ${Math.round((i / pearls.length) * SLIDE_DURATION_MS)}ms both`,
                    animationPlayState: isRunning ? 'running' : 'paused',
                  }}
                />
              ))}
            </g>
          </svg>
        ))}
    </div>
  )
}

/** Small drawings for the seasonal slides' arches: the bridge and the tree. */
function SeasonThumb({ theme }: { theme: HeroSlide['theme'] }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 56 96"
      preserveAspectRatio="xMidYMax slice"
      className="absolute inset-0 size-full bg-[#40144D]"
    >
      <circle cx="28" cy="58" r="25" fill="#7B2D8E" />
      {theme === 'new-year' ? (
        <>
          <path d="M28 40L2 78M28 45L10 78M28 50L18 78M28 40L54 78M28 45L46 78M28 50L38 78" stroke="#E9D5FF" strokeWidth="1" />
          <path d="M28 32L23 80H26.5L28 58L29.5 80H33Z" fill="#FFFFFF" />
          <path d="M0 82H56V96H0Z" fill="#2C0D34" />
          <path d="M0 78H56V81H0Z" fill="#F5ECF8" />
        </>
      ) : (
        <>
          <path d="M28 34L38 52H18Z" fill="#FFFFFF" />
          <path d="M23 50H33L43 68H13Z" fill="#D8B4FE" />
          <path d="M20 66H36L48 84H8Z" fill="#FFFFFF" />
          <path d="M0 86Q28 78 56 86V96H0Z" fill="#F5ECF8" />
        </>
      )}
    </svg>
  )
}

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
  const [prevSlideIndex, setPrevSlideIndex] = useState<number | null>(null)
  const [isHovered, setIsHovered] = useState(false)
  const [isKeyboardInside, setIsKeyboardInside] = useState(false)
  const [isInView, setIsInView] = useState(true)
  const [isDocHidden, setIsDocHidden] = useState(false)
  const [isWarm, setIsWarm] = useState(false)
  const sectionRef = useRef<HTMLElement | null>(null)
  const stageRef = useRef<HTMLDivElement | null>(null)
  const thumbRefs = useRef<Array<HTMLButtonElement | null>>([])
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)
  const remainingRef = useRef(SLIDE_DURATION_MS)

  const safeSlideIndex = currentSlide % slides.length

  const goToSlide = useCallback(
    (index: number) => {
      const target = (index + slides.length) % slides.length
      if (target === safeSlideIndex) return

      // The new photo grows out of its own thumbnail. Phones have no rail, so
      // there it falls back to rising from behind the circle (see globals.css).
      const section = sectionRef.current
      const stage = stageRef.current
      const thumb = thumbRefs.current[target]
      if (section && stage) {
        const origin = thumb
          ? getThumbnailOrigin(thumb.getBoundingClientRect(), stage.getBoundingClientRect())
          : null
        const values: Record<string, string | null> = {
          '--hero-from-x': origin && `${origin.x}px`,
          '--hero-from-y': origin && `${origin.y}px`,
          '--hero-from-scale': origin && String(origin.scale),
          '--hero-from-clip': origin && `${origin.clip}px`,
        }
        for (const [name, value] of Object.entries(values)) section.style.setProperty(name, value)
      }

      setPrevSlideIndex(safeSlideIndex)
      setCurrentSlide(target)
    },
    [safeSlideIndex, slides.length],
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

  useEffect(() => {
    const onVis = () => setIsDocHidden(document.hidden)
    document.addEventListener('visibilitychange', onVis)
    return () => document.removeEventListener('visibilitychange', onVis)
  }, [])

  // Fetch the other photos once the first one has had the network to itself,
  // so a slide change never opens onto an empty frame.
  useEffect(() => {
    const timer = window.setTimeout(() => setIsWarm(true), 1500)
    return () => window.clearTimeout(timer)
  }, [])

  const isRunning = !isHovered && !isKeyboardInside && isInView && !isDocHidden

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
  const firstPhotoSlideIndex = slides.findIndex((s) => !s.festive)

  // Duration to finish the character stagger before drawing the underline
  const titleStepMs = 12
  const highlightDelay = active.title.length * titleStepMs
  const underlineDelay = highlightDelay + active.highlight.length * titleStepMs

  return (
    <section
      ref={sectionRef}
      aria-roledescription="carousel"
      aria-label="Dermaspace highlights"
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') setIsHovered(true)
      }}
      onPointerLeave={() => setIsHovered(false)}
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
      className="relative h-[500px] sm:h-[520px] lg:h-[560px] bg-white overflow-hidden supports-[overflow:clip]:overflow-clip touch-pan-y touch-pinch-zoom"
    >
      {/* Slides. The one that is leaving stays in place underneath, so the new
          one opens over it. */}
      <div className="absolute inset-x-0 top-0 bottom-[73px] bg-[#7B2D8E] overflow-hidden">
        <div
          ref={stageRef}
          aria-hidden="true"
          className="absolute inset-y-0 right-0 left-0 lg:left-[max(570px,calc(50%-70px))] pointer-events-none"
        />
        {slides.map((slide, index) => {
          const isActiveSlide = index === safeSlideIndex
          const isLeaving = index === prevSlideIndex
          const hasMoved = prevSlideIndex !== null
          const layer = isActiveSlide ? 'z-[2]' : isLeaving ? 'z-[1]' : 'opacity-0'

          if (slide.festive) {
            return (
              <div
                key={slide.eyebrow}
                className={`absolute inset-x-0 top-0 -bottom-[73px] pointer-events-none ${layer} ${
                  isActiveSlide && hasMoved ? 'hero-scene-in' : ''
                }`}
              >
                {slide.theme === 'new-year' ? (
                  <NewYearHeroIllustration
                    year={newYearEdition.targetYear}
                    active={isActiveSlide && isInView && !isDocHidden} />
                ) : (
                  <ChristmasHeroIllustration active={isActiveSlide && isInView && !isDocHidden} />
                )}
              </div>
            )
          }

          if (!isActiveSlide && !isLeaving && !isWarm) return null
          return (
            <div
              key={slide.eyebrow}
              className={`absolute inset-y-0 right-0 left-0 lg:left-[max(570px,calc(50%-70px))] overflow-hidden pointer-events-none ${layer} ${
                isActiveSlide && hasMoved ? 'hero-photo-open' : ''
              }`}
            >
              <div className={`absolute max-w-none ${slide.frame}`}>
                <Image
                  src={slide.wide ?? slide.image}
                  alt={slide.title}
                  fill
                  quality={90}
                  sizes="(min-width: 1024px) max(1600px, 100vw), (min-width: 640px) 1100px, 120vw"
                  referrerPolicy="no-referrer"
                  className="object-cover"
                  priority={index === firstPhotoSlideIndex && isActiveSlide}
                />
              </div>
            </div>
          )
        })}
      </div>

      {/* Right edge rail of arch thumbnails (desktop only, interactive) */}
      <div className="hidden lg:flex absolute right-3 xl:right-6 top-0 bottom-[73px] z-20 flex-col items-center justify-center gap-2.5">
        {slides.map((slide, i) => {
          const isCurrent = i === safeSlideIndex
          return (
            <button
              key={slide.eyebrow}
              ref={(el) => {
                thumbRefs.current[i] = el
              }}
              type="button"
              onClick={() => goToSlide(i)}
              aria-label={`Jump to slide ${i + 1}: ${slide.eyebrow}`}
              aria-current={isCurrent ? 'true' : undefined}
              className={`relative w-11 xl:w-14 rounded-t-full rounded-b-md overflow-hidden border-2 bg-[#5A1D6A] cursor-pointer transition-[height,border-color] duration-500 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-white focus-visible:border-[#2C0D34] ${
                isCurrent
                  ? 'h-[76px] xl:h-24 border-white'
                  : 'h-14 xl:h-[68px] border-[#E9D5FF] hover:border-white'
              }`}
            >
              {slide.festive ? (
                <SeasonThumb theme={slide.theme} />
              ) : (
                <Image
                  src={slide.image}
                  alt=""
                  fill
                  sizes="128px"
                  referrerPolicy="no-referrer"
                  className={`object-cover ${slide.thumb}`}
                />
              )}
              <span
                aria-hidden="true"
                className={`absolute inset-x-0 bottom-0 h-1.5 bg-[#7B2D8E] origin-left transition-transform duration-500 motion-reduce:transition-none ${
                  isCurrent ? 'scale-x-100' : 'scale-x-0'
                }`}
              />
            </button>
          )
        })}
      </div>

      {/* Main Content */}
      <div className="hero-copy relative z-10 h-full flex flex-col">
        {/* The person in the photo, in front of the circle and behind the words */}
        <div aria-hidden="true" className="hidden lg:block absolute right-0 top-0 bottom-[73px] left-[max(570px,calc(50%-70px))] -z-[5] pointer-events-none">
          {slides.map((slide, index) => {
            const isActiveSlide = index === safeSlideIndex
            if (!slide.front || (!isActiveSlide && !isWarm)) return null
            return (
              <div
                key={slide.front}
                className={`absolute max-w-none transition-opacity duration-200 ${slide.frame} ${
                  !isActiveSlide ? 'opacity-0' : prevSlideIndex !== null ? 'hero-front-in' : ''
                }`}
              >
                <Image
                  src={slide.front}
                  alt=""
                  fill
                  sizes="max(1600px, 100vw)"
                  referrerPolicy="no-referrer"
                  className="object-cover"
                />
              </div>
            )
          })}
        </div>

        <div
          className={`flex-1 min-h-0 flex sm:items-center ${active.festive ? 'items-start' : 'items-end'}`}
        >
          <div
            className={`w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 sm:py-8 ${
              active.festive ? 'pt-6' : 'pb-1'
            }`}
          >
            <div className="relative max-w-2xl">
              <HeroCircle visible={!active.festive} slideKey={safeSlideIndex} isRunning={isRunning} />

              {/* Eyebrow */}
              <div
                key={`eyebrow-${safeSlideIndex}`}
                className="relative mb-3 sm:mb-4 flex items-center gap-2.5 sm:gap-3"
              >
                {active.festive ? (
                  <>
                    {active.theme === 'new-year' ? (
                      <Clock
                        aria-hidden="true"
                        className="w-3.5 h-3.5 text-[#E9D5FF] shrink-0"
                        style={{ animation: 'hero-char-in 520ms ease-out 40ms both' }}
                      />
                    ) : (
                      <Snowflake
                        aria-hidden="true"
                        className="w-3.5 h-3.5 text-[#E9D5FF] shrink-0"
                        style={{ animation: 'hero-char-in 520ms ease-out 40ms both' }}
                      />
                    )}
                    <span
                      className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.28em] text-[#F5ECF8]"
                      style={{
                        animation: 'hero-char-in 520ms ease-out 100ms both',
                      }}
                    >
                      {active.eyebrow}
                    </span>
                  </>
                ) : (
                  <>
                    <span
                      className="h-px bg-white/70"
                      style={{
                        animation: 'hero-char-in 520ms ease-out both',
                        width: '32px',
                      }}
                    />
                    <span
                      className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.32em] text-white"
                      style={{
                        animation: 'hero-char-in 520ms ease-out 120ms both',
                      }}
                    >
                      {active.eyebrow}
                    </span>
                    <span
                      className="h-px bg-white/40 flex-1 max-w-[80px]"
                      style={{
                        animation: 'hero-char-in 520ms ease-out 220ms both',
                      }}
                    />
                  </>
                )}
              </div>

              {/* Title with per-character reveal */}
              <div
                key={`title-${safeSlideIndex}`}
                className="relative mb-3 sm:mb-4"
              >
                <h1 className="font-sans text-3xl sm:text-4xl md:text-5xl lg:text-[3.5rem] font-semibold text-white leading-[1.08] tracking-tight text-balance">
                  <AnimatedText
                    text={active.title}
                    baseDelay={0}
                    step={titleStepMs}
                  />
                  <br />
                  <span className="relative inline-block pb-3 sm:pb-4">
                    <span className="font-serif italic font-normal text-white">
                      <AnimatedText
                        text={active.highlight}
                        baseDelay={highlightDelay}
                        step={titleStepMs}
                        italic
                      />
                      <span
                        className="text-[#E9D5FF] inline-block"
                        style={{
                          animation: `hero-char-in 500ms ease-out ${underlineDelay}ms both`,
                        }}
                      >
                        .
                      </span>
                    </span>

                    {/* Highlight flourish, drawn left to right */}
                    <svg
                      aria-hidden="true"
                      className="absolute left-0 bottom-0 w-full h-3 pointer-events-none"
                      viewBox="0 0 240 12"
                      preserveAspectRatio="none"
                    >
                      <path
                        d={
                          active.festive
                            ? 'M2 8 C 40 3, 95 10, 140 5 S 212 3, 238 7'
                            : 'M2 8 C 40 2, 90 12, 130 5 S 210 2, 238 7'
                        }
                        fill="none"
                        stroke="#E9D5FF"
                        strokeWidth="2"
                        strokeLinecap="round"
                        style={{
                          animation: `hero-underline-reveal 750ms cubic-bezier(0.22, 1, 0.36, 1) ${underlineDelay}ms both`,
                        }}
                      />
                    </svg>
                  </span>
                </h1>
              </div>

              {/* Description */}
              <div
                key={`desc-${safeSlideIndex}`}
                className="relative mb-4 sm:mb-5 min-h-[48px] sm:min-h-[52px]"
              >
                <p
                  className="text-sm sm:text-base text-white/85 max-w-md leading-relaxed"
                  style={{
                    animation: 'hero-copy-in 320ms ease-out 60ms both',
                  }}
                >
                  {active.description}
                </p>
              </div>

              {/* CTA Buttons: they stay put between slides, so they can always be tapped */}
              <div
                className={`flex flex-wrap items-center gap-y-2 sm:gap-3 mb-3 sm:mb-5 ${
                  active.festive ? 'gap-x-2' : 'gap-x-1.5 max-[389px]:-mr-2 max-[389px]:gap-x-1'
                }`}
              >
                <button
                  onClick={scrollToBooking}
                  className="group relative inline-flex items-center gap-2 pl-5 pr-2 max-[389px]:gap-1.5 max-[389px]:pl-3.5 max-[389px]:pr-1.5 py-2 bg-white hover:bg-[#F5ECF8] text-[#7B2D8E] text-sm font-semibold rounded-full transition-colors duration-300 outline-offset-2 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <span className="relative">Book Appointment</span>
                  <span className="relative flex items-center justify-center w-8 h-8 rounded-full bg-[#7B2D8E] text-white transition-transform duration-300 group-hover:translate-x-0.5">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </button>
                <Link
                  href={active.secondaryHref}
                  className={`inline-flex items-center gap-2 px-5 max-[389px]:px-3 py-2.5 text-white text-sm font-semibold rounded-full border border-white/60 hover:border-white transition-colors duration-300 outline-offset-2 focus-visible:outline-2 focus-visible:outline-white ${
                    active.festive ? 'bg-[#40144D] hover:bg-[#5A1D6A]' : 'hover:bg-white/10'
                  }`}
                >
                  {active.secondaryLabel}
                </Link>
              </div>

              {/* Trust Indicators - Hidden on mobile */}
              <div
                className="hidden sm:flex flex-wrap items-center gap-x-6 gap-y-2 max-w-[480px] lg:max-w-none"
              >
                <div className="flex items-center gap-2">
                  <div className="flex -space-x-2">
                    <div className="w-7 h-7 rounded-full overflow-hidden border-2 border-white/80">
                      <Image
                        src="/images/client-1.jpg"
                        alt="Happy client"
                        width={28}
                        height={28}
                        referrerPolicy="no-referrer"
                        className="object-cover w-full h-full"
                      />
                    </div>
                    <div className="w-7 h-7 rounded-full overflow-hidden border-2 border-white/80">
                      <Image
                        src="/images/client-2.jpg"
                        alt="Happy client"
                        width={28}
                        height={28}
                        referrerPolicy="no-referrer"
                        className="object-cover w-full h-full"
                      />
                    </div>
                    <div className="w-7 h-7 rounded-full overflow-hidden border-2 border-white/80">
                      <Image
                        src="/images/client-3.jpg"
                        alt="Happy client"
                        width={28}
                        height={28}
                        referrerPolicy="no-referrer"
                        className="object-cover w-full h-full"
                      />
                    </div>
                    <div className="w-7 h-7 rounded-full bg-[#7B2D8E] flex items-center justify-center text-white text-[10px] font-bold border-2 border-white/80">
                      5K+
                    </div>
                  </div>
                  <span className="text-xs sm:text-sm text-white/85">
                    Happy Clients
                  </span>
                </div>

                <span aria-hidden="true" className="h-4 w-px bg-white/25" />

                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-0.5">
                    {[...Array(5)].map((_, i) => (
                      <Star
                        key={i}
                        className="w-3.5 h-3.5 text-white fill-white"
                      />
                    ))}
                  </div>
                  <span className="text-xs sm:text-sm text-white/85">
                    4.9 Rating
                  </span>
                </div>

                <span aria-hidden="true" className="hidden lg:block h-4 w-px bg-white/25" />

                <div className="flex items-center gap-1.5">
                  <MapPin className="w-3.5 h-3.5 text-white/80" />
                  <span className="text-xs sm:text-sm text-white/85">
                    2 Locations in Lagos
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Navigation Bar */}
        <div className="bg-white border-t border-gray-100">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="flex items-center justify-between py-4">
              {/* Slide Counter + Progress */}
              <div className="flex items-center gap-3">
                <span className="font-serif text-2xl font-semibold text-[#7B2D8E] tabular-nums">
                  {String(safeSlideIndex + 1).padStart(2, '0')}
                </span>
                <div className="w-10 min-[360px]:w-16 sm:w-24 h-[3px] bg-gray-200 rounded-full overflow-hidden">
                  <div
                    key={safeSlideIndex}
                    className="h-full w-full bg-[#7B2D8E] rounded-full origin-left"
                    style={{
                      animation: `hero-slide-progress ${SLIDE_DURATION_MS}ms linear forwards`,
                      animationPlayState: isRunning ? 'running' : 'paused',
                    }}
                  />
                </div>
                <span className="text-xs font-medium text-gray-500 tabular-nums">
                  / {String(slides.length).padStart(2, '0')}
                </span>
              </div>

              {/* Phone and tablet pagination: the rail's arches in miniature */}
              <div className="flex lg:hidden items-end" role="group" aria-label="Hero slide pagination">
                {slides.map((slide, i) => (
                  <button
                    key={slide.eyebrow}
                    type="button"
                    onClick={() => goToSlide(i)}
                    aria-label={`Go to slide ${i + 1}: ${slide.eyebrow}`}
                    aria-current={i === safeSlideIndex ? 'true' : undefined}
                    className="group/arch flex h-8 w-[18px] min-[360px]:w-5 items-end justify-center pb-2 rounded-sm focus-visible:outline-2 focus-visible:outline-[#7B2D8E]"
                  >
                    <span
                      className={`block w-2.5 rounded-t-full rounded-b-[2px] transition-all duration-300 motion-reduce:transition-none ${
                        i === safeSlideIndex
                          ? 'h-[18px] bg-[#7B2D8E]'
                          : 'h-3 bg-gray-300 group-hover/arch:bg-gray-400'
                      }`}
                    />
                  </button>
                ))}
              </div>

              {/* Wordmark, where the bar has room for it */}
              <span
                aria-hidden="true"
                className="hidden lg:block text-[10px] font-medium uppercase tracking-[0.5em] text-[#7B2D8E] whitespace-nowrap"
              >
                Dermaspace · Estd. 2019
              </span>

              {/* Navigation Arrows */}
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={prevSlide}
                  className="w-10 h-10 rounded-full border border-gray-200 hover:border-[#7B2D8E] hover:text-[#7B2D8E] flex items-center justify-center text-gray-600 transition-colors duration-200 outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#7B2D8E]"
                  aria-label="Previous slide"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={nextSlide}
                  className="w-10 h-10 rounded-full bg-[#7B2D8E] hover:bg-[#5A1D6A] flex items-center justify-center text-white transition-colors duration-200 outline-offset-2 focus-visible:outline-2 focus-visible:outline-[#7B2D8E]"
                  aria-label="Next slide"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
