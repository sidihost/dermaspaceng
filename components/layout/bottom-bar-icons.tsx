/**
 * Icons for the phone bottom bar, drawn as one set on a 24 x 24 grid.
 *
 * Every tab has two drawings: a 1.75 outline when it is not selected and a
 * solid shape when it is. Details in the solid shapes (door, tick, petal and
 * wing gaps) are real holes, so the bar shows through whatever colour sits
 * behind them.
 */
interface BarIconProps {
  active?: boolean
}

const base = {
  viewBox: '0 0 24 24',
  width: 24,
  height: 24,
  'aria-hidden': true,
  focusable: false,
} as const

const outline = {
  ...base,
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.75,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

const solid = { ...base, fill: 'currentColor', fillRule: 'evenodd' } as const

export function HomeBarIcon({ active }: BarIconProps) {
  return active ? (
    <svg {...solid}>
      <path d="M10.6 3.1a2.2 2.2 0 0 1 2.8 0l6.7 5.5c.6.5 1 1.3 1 2.1v7.8a2.6 2.6 0 0 1-2.6 2.6h-13a2.6 2.6 0 0 1-2.6-2.6v-7.8c0-.8.4-1.6 1-2.1ZM9.4 21.1h5.2v-4.6a2.6 2.6 0 0 0-5.2 0Z" />
    </svg>
  ) : (
    <svg {...outline}>
      <path d="M11.1 3.8a1.4 1.4 0 0 1 1.8 0l6.7 5.5c.4.3.6.8.6 1.3v7.9a1.75 1.75 0 0 1-1.7 1.7h-13a1.75 1.75 0 0 1-1.7-1.7v-7.9c0-.5.2-1 .6-1.3Z" />
      <path d="M9.4 20.2v-3.7a2.6 2.6 0 0 1 5.2 0v3.7" />
    </svg>
  )
}

/** An open lotus, for the spa's treatments. */
export function ServicesBarIcon({ active }: BarIconProps) {
  return active ? (
    <svg {...solid}>
      <path d="M12 3.2c3 2.5 4.5 5.4 4.5 8.5 0 3.3-1.6 6.2-4.5 8.4-2.9-2.2-4.5-5.1-4.5-8.4 0-3.1 1.5-6 4.5-8.5Z" />
      <path d="M5.9 9.6c-1.5-.6-3.1-.8-4.7-.5-.2 6.4 3.6 11 9.2 11.6-2.9-2.5-4.5-5.5-4.5-9 0-.7 0-1.4 0-2.1Z" />
      <path d="M18.1 9.6c1.5-.6 3.1-.8 4.7-.5.2 6.4-3.6 11-9.2 11.6 2.9-2.5 4.5-5.5 4.5-9 0-.7 0-1.4 0-2.1Z" />
    </svg>
  ) : (
    <svg {...outline}>
      <path d="M12 4.2c2.7 2.3 4 4.9 4 7.6 0 3-1.4 5.7-4 7.9-2.6-2.2-4-4.9-4-7.9 0-2.7 1.3-5.3 4-7.6Z" />
      <path d="M8.2 10.3c-1.9-1-4-1.3-6.1-.9 0 6 4 10.3 9.9 10.3" />
      <path d="M15.8 10.3c1.9-1 4-1.3 6.1-.9 0 6-4 10.3-9.9 10.3" />
    </svg>
  )
}

/** Sits in the raised white circle, so it is always at full strength. */
export function SearchBarIcon() {
  return (
    <svg {...outline} strokeWidth={2.25}>
      <circle cx="10.75" cy="10.75" r="6.5" />
      <path d="m15.6 15.6 4.65 4.65" />
    </svg>
  )
}

export function BookBarIcon({ active }: BarIconProps) {
  return active ? (
    <svg {...solid}>
      <path d="M8 2.1c.5 0 .9.4.9.9v1.1h6.2V3a.9.9 0 0 1 1.8 0v1.1h.9a3.3 3.3 0 0 1 3.3 3.3v1.3H2.9V7.4a3.3 3.3 0 0 1 3.3-3.3h.9V3c0-.5.4-.9.9-.9Z" />
      <path d="M2.9 10.3h18.2v7.5a3.3 3.3 0 0 1-3.3 3.3H6.2a3.3 3.3 0 0 1-3.3-3.3ZM9.4 14l-1.2 1.2 2.8 2.8 4.8-4.8-1.2-1.2-3.6 3.6Z" />
    </svg>
  ) : (
    <svg {...outline}>
      <rect x="3.75" y="5" width="16.5" height="15.25" rx="2.5" />
      <path d="M8 3v3.5M16 3v3.5M3.75 9.75h16.5" />
      <path d="m9 14.75 2.1 2.1 3.9-3.9" />
    </svg>
  )
}

/** The Dermaspace butterfly with its wings open, for signing in. */
export function AccountBarIcon({ active }: BarIconProps) {
  return active ? (
    <svg {...solid}>
      <path d="M11.3 12.7C11.2 8.2 7.9 4 3.5 3.6 1.9 3.5.9 4.7 1 6.3c.4 4.6 3.6 7.8 7.7 7.7 1.2 0 2.1-.5 2.6-1.3Z" />
      <path d="M12.7 12.7C12.8 8.2 16.1 4 20.5 3.6 22.1 3.5 23.1 4.7 23 6.3c-.4 4.6-3.6 7.8-7.7 7.7-1.2 0-2.1-.5-2.6-1.3Z" />
      <path d="M11.3 14.3c-.7.6-1.5.9-2.5 1-2.9.2-4.6 1.7-4.4 3.7.3 2.4 3 3.3 4.9 1.8 1.5-1.2 2.1-3.5 2-6.5Z" />
      <path d="M12.7 14.3c.7.6 1.5.9 2.5 1 2.9.2 4.6 1.7 4.4 3.7-.3 2.4-3 3.3-4.9 1.8-1.5-1.2-2.1-3.5-2-6.5Z" />
    </svg>
  ) : (
    <svg {...outline}>
      <path d="M12 12.2C11.5 8.2 8.3 5 4.2 4.6 2.8 4.5 1.9 5.4 2 6.8c.3 4 3 6.7 6.9 6.7" />
      <path d="M12 12.2C12.5 8.2 15.7 5 19.8 4.6 21.2 4.5 22.1 5.4 22 6.8c-.3 4-3 6.7-6.9 6.7" />
      <path d="M8.9 13.5c-2.5.1-4.1 1.6-3.9 3.7.3 2.4 2.8 3.5 4.7 2.1C11.3 18.1 12 15.6 12 12.2" />
      <path d="M15.1 13.5c2.5.1 4.1 1.6 3.9 3.7-.3 2.4-2.8 3.5-4.7 2.1C12.7 18.1 12 15.6 12 12.2" />
    </svg>
  )
}
