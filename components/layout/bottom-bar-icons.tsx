/**
 * Icons for the phone bottom bar, drawn as one set.
 *
 * The four tabs are built from the wings in the Dermaspace logo: a bright wing
 * in front, softer ones behind, and a thin gap where they overlap. Not
 * selected, the layers sit at three strengths of the bar's own text colour.
 * Selected, every layer is solid. The gaps are part of the shapes, so the bar
 * shows through whatever colour sits behind them.
 */
interface BarIconProps {
  active?: boolean
}

const base = {
  'aria-hidden': true,
  focusable: false,
} as const

/** 28px drawing in the 24px icon row, like the signed-in photo. */
const tab = {
  ...base,
  viewBox: '0 0 28 28',
  width: 28,
  height: 28,
  className: '-my-0.5',
  fill: 'currentColor',
  fillRule: 'evenodd',
} as const

/** Strength of the layers behind the bright one, until the tab is selected. */
const NEAR = 0.7
const FAR = 0.45

const HOUSE = {
  roof: 'M14 2.5C18.4 4.2 23.3 8.2 26 12.2C26.7 13.3 26 14.5 24.7 14.2C20.7 13.2 16.9 11.3 14 8.7C11.1 11.3 7.3 13.2 3.3 14.2C2 14.5 1.3 13.3 2 12.2C4.7 8.2 9.6 4.2 14 2.5Z',
  walls: 'M4.2 15.1Q9.87 13.56 14 10.15Q18.12 13.55 23.8 15.1L23.8 21.4C23.8 23.5 22.1 25.2 20 25.2L8 25.2C5.9 25.2 4.2 23.5 4.2 21.4L4.2 15.1Z',
  door: 'M14 14.8C16.4 16.8 17.5 19 17.5 21.3C17.5 22.7 17.2 24 16.6 25.2H11.4C10.8 24 10.5 22.7 10.5 21.3C10.5 19 11.6 16.8 14 14.8Z',
}

const LOTUS = {
  centre: 'M14 2.7C17.6 6.1 19.3 9.9 19.3 13.8C19.3 18 17.5 21.8 14 25.2C10.5 21.8 8.7 18 8.7 13.8C8.7 9.9 10.4 6.1 14 2.7Z',
  inner: 'M4.7 6.2C3.03 13.75 5.3 20.22 11.29 23.86Q7.6 19.24 7.6 13.8Q7.6 10.19 9.3 6.96C7.83 6.52 6.26 6.25 4.7 6.2ZM23.3 6.2C24.97 13.75 22.7 20.22 16.71 23.86Q20.4 19.24 20.4 13.8Q20.4 10.19 18.7 6.96C20.17 6.52 21.74 6.25 23.3 6.2Z',
  outer: 'M0.7 13C0.26 19.47 4.45 24.37 11.27 25.12Q6.75 22.62 4.64 18.2Q3.45 15.7 3.15 12.85C2.32 12.86 1.5 12.91 0.7 13ZM27.3 13C27.74 19.47 23.55 24.37 16.73 25.12Q21.25 22.62 23.36 18.2Q24.55 15.7 24.85 12.85C25.68 12.86 26.5 12.91 27.3 13Z',
}

const CALENDAR = {
  top: 'M3.2 11L3.2 9.2C3.2 6.95 4.97 5.11 7.2 5L7.2 6.75Q7.2 9 9.45 9Q11.7 9 11.7 6.75L11.7 5L16.3 5L16.3 6.75Q16.3 9 18.55 9Q20.8 9 20.8 6.75L20.8 5C23.03 5.11 24.8 6.95 24.8 9.2L24.8 11ZM9.45 2.4C10.14 2.4 10.7 2.96 10.7 3.65L10.7 6.75C10.7 7.44 10.14 8 9.45 8C8.76 8 8.2 7.44 8.2 6.75L8.2 3.65C8.2 2.96 8.76 2.4 9.45 2.4ZM18.55 2.4C19.24 2.4 19.8 2.96 19.8 3.65L19.8 6.75C19.8 7.44 19.24 8 18.55 8C17.86 8 17.3 7.44 17.3 6.75L17.3 3.65C17.3 2.96 17.86 2.4 18.55 2.4Z',
  page: 'M3.2 12.9L24.8 12.9L24.8 21C24.8 23.32 22.92 25.2 20.6 25.2L7.4 25.2C5.08 25.2 3.2 23.32 3.2 21L3.2 12.9Z',
  tick: 'M12.3 23.7C12 19.6 15.6 15.4 21.2 14.3C20.7 19.3 17.3 23 12.3 23.7ZM11.5 23.5C8.8 22.9 7.2 21 7.3 18.2C9.9 18.8 11.5 20.7 11.5 23.5Z',
}

const PERSON = {
  front: 'M8.7 15.2C5 16.7 2.7 19.8 2.7 23.2C2.7 24.4 3.5 25.2 4.7 25.2H18.6C17.3 21 13.9 17.4 8.7 15.2Z',
  back: 'M19.3 15.2C23 16.7 25.3 19.8 25.3 23.2C25.3 24.4 24.5 25.2 23.3 25.2L19.7 25.2Q19.7 25.03 19.65 24.87Q18.34 20.64 14.91 17.68C16.19 16.73 17.65 15.9 19.3 15.2Z',
  neck: 'M10.3 14.6C12.5 14 15.5 14 17.7 14.6L17.64 14.74Q15.62 15.72 14 16.95Q12.38 15.72 10.36 14.74Z',
}

/** A house under two spread wings, with a petal door. */
export function HomeBarIcon({ active }: BarIconProps) {
  return (
    <svg {...tab}>
      <path d={HOUSE.roof} />
      {active ? (
        <path d={HOUSE.walls + HOUSE.door} />
      ) : (
        <>
          <path d={HOUSE.walls} opacity={FAR} />
          <path d={HOUSE.door} />
        </>
      )}
    </svg>
  )
}

/** An open lotus, for the spa's treatments. */
export function ServicesBarIcon({ active }: BarIconProps) {
  return (
    <svg {...tab}>
      <path d={LOTUS.centre} />
      <path d={LOTUS.inner} opacity={active ? undefined : NEAR} />
      <path d={LOTUS.outer} opacity={active ? undefined : FAR} />
    </svg>
  )
}

/** Sits in the raised white circle, so it is always at full strength. */
export function SearchBarIcon() {
  return (
    <svg
      {...base}
      viewBox="0 0 24 24"
      width={24}
      height={24}
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <circle cx="10.75" cy="10.75" r="6.5" />
      <path d="m15.6 15.6 4.65 4.65" />
    </svg>
  )
}

/** A calendar whose tick is the logo's two wings. */
export function BookBarIcon({ active }: BarIconProps) {
  return (
    <svg {...tab}>
      <path d={CALENDAR.top} />
      {active ? (
        <path d={CALENDAR.page + CALENDAR.tick} />
      ) : (
        <>
          <path d={CALENDAR.page} opacity={FAR} />
          <path d={CALENDAR.tick} />
        </>
      )}
    </svg>
  )
}

/** A person in a spa robe, one wing wrapped over the other. */
export function AccountBarIcon({ active }: BarIconProps) {
  return (
    <svg {...tab}>
      <circle cx="14" cy="7.3" r="4.9" />
      <path d={PERSON.front} />
      <path d={PERSON.back} opacity={active ? undefined : NEAR} />
      <path d={PERSON.neck} opacity={active ? undefined : FAR} />
    </svg>
  )
}
