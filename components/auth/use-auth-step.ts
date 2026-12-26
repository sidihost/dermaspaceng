import { useEffect, useRef } from 'react'

/**
 * Makes the steps of an account page work with the phone's Back button, and
 * moves focus to the new step. Push `{ dsStep: n }` to history to go forward;
 * `onPop` is told which step the person went back (or forward) to.
 */
export function useAuthStep(step: number, onPop: (to: number) => void) {
  const latest = useRef(onPop)
  useEffect(() => {
    latest.current = onPop
  })

  useEffect(() => {
    window.history.replaceState({ ...window.history.state, dsStep: 0 }, '')
    const listen = (e: PopStateEvent) => {
      if (typeof e.state?.dsStep === 'number') latest.current(e.state.dsStep)
    }
    window.addEventListener('popstate', listen)
    return () => window.removeEventListener('popstate', listen)
  }, [])

  // Put the cursor in the first empty field on a computer. On a touch screen only
  // the heading takes focus, so the keyboard does not jump up over the new step.
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    const shown = (e: HTMLElement) => e.getClientRects().length > 0
    const empty = window.matchMedia('(hover: hover)').matches
      ? Array.from(document.querySelectorAll<HTMLInputElement>('main form input:not([tabindex="-1"])')).find(
          (i) => !i.value && shown(i),
        )
      : undefined
    const heading = Array.from(document.querySelectorAll<HTMLElement>('[data-auth-heading]')).find(shown)
    ;(empty ?? heading)?.focus({ preventScroll: true })
    window.scrollTo({ top: 0, behavior: 'instant' })
  }, [step])
}
