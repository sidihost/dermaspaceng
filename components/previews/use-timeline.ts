'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'

/**
 * Plays a list of steps one after another while the preview is on screen.
 * People who prefer reduced motion get the finished state and nothing moves
 * by itself.
 */
export function useTimeline(
  ref: RefObject<HTMLElement | null>,
  durations: number[],
  onEnd: () => void,
) {
  const [step, setStep] = useState(0)
  const [inView, setInView] = useState(false)
  const [reduced, setReduced] = useState(false)
  const [paused, setPaused] = useState(false)
  const end = useRef(onEnd)
  useEffect(() => {
    end.current = onEnd
  })

  useEffect(() => {
    const query = window.matchMedia('(prefers-reduced-motion: reduce)')
    const read = () => setReduced(query.matches)
    read()
    query.addEventListener('change', read)
    return () => query.removeEventListener('change', read)
  }, [])

  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') {
      setInView(true)
      return
    }
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold: 0.3,
    })
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref])

  const last = durations.length - 1
  const running = inView && !paused && !reduced
  const duration = durations[Math.min(step, last)]

  useEffect(() => {
    if (!running) return
    const timer = window.setTimeout(() => {
      if (step < last) setStep(step + 1)
      else end.current()
    }, duration)
    return () => window.clearTimeout(timer)
  }, [running, step, last, duration])

  const jump = useCallback((to: number) => setStep(to), [])
  const togglePaused = useCallback(() => setPaused((p) => !p), [])

  return { step, running, reduced, paused, jump, togglePaused }
}
