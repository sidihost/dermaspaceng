'use client'

/**
 * CelebrationWrapped — Unified Snapchat-Style Collector Story Stage
 * -------------------------------------------------------------------
 * Powers Dermaspace's three milestone & seasonal stories:
 *   - Birthday ("Glow Year" -> /birthday)
 *   - Christmas ("Christmas Glow" -> /christmas)
 *   - New Year ("Hello [Year] Wrap" -> /new-year)
 *
 * Strict design system compliance:
 *   - Brand palette only: #7B2D8E, #5A1D6A, #3E104B, #9B4DB0, #F5ECFA, #FFFFFF, #1a0d1f
 *   - Official Dermaspace Crescent-Wing emblem (not Derma AI butterfly)
 *   - ZERO gradients (no linear/radial/repeating-linear gradients)
 *   - ZERO shadows (no shadow-*, drop-shadow-*, or boxShadow)
 *   - ZERO Sparkles or Zap icons or sparkle emojis
 *   - Polyphonic Web Audio soundtrack tailored per occasion
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { motion, AnimatePresence, MotionConfig } from 'framer-motion'
import {
  X,
  Pause,
  Play,
  ChevronLeft,
  ChevronRight,
  Music2,
  VolumeX,
} from 'lucide-react'
import { DermaspaceEmblem } from '@/components/shared/dermaspace-emblem'
import type { RecapPayload } from '@/lib/birthday'
import {
  buildCelebrationSlides,
  getCelebrationConfettiColors,
  getCelebrationThemeCopy,
  shouldPlayBirthdayCelebrationEffects,
  type CelebrationOccasion,
} from '@/lib/celebrations'
import {
  BirthdaySongPlayer,
  type SongPlaybackState,
} from '@/lib/birthday-song'
import type { RecapPhotos } from '@/lib/recap-photos'
import { RecapBackdrop } from './art'
import {
  FinishedCard,
  MiniCard,
  SlideIntro,
  SlideJoined,
  SlideLocation,
  SlideShare,
  SlideStats,
  SlideTreatment,
  SlideWish,
} from './recap-slides'
import { useRecapShare } from './use-recap-share'

const BRAND = '#7B2D8E'

export default function CelebrationWrapped({
  recap,
  photos,
  occasion = 'birthday',
}: {
  recap: RecapPayload
  photos: RecapPhotos
  occasion?: CelebrationOccasion
}) {
  const router = useRouter()
  const slides = useMemo(
    () => buildCelebrationSlides(occasion, recap),
    [occasion, recap],
  )
  const theme = useMemo(
    () => getCelebrationThemeCopy(occasion, recap),
    [occasion, recap],
  )

  const [index, setIndex] = useState(0)
  const [paused, setPaused] = useState(false)
  const [holdPaused, setHoldPaused] = useState(false)
  const [done, setDone] = useState(false)
  const [songState, setSongState] = useState<SongPlaybackState>('awaiting-gesture')

  const startedAtRef = useRef<number>(0)
  const elapsedRef = useRef<number>(0)
  const activeBarRef = useRef<HTMLSpanElement | null>(null)
  const songPlayerRef = useRef<BirthdaySongPlayer | null>(null)
  const confettiCanvasRef = useRef<HTMLCanvasElement | null>(null)

  const pointerRef = useRef<{
    active: boolean
    x: number
    y: number
    interactive: boolean
    holdTriggered: boolean
    holdTimer: number | null
  }>({
    active: false,
    x: 0,
    y: 0,
    interactive: false,
    holdTriggered: false,
    holdTimer: null,
  })

  const current = slides[index]
  const isEffectivelyPaused = paused || holdPaused
  const showCelebrationEffects = shouldPlayBirthdayCelebrationEffects(
    occasion,
    recap.isBirthdayToday,
  )

  // Initialize occasion-matched polyphonic Web Audio soundtrack only when celebratory effects apply
  useEffect(() => {
    if (!showCelebrationEffects) {
      songPlayerRef.current = null
      return
    }
    const player = new BirthdaySongPlayer(occasion)
    songPlayerRef.current = player
    const unsubscribe = player.subscribe((next) => setSongState(next))
    void player.start()

    return () => {
      unsubscribe()
      player.destroy()
      songPlayerRef.current = null
    }
  }, [occasion, showCelebrationEffects])

  const unlockSong = useCallback(() => {
    if (!showCelebrationEffects) return
    void songPlayerRef.current?.unlockFromGesture()
  }, [showCelebrationEffects])

  const handleToggleSong = useCallback(() => {
    if (!showCelebrationEffects) return
    void songPlayerRef.current?.toggle()
  }, [showCelebrationEffects])

  const goPrev = useCallback(() => {
    unlockSong()
    setDone(false)
    elapsedRef.current = 0
    if (activeBarRef.current) activeBarRef.current.style.width = '0%'
    if (index === 0) return
    setIndex((prev) => Math.max(0, prev - 1))
  }, [index, unlockSong])

  const goNext = useCallback(() => {
    unlockSong()
    elapsedRef.current = 0
    if (activeBarRef.current) activeBarRef.current.style.width = '0%'
    if (index >= slides.length - 1) {
      setDone(true)
      return
    }
    setIndex((prev) => Math.min(slides.length - 1, prev + 1))
  }, [index, slides.length, unlockSong])

  const goToSlide = useCallback(
    (targetIndex: number) => {
      unlockSong()
      if (targetIndex < 0 || targetIndex >= slides.length) return
      setDone(false)
      elapsedRef.current = 0
      if (activeBarRef.current) activeBarRef.current.style.width = '0%'
      setIndex(targetIndex)
    },
    [slides.length, unlockSong],
  )

  const handleClose = useCallback(() => {
    router.push('/dashboard')
  }, [router])

  const handleReplay = useCallback(() => {
    unlockSong()
    elapsedRef.current = 0
    if (activeBarRef.current) activeBarRef.current.style.width = '0%'
    setIndex(0)
    setPaused(false)
    setDone(false)
  }, [unlockSong])

  const { share, status: shareStatus } = useRecapShare(occasion, recap, theme)
  const handleShare = useCallback(() => {
    unlockSong()
    void share()
  }, [share, unlockSong])

  // Auto-advance timer driven by requestAnimationFrame (DOM-direct bar fill avoids 60fps re-renders)
  useEffect(() => {
    if (done || !current) return
    let raf = 0
    startedAtRef.current = performance.now()

    const tick = (now: number) => {
      if (!isEffectivelyPaused) {
        const delta = now - startedAtRef.current
        startedAtRef.current = now
        elapsedRef.current += delta
        const pct = Math.min(1, elapsedRef.current / current.ms)
        if (activeBarRef.current) {
          activeBarRef.current.style.width = `${pct * 100}%`
        }
        if (pct >= 1) {
          if (index < slides.length - 1) {
            setIndex((prev) => prev + 1)
          } else {
            setDone(true)
          }
          return
        }
      } else {
        startedAtRef.current = now
      }
      raf = requestAnimationFrame(tick)
    }

    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [index, isEffectivelyPaused, done, current, slides.length])

  useEffect(() => {
    elapsedRef.current = 0
    if (activeBarRef.current) {
      activeBarRef.current.style.width = '0%'
    }
  }, [index])

  // Lock body scroll while the full-screen story overlay is mounted
  useEffect(() => {
    const previous = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = previous
    }
  }, [])

  // Keyboard navigation
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'ArrowRight') {
        e.preventDefault()
        goNext()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        goPrev()
      } else if (e.key === ' ' || e.code === 'Space') {
        if ((e.target as HTMLElement | null)?.closest('button, a')) return
        e.preventDefault()
        unlockSong()
        setPaused((p) => !p)
      } else if (e.key === 'Escape') {
        handleClose()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [goNext, goPrev, handleClose, unlockSong])

  // Confetti burst on intro & wish slides — only when celebratory effects apply (not on non-birthday off-days)
  useEffect(() => {
    if (!showCelebrationEffects) return
    if (done || !current) return
    if (current.id !== 'intro' && current.id !== 'wish') return
    let cancelled = false
    const timers: number[] = []
    let resetFn: (() => void) | undefined

    ;(async () => {
      try {
        const mod = await import('canvas-confetti')
        if (cancelled) return
        const canvas = confettiCanvasRef.current
        if (!canvas) return
        // Own canvas behind the card, so confetti never crosses the words.
        const confetti = mod.default.create(canvas, {
          resize: true,
          disableForReducedMotion: true,
        })
        resetFn = () => confetti.reset()
        const colors = [...getCelebrationConfettiColors(occasion)]
        confetti({
          particleCount: 70,
          spread: 68,
          origin: { x: 0.18, y: 0.55 },
          colors,
        })
        timers.push(
          window.setTimeout(() => {
            if (!cancelled) {
              confetti({
                particleCount: 70,
                spread: 68,
                origin: { x: 0.82, y: 0.55 },
                colors,
              })
            }
          }, 220),
        )
        timers.push(
          window.setTimeout(() => {
            if (!cancelled) {
              confetti({
                particleCount: 55,
                angle: 270,
                spread: 110,
                startVelocity: 26,
                gravity: 0.55,
                origin: { x: 0.5, y: 0 },
                colors,
              })
            }
          }, 440),
        )
      } catch {
        /* non-essential */
      }
    })()

    return () => {
      cancelled = true
      timers.forEach((t) => window.clearTimeout(t))
      resetFn?.()
    }
  }, [current, done, occasion, showCelebrationEffects])

  const clearHoldTimer = () => {
    if (pointerRef.current.holdTimer !== null) {
      window.clearTimeout(pointerRef.current.holdTimer)
      pointerRef.current.holdTimer = null
    }
  }

  const onStagePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    unlockSong()
    const target = e.target as HTMLElement | null
    const interactive = Boolean(target?.closest('button, a, [data-interactive="true"]'))
    pointerRef.current.active = true
    pointerRef.current.x = e.clientX
    pointerRef.current.y = e.clientY
    pointerRef.current.interactive = interactive
    pointerRef.current.holdTriggered = false
    clearHoldTimer()

    if (!interactive) {
      pointerRef.current.holdTimer = window.setTimeout(() => {
        pointerRef.current.holdTriggered = true
        setHoldPaused(true)
      }, 180)
    }
  }

  const onStagePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    clearHoldTimer()
    const state = pointerRef.current
    if (!state.active) return
    state.active = false

    if (holdPaused) {
      setHoldPaused(false)
    }

    if (state.interactive || state.holdTriggered) return

    const dx = e.clientX - state.x
    const dy = e.clientY - state.y

    if (dy > 75 && Math.abs(dy) > Math.abs(dx)) {
      handleClose()
      return
    }

    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy)) {
      if (dx < 0) goNext()
      else goPrev()
      return
    }

    const rect = e.currentTarget.getBoundingClientRect()
    const relX = e.clientX - rect.left
    if (relX < rect.width * 0.33) goPrev()
    else goNext()
  }

  const onStagePointerCancel = () => {
    clearHoldTimer()
    pointerRef.current.active = false
    if (holdPaused) setHoldPaused(false)
  }

  if (done) {
    return (
      <MotionConfig reducedMotion="user">
        <div
          data-replay-block=""
          className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden px-4 pb-6 pt-14 font-sans sm:pb-24 [@media(min-height:740px)]:pb-[136px]"
          style={{ backgroundColor: BRAND, color: '#FFFFFF' }}
        >
          <RecapBackdrop occasion={occasion} quiet />

          <div className="absolute right-4 top-4 z-20 flex items-center gap-2">
            {showCelebrationEffects && (
              <SongToggleButton
                state={songState}
                label={theme.songButtonTitle}
                onToggle={handleToggleSong}
              />
            )}
            <button
              type="button"
              onClick={handleClose}
              aria-label={theme.closeAriaLabel}
              className="grid h-8 w-8 place-items-center rounded-full border border-white/25 bg-[#5A1D6A] text-white transition-colors hover:bg-white hover:text-[#7B2D8E]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="relative z-10 flex h-full w-full items-center justify-center">
            <FinishedCard
              recap={recap}
              photos={photos}
              slides={slides}
              theme={theme}
              shareStatus={shareStatus}
              onReplay={handleReplay}
              onClose={handleClose}
              onShare={handleShare}
              onBook={() => router.push('/booking')}
              onSecondary={(href) => router.push(href)}
            />
          </div>
        </div>
      </MotionConfig>
    )
  }

  const firstName = recap.user.firstName?.trim() || 'Friend'

  const neighbours = [slides[index - 1], slides[index + 1]]

  return (
    <MotionConfig reducedMotion="user">
    <div
      data-replay-block=""
      className="fixed inset-0 z-[100] flex flex-col overflow-hidden font-sans select-none"
      style={{ backgroundColor: BRAND, color: '#FFFFFF' }}
    >
      <RecapBackdrop occasion={occasion} quiet={current?.id === 'share'} />
      <canvas
        ref={confettiCanvasRef}
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Top progress bars & controls */}
      <header className="relative z-30 mx-auto w-full max-w-lg px-4 pt-3 sm:px-5 sm:pt-4">
        <div
          className="flex items-center gap-1.5"
          role="tablist"
          aria-label={theme.ariaStoryLabel}
        >
          {slides.map((s, i) => (
            <button
              key={s.id}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Slide ${i + 1} of ${slides.length}: ${s.label}`}
              onClick={() => goToSlide(i)}
              className="group relative flex-1 py-1 focus:outline-none"
            >
              <span className="block h-[2.5px] w-full overflow-hidden rounded-full bg-white/25 transition-colors group-hover:bg-white/40">
                <span
                  ref={i === index ? activeBarRef : undefined}
                  className="block h-full rounded-full bg-white"
                  style={{
                    width: i < index ? '100%' : '0%',
                  }}
                />
              </span>
            </button>
          ))}
        </div>

        <div className="mt-2 flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2 whitespace-nowrap">
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-white/25 bg-[#5A1D6A]">
              <DermaspaceEmblem className="h-4 w-4 text-white" />
            </span>
            <div className="min-w-0 leading-none">
              <p className="truncate text-[10.5px] font-semibold uppercase tracking-[0.18em] text-white">
                Dermaspace
              </p>
              <p className="mt-0.5 text-[10px] font-medium tracking-[0.12em] text-white/75">
                {theme.headerTag} · {index + 1}/{slides.length}
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {showCelebrationEffects && (
              <SongToggleButton
                state={songState}
                label={theme.songButtonTitle}
                onToggle={handleToggleSong}
              />
            )}
            <button
              type="button"
              onClick={() => {
                unlockSong()
                setPaused((p) => !p)
              }}
              aria-label={paused ? 'Resume story' : 'Pause story'}
              className="grid h-8 w-8 place-items-center rounded-full border border-white/25 bg-[#5A1D6A] text-white transition-colors hover:bg-white hover:text-[#7B2D8E] active:scale-95"
            >
              {paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={handleClose}
              aria-label={theme.closeAriaLabel}
              className="grid h-8 w-8 place-items-center rounded-full border border-white/25 bg-[#5A1D6A] text-white transition-colors hover:bg-white hover:text-[#7B2D8E] active:scale-95"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </header>

      {/* Main interactive stage */}
      <main
        className="relative z-10 flex min-h-0 flex-1 items-center justify-center px-4 py-3 sm:px-14 sm:py-4"
        onPointerDown={onStagePointerDown}
        onPointerUp={onStagePointerUp}
        onPointerCancel={onStagePointerCancel}
      >
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous slide"
          className="hidden sm:grid absolute left-4 lg:left-10 top-1/2 -translate-y-1/2 z-20 h-10 w-10 place-items-center rounded-full border border-white/25 bg-[#5A1D6A] text-white transition-colors hover:bg-white hover:text-[#7B2D8E] active:scale-95"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <button
          type="button"
          onClick={goNext}
          aria-label={index >= slides.length - 1 ? 'Finish story' : 'Next slide'}
          className="hidden sm:grid absolute right-4 lg:right-10 top-1/2 -translate-y-1/2 z-20 h-10 w-10 place-items-center rounded-full border border-white/25 bg-[#5A1D6A] text-white transition-colors hover:bg-white hover:text-[#7B2D8E] active:scale-95"
        >
          <ChevronRight className="h-4 w-4" />
        </button>

        {/* The cards on either side, on wide screens */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden items-center justify-center lg:flex"
        >
          {neighbours.map((slide, side) =>
            slide ? (
              <div
                key={side}
                className={`absolute h-[min(58%,350px)] aspect-[5/8] ${
                  side === 0 ? '-translate-x-[310px] -rotate-6' : 'translate-x-[310px] rotate-6'
                }`}
              >
                <MiniCard id={slide.id} recap={recap} photos={photos} theme={theme} />
              </div>
            ) : null,
          )}
        </div>

        <div className="relative h-full max-h-[620px] w-full max-w-[358px] sm:max-w-[400px] [@media(max-height:500px)]:max-w-[620px]">
          <AnimatePresence mode="popLayout" initial={false}>
            {current && (
              <motion.div
                key={current.id}
                variants={slideVariants}
                initial="initial"
                animate="animate"
                exit="exit"
                className="relative h-full w-full"
              >
                {current.id === 'intro' && (
                  <SlideIntro
                    firstName={firstName}
                    theme={theme}
                  />
                )}
                {current.id === 'joined' && (
                  <SlideJoined
                    daysWithUs={recap.daysWithUs}
                    joinedOn={recap.joinedOn}
                    theme={theme}
                  />
                )}
                {current.id === 'stats' && (
                  <SlideStats
                    recap={recap}
                    firstName={firstName}
                    theme={theme}
                  />
                )}
                {current.id === 'treatment' && (
                  <SlideTreatment
                    name={recap.stats.topTreatment!}
                    count={recap.stats.topTreatmentCount}
                    photo={photos.treatment}
                    theme={theme}
                  />
                )}
                {current.id === 'location' && (
                  <SlideLocation
                    name={recap.stats.topLocation!}
                    count={recap.stats.topLocationCount}
                    photo={photos.location}
                    theme={theme}
                  />
                )}
                {current.id === 'share' && (
                  <SlideShare
                    recap={recap}
                    theme={theme}
                    shareStatus={shareStatus}
                    onShare={handleShare}
                  />
                )}
                {current.id === 'wish' && (
                  <SlideWish
                    firstName={firstName}
                    theme={theme}
                    isBirthdayToday={recap.isBirthdayToday}
                    onBook={() => router.push('/booking')}
                    onSecondary={(href) => router.push(href)}
                  />
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </main>

      {/* Subtle footer navigation hint */}
      <footer className="relative z-20 pb-3 text-center text-[11px] font-medium tracking-wide text-white/85">
        {isEffectivelyPaused
          ? 'Paused'
          : showCelebrationEffects && songState === 'awaiting-gesture'
            ? `Tap anywhere to play ${theme.songHintLabel} · Hold to pause`
            : 'Tap to continue · Hold to pause'}
      </footer>
    </div>
    </MotionConfig>
  )
}

function SongToggleButton({
  state,
  label,
  onToggle,
}: {
  state: SongPlaybackState
  label: string
  onToggle: () => void
}) {
  const isPlaying = state === 'playing'
  const isMuted = state === 'muted'
  const ariaLabel = isPlaying ? `Mute ${label}` : `Play ${label}`

  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={ariaLabel}
      aria-pressed={isPlaying}
      className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 text-[11px] font-semibold tracking-wide transition-colors active:scale-95 ${
        isPlaying
          ? 'border-white bg-white text-[#7B2D8E] hover:bg-[#F5ECFA]'
          : 'border-white/25 bg-[#5A1D6A] text-white hover:bg-white hover:text-[#7B2D8E]'
      }`}
    >
      {isPlaying ? (
        <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
          <span
            className="w-[2px] rounded-full bg-current"
            style={{
              height: '7px',
              animation: 'soundwave 0.55s ease-in-out infinite',
            }}
          />
          <span
            className="w-[2px] rounded-full bg-current"
            style={{
              height: '12px',
              animation: 'soundwave 0.55s ease-in-out 0.14s infinite',
            }}
          />
          <span
            className="w-[2px] rounded-full bg-current"
            style={{
              height: '8px',
              animation: 'soundwave 0.55s ease-in-out 0.28s infinite',
            }}
          />
        </span>
      ) : isMuted ? (
        <VolumeX className="h-3.5 w-3.5" aria-hidden />
      ) : (
        <Music2 className="h-3.5 w-3.5" aria-hidden />
      )}
      <span>{isPlaying ? 'Song' : isMuted ? 'Muted' : 'Play'}</span>
    </button>
  )
}

const slideVariants = {
  initial: { opacity: 0, x: 48, rotate: 3, scale: 0.97 },
  animate: {
    opacity: 1,
    x: 0,
    rotate: 0,
    scale: 1,
    transition: { duration: 0.38, ease: [0.22, 1, 0.36, 1] as const },
  },
  exit: {
    opacity: 0,
    x: -48,
    rotate: -3,
    scale: 0.97,
    transition: { duration: 0.18, ease: [0.22, 0.61, 0.36, 1] as const },
  },
}
