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
import { getSwipeStep, getThumbnailOrigin } from '@/lib/hero-slider'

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
  /** Photo slides: size and position of the picture, so the faces stay clear of the circle */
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
    frame: 'top-[-24vw] h-[100vw] w-full sm:top-[-16%] sm:h-[120%] lg:top-0 lg:h-full [&>img]:object-[0%_22%] 2xl:[&>img]:object-[0%_30%]',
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
    frame: 'top-[-43vw] h-[118vw] w-[118vw] max-[389px]:top-[-50vw] sm:top-[-35%] sm:h-[135%] sm:w-full lg:top-[-22%] lg:h-[130%] xl:top-0 xl:h-full [&>img]:object-[0%_60%]',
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
    frame: 'top-[-32vw] h-[115vw] w-[115vw] sm:top-0 sm:h-full sm:w-full [&>img]:object-[0%_25%] 2xl:[&>img]:object-[0%_42%]',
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
                      animationDuration: '600ms',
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

/**
 * The solid plum circle that holds the words on photo slides, with a deep plum
 * rim and two hairline rings that ripple outward once per slide. It is placed
 * relative to the text block, so the words stay on it however they wrap.
 */
function HeroCircle({ visible, rippleKey }: { visible: boolean; rippleKey: number }) {
  return (
    <div
      aria-hidden="true"
      className={`absolute -z-10 pointer-events-none transition-opacity duration-500 left-[calc(74px-98vw)] top-[-26px] size-[196vw] sm:left-[-360px] sm:top-[-166px] sm:size-[1000px] lg:left-[-473px] lg:top-[-284px] lg:size-[1120px] ${
        visible ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <div key={rippleKey}>
        <span className="hero-ripple-wave absolute -inset-2 lg:-inset-[26px] rounded-full border border-white" />
        <span className="hero-ripple absolute -inset-[26px] lg:-inset-[62px] rounded-full border border-white/50 [animation-delay:120ms]" />
        <span className="hero-ripple absolute -inset-[17px] lg:-inset-[44px] rounded-full border border-white/80" />
      </div>
      <span className="absolute -inset-2 lg:-inset-[26px] rounded-full bg-[#5A1D6A]" />
      <span className="absolute inset-0 rounded-full bg-[#7B2D8E]" />
      <svg viewBox="0 0 1120 1120" className="hidden lg:block absolute inset-0 size-full overflow-visible">
        <path id="hero-circle-rim" d="M560 -9.5 A569.5 569.5 0 0 1 1129.5 560" fill="none" />
        <text className="text-[10px] font-medium uppercase tracking-[0.5em]" fill="#F5ECF8">
          <textPath href="#hero-circle-rim" startOffset="65%">
            Dermaspace · Estd. 2019
          </textPath>
        </text>
      </svg>
    </div>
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

  const newYearSlide = useMemo(
    () =>
      seasonalSlide === 'new-year'
        ? buildNewYearSlide(getNewYearEdition(getLagosCalendarDate(seasonNow)).targetYear)
        : null,
    [seasonalSlide, seasonNow],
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
          '--hero-from-radius': origin && `${origin.radius}px`,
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
  const titleStepMs = 28
  const highlightDelay = active.title.length * titleStepMs + 180
  const underlineDelay = highlightDelay + active.highlight.length * titleStepMs + 120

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
      className="relative h-[500px] sm:h-[520px] lg:h-[560px] bg-white overflow-hidden touch-pan-y touch-pinch-zoom"
    >
      {/* Slides. The one that is leaving stays in place underneath, so the new
          one opens over it. */}
      <div className="absolute inset-x-0 top-0 bottom-[73px] bg-[#7B2D8E] overflow-hidden">
        <div
          ref={stageRef}
          aria-hidden="true"
          className="absolute inset-y-0 right-0 left-0 sm:left-[474px] lg:left-[max(570px,calc(50%-70px))] pointer-events-none"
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
                  <NewYearHeroIllustration active={isActiveSlide && isInView && !isDocHidden} />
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
              className={`absolute inset-y-0 right-0 left-0 sm:left-[474px] lg:left-[max(570px,calc(50%-70px))] overflow-hidden pointer-events-none ${layer} ${
                isActiveSlide && hasMoved ? 'hero-photo-open' : ''
              }`}
            >
              <div className={`absolute left-0 ${slide.frame}`}>
                <Image
                  src={slide.image}
                  alt={slide.title}
                  fill
                  quality={90}
                  sizes="(min-width: 1024px) 60vw, 118vw"
                  referrerPolicy="no-referrer"
                  className={`object-cover transition-transform duration-[6000ms] ease-out motion-reduce:transition-none ${
                    isActiveSlide ? 'scale-[1.03]' : 'scale-100'
                  }`}
                  priority={index === firstPhotoSlideIndex && isActiveSlide}
                />
              </div>
            </div>
          )
        })}
      </div>

      {/* Left edge vertical wordmark: seasonal slides only, and only where the
          page margin is wide enough to hold it. Photo slides carry it on the circle. */}
      {active.festive && (
        <div
          aria-hidden="true"
          className="hidden min-[1400px]:flex absolute left-5 top-0 bottom-24 items-center pointer-events-none"
        >
          <span
            className="text-[10px] font-medium uppercase tracking-[0.5em] text-white/70 whitespace-nowrap"
            style={{ writingMode: 'vertical-rl', transform: 'rotate(180deg)' }}
          >
            Dermaspace · Estd. 2019
          </span>
        </div>
      )}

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
                <span className="absolute inset-0 flex items-center justify-center text-[#F5ECF8]">
                  {slide.theme === 'new-year' ? (
                    <Clock aria-hidden="true" className="w-5 h-5" />
                  ) : (
                    <Snowflake aria-hidden="true" className="w-5 h-5" />
                  )}
                </span>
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
        <div
          className={`flex-1 min-h-0 flex sm:items-center ${active.festive ? 'items-center' : 'items-end'}`}
        >
          <div
            className={`w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 sm:py-8 ${
              active.festive ? 'py-5' : 'pb-1'
            }`}
          >
            <div className="relative max-w-2xl">
              <HeroCircle visible={!active.festive} rippleKey={safeSlideIndex} />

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
                    animation: `hero-char-in 700ms ease-out ${underlineDelay + 150}ms both`,
                  }}
                >
                  {active.description}
                </p>
              </div>

              {/* CTA Buttons */}
              <div
                key={`cta-${safeSlideIndex}`}
                className={`flex flex-wrap items-center gap-y-2 sm:gap-3 mb-3 sm:mb-5 ${
                  active.festive ? 'gap-x-2' : 'gap-x-1.5'
                }`}
                style={{
                  animation: `hero-char-in 700ms ease-out ${underlineDelay + 280}ms both`,
                }}
              >
                <button
                  onClick={scrollToBooking}
                  className="group relative inline-flex items-center gap-2 pl-5 pr-2 py-2 bg-white hover:bg-[#F5ECF8] text-[#7B2D8E] text-sm font-semibold rounded-full transition-colors duration-300 outline-offset-2 focus-visible:outline-2 focus-visible:outline-white"
                >
                  <span className="relative">Book Appointment</span>
                  <span className="relative flex items-center justify-center w-8 h-8 rounded-full bg-[#7B2D8E] text-white transition-transform duration-300 group-hover:translate-x-0.5">
                    <ArrowRight className="w-4 h-4" />
                  </span>
                </button>
                <Link
                  href={active.secondaryHref}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-white text-sm font-semibold rounded-full border border-white/60 hover:bg-white/10 hover:border-white transition-all duration-300 outline-offset-2 focus-visible:outline-2 focus-visible:outline-white"
                >
                  {active.secondaryLabel}
                </Link>
              </div>

              {/* Trust Indicators - Hidden on mobile */}
              <div
                key={`trust-${safeSlideIndex}`}
                className="hidden sm:flex flex-wrap items-center gap-x-6 gap-y-2"
                style={{
                  animation: `hero-char-in 700ms ease-out ${underlineDelay + 400}ms both`,
                }}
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

                <span aria-hidden="true" className="h-4 w-px bg-white/25" />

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
