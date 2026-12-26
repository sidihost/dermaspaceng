'use client'

import { useSyncExternalStore } from 'react'

// The wizard supplies a home for the two floating buttons so neither
// covers a field or Pay on a phone. Keep the global players/chat mounted:
// navigating to booking should not stop music or interrupt a live chat.
let host: HTMLDivElement | null = null
const listeners = new Set<() => void>()

export function bookingToolsRef(node: HTMLDivElement | null) {
  host = node
  listeners.forEach((notify) => notify())
}

function subscribe(notify: () => void) {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}

export function useBookingTools() {
  return useSyncExternalStore(subscribe, () => host, () => null)
}
