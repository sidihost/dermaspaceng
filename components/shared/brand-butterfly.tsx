import type { SVGProps } from 'react'

/**
 * The butterfly from the Dermaspace logo (public/images/dermaspace-header-logo.png),
 * traced as two shapes in a 100 x 100 box. It takes the current text colour.
 *
 * The Derma AI assistant has its own icon in butterfly-logo.tsx.
 */
export const BRAND_BUTTERFLY_VIEW_BOX = '0 0 100 100'

export const BRAND_BUTTERFLY_PATHS = [
  // Near wing
  'M6.6 4.2C45.9 8.1 69.3 41.8 59.5 80.2C46.9 96.5 18.0 100.7 1.4 88.4C11.6 78.0 20.4 74.2 35.0 73.3C13.8 61.1 1.4 39.3 4.6 14.7C5.0 11.1 5.9 7.7 6.6 4.2Z',
  // Far wing and antennae
  'M97.2 4.5C97.4 10.2 98.3 17.3 97.9 22.7C96.7 42.4 88.8 57.4 73.4 69.4C77.5 69.3 88.0 65.0 91.1 62.2C91.4 61.9 91.3 61.9 91.3 61.9C89.5 60.4 88.0 59.8 89.0 57.2C91.2 51.6 102.3 57.6 90.2 65.1C83.2 69.5 76.5 70.4 68.9 72.6C90.2 44.0 71.4 42.5 72.0 50.6C72.2 53.8 75.2 53.2 76.9 53.2C76.0 59.8 70.6 67.2 66.7 72.5C67.5 52.2 66.3 43.2 55.4 26.0C68.2 12.2 78.8 7.9 97.2 4.5Z',
] as const

export function BrandButterfly(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox={BRAND_BUTTERFLY_VIEW_BOX} fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      {BRAND_BUTTERFLY_PATHS.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  )
}
