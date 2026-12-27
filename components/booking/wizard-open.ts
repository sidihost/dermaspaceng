'use client'

import { useSyncExternalStore } from 'react'

// True while the booking wizard is on screen. The site-wide Derma AI and
// music buttons float over the page, so they step aside there and never
// cover a field or Pay on a phone.
let wizard: HTMLElement | null = null
const listeners = new Set<() => void>()

export function bookingWizardRef(node: HTMLElement | null) {
  wizard = node
  listeners.forEach((notify) => notify())
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}

export function useBookingWizardOpen() {
  return useSyncExternalStore(subscribe, () => wizard !== null, () => false)
}
