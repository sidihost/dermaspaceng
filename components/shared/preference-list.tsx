'use client'

import { useId, useRef, useState, type ReactNode } from 'react'

export type SaveState = 'saving' | 'saved' | 'failed'

/**
 * Saves a switch the moment it changes: shows the new value at once, and puts
 * the old one back if the server says no. `save` must throw on failure.
 */
export function useAutoSave<T extends Record<string, boolean>>(
  setValues: (update: (current: T) => T) => void,
  save: (key: keyof T, next: boolean) => Promise<void>,
) {
  const [states, setStates] = useState<Partial<Record<keyof T, SaveState>>>({})
  const inFlight = useRef(new Set<keyof T>())

  async function change(key: keyof T, next: boolean) {
    if (inFlight.current.has(key)) return
    inFlight.current.add(key)
    setStates((s) => ({ ...s, [key]: 'saving' }))
    setValues((v) => ({ ...v, [key]: next }))
    try {
      await save(key, next)
      setStates((s) => ({ ...s, [key]: 'saved' }))
    } catch {
      setValues((v) => ({ ...v, [key]: !next }))
      setStates((s) => ({ ...s, [key]: 'failed' }))
    } finally {
      inFlight.current.delete(key)
    }
  }

  return { states, change }
}

export function PreferenceGroup({
  title,
  description,
  children,
}: {
  title: string
  description?: string
  children: ReactNode
}) {
  const id = useId()
  return (
    <section aria-labelledby={id}>
      <h3 id={id} className="text-[15px] font-semibold leading-tight text-gray-900">{title}</h3>
      {description && <p className="mt-1 text-[13px] leading-snug text-gray-600">{description}</p>}
      <div className="mt-3 divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 bg-white">
        {children}
      </div>
    </section>
  )
}

export function PreferenceRow({
  title,
  description,
  checked,
  onChange,
  state,
  disabled = false,
  nested = false,
}: {
  title: string
  description: string
  checked: boolean
  onChange: (next: boolean) => void
  state?: SaveState
  disabled?: boolean
  /** Belongs to the switch above it. */
  nested?: boolean
}) {
  const id = useId()
  return (
    <label
      htmlFor={`${id}-switch`}
      className={`flex min-h-16 items-center gap-4 py-3.5 pr-4 transition-colors ${
        nested ? 'bg-[#FAF6FB] pl-8' : 'pl-4'
      } ${disabled ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-[#FAF6FB]'}`}
    >
      <span className="min-w-0 flex-1">
        <span id={`${id}-title`} className={`block text-sm font-medium leading-tight ${disabled ? 'text-gray-500' : 'text-gray-900'}`}>
          {title}
        </span>
        <span id={`${id}-description`} className={`mt-1 block text-[13px] leading-snug ${disabled ? 'text-gray-500' : 'text-gray-600'}`}>
          {description}
        </span>
        <span role="status" className={state === 'failed' ? 'mt-1 block text-[13px] font-semibold text-[#5A1D6A]' : 'sr-only'}>
          {state === 'failed' ? 'Not saved. Check your connection and try again.' : state === 'saved' ? `${title} saved` : ''}
        </span>
      </span>
      {(state === 'saving' || state === 'saved') && (
        <span aria-hidden="true" className="shrink-0 text-xs text-gray-500">{state === 'saving' ? 'Saving…' : 'Saved'}</span>
      )}
      <button
        id={`${id}-switch`}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-description`}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={`relative h-7 w-12 shrink-0 rounded-full outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 ${
          checked ? 'bg-[#7B2D8E]' : 'bg-gray-400'
        }`}
      >
        <span
          className={`absolute left-1 top-1 size-5 rounded-full bg-white transition-transform motion-reduce:transition-none ${
            checked ? 'translate-x-5' : 'translate-x-0'
          }`}
        />
      </button>
    </label>
  )
}

/** Shown instead of switches we could not read, so a guess is never saved. */
export function PreferenceLoadState({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  if (!failed) {
    return (
      <div role="status" aria-label="Loading your notification settings" className="space-y-px overflow-hidden rounded-xl border border-gray-200">
        {[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse bg-gray-100 motion-reduce:animate-none" />)}
      </div>
    )
  }
  return (
    <div role="alert" className="rounded-xl border border-gray-200 p-4">
      <p className="text-sm font-medium text-gray-900">We could not load your saved choices</p>
      <button type="button" onClick={onRetry} className="mt-3 min-h-11 rounded-full border border-[#7B2D8E] px-5 text-[13px] font-semibold text-[#7B2D8E] hover:bg-[#FAF6FB]">
        Try again
      </button>
    </div>
  )
}
