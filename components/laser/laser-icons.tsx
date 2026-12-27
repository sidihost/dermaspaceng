import type { ComponentType, ReactNode, SVGProps } from 'react'

/* Body-area and treatment icons the icon library doesn't have, drawn on its
 * grid (24px, 2px round strokes) so they sit beside its own icons. */

export type LaserIcon = ComponentType<SVGProps<SVGSVGElement>>

function draw(children: ReactNode): LaserIcon {
  return function Icon(props) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
        {...props}
      >
        {children}
      </svg>
    )
  }
}

/** A laser handpiece over skin. */
export const HandpieceIcon = draw(
  <>
    <path d="M9 2.5h6a2 2 0 0 1 2 2V9a4 4 0 0 1-2 3.5V14H9v-1.500A4 4 0 0 1 7 9V4.500a2 2 0 0 1 2-2Z" />
    <path d="M10 6.500h4" />
    <path d="M12 16.500v1.500M8.5 16.500l-.7 1.200M15.5 16.500l.7 1.2" />
    <path d="M3 21.500c3-1.2 6-1.2 9-.6s6 .6 9-.4" />
  </>,
)

/** Several areas in one: a gift tied with a butterfly. */
export const PackageIcon = draw(
  <>
    <path d="M4.5 13v6.500a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V13" />
    <path d="M4 9.500h16a1 1 0 0 1 1 1V12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-1.500a1 1 0 0 1 1-1Z" />
    <path d="M12 9.500v12" />
    <path d="M12 9.500C11 5.500 8.500 2.300 6 2.500c-2.200.2-2.300 3.300-.8 4.800 1.500 1.500 4.300 2.200 6.800 2.200Z" />
    <path d="M12 9.500c1-4 3.500-7.200 6-7 2.200.2 2.300 3.300.8 4.800-1.500 1.500-4.300 2.200-6.800 2.200Z" />
  </>,
)

/** A face with a treatment mask. */
export const FaceMaskIcon = draw(
  <>
    <path d="M12 2.500c4.7 0 7.5 3.2 7.5 8 0 6-3.7 11-7.5 11s-7.5-5-7.5-11c0-4.8 2.8-8 7.5-8Z" />
    <path d="M7.8 10.300c1-.9 2.2-.9 3 0M13.2 10.300c.8-.9 2-.9 3 0" />
    <path d="M12 12v2.2" />
    <path d="M9.8 17.200c1.4-.8 3-.8 4.4 0-1.4 1-3 1-4.4 0Z" />
  </>,
)

export const FaceIcon = draw(
  <>
    <path d="M12 2.500c4.5 0 7 3.1 7 7.5 0 5.8-3.5 11.5-7 11.500S5 15.8 5 10c0-4.4 2.5-7.5 7-7.500Z" />
    <path d="M8.5 10h1.200M14.3 10h1.2" />
    <path d="M9.5 16c1.6 1.2 3.4 1.2 5 0" />
  </>,
)

export const HalfFaceIcon = draw(
  <>
    <path d="M12 2.500c4.5 0 7 3.1 7 7.5 0 5.8-3.5 11.5-7 11.500S5 15.8 5 10c0-4.4 2.5-7.5 7-7.500Z" />
    <path d="M12 2.500v19" />
    <path d="M12 6.500h5.800M12 10.500h6.800M12 14.500h5.8" />
  </>,
)

export const NeckIcon = draw(
  <>
    <path d="M7 2.500c.2 2.8 2 5 5 5s4.8-2.2 5-5" />
    <path d="M8.5 6.500V12c0 2.6-2.5 3.7-6 4.500v5M15.5 6.500V12c0 2.6 2.5 3.7 6 4.500v5" />
    <path d="M8 18.500c1.6.2 2.8.8 4 2 1.2-1.2 2.4-1.8 4-2" />
  </>,
)

/** A raised arm, marked at the pit. */
export const UnderarmIcon = draw(
  <>
    <path d="M3 2.5 5.5 11c.6 2 1 3.5 1 5.500v5" />
    <path d="M8.5 2.5 10.5 8c.7 1.8 1.8 2.5 3.5 2.500h2c3 0 5 1.8 5 5v6" />
    <path d="M9.5 14h.01M9.5 17h.01M12 15.500h.01" strokeWidth={2.25} />
  </>,
)

export const BackIcon = draw(
  <>
    <path d="M9 2.5V5c0 1.5-1 2.2-3 2.7C3.8 8.2 3 9.5 3 12v3M15 2.5V5c0 1.5 1 2.2 3 2.7 2.2.5 3 1.8 3 4.3v3" />
    <path d="M6.5 12c.2 3.5 1 6 .5 9.5M17.5 12c-.2 3.5-1 6-.5 9.5" />
    <path d="M12 9.5v9" />
  </>,
)

/** One side shaded, like the half face. */
export const HalfBackIcon = draw(
  <>
    <path d="M9 2.5V5c0 1.5-1 2.2-3 2.7C3.8 8.2 3 9.5 3 12v3M15 2.5V5c0 1.5 1 2.2 3 2.7 2.2.5 3 1.8 3 4.3v3" />
    <path d="M6.5 12c.2 3.5 1 6 .5 9.5M17.5 12c-.2 3.5-1 6-.5 9.5" />
    <path d="M12 7.5v14M12 11h5.3M12 14.5h5.1M12 18h5" />
  </>,
)

export const HalfNeckIcon = draw(
  <>
    <path d="M7 2.5c.2 2.8 2 5 5 5s4.8-2.2 5-5" />
    <path d="M8.5 6.5V12c0 2.6-2.5 3.7-6 4.5v5M15.5 6.5V12c0 2.6 2.5 3.7 6 4.5v5" />
    <path d="M12 7.5v14M12 11h3.5M12 14.5h4.3M12 18h9" />
  </>,
)

export const KneeIcon = draw(
  <>
    <path d="M5 2.500C6 6 7 8.5 6.5 11.5 6 14.5 6.5 18 8 21.500M15 2.500c.5 3 2 5 2.5 7.5.6 3-1 5-1.5 11.5" />
    <path d="M9.5 9.500c1.8-1.3 4-1.2 5.2.3M9.8 13c1.5 1 3.3 1 4.7 0" />
  </>,
)

export const ElbowIcon = draw(
  <>
    <path d="M3 5.5 14 3c3.8-.8 6.5 1.5 6 5l-2 13.5" />
    <path d="M4 12l8-1.500c1-.2 1.5.3 1.4 1.300L12 21.5" />
    <path d="M15.5 6.500c1 .2 1.5.8 1.5 2" />
  </>,
)
