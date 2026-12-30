import type { SVGProps } from 'react'
import { BRAND_BUTTERFLY_PATHS, BRAND_BUTTERFLY_VIEW_BOX } from './brand-butterfly'

/** The logo's butterfly with wings that beat. How often is up to the class it is given (see globals.css). */
export function FlutteringButterfly(props: SVGProps<SVGSVGElement>) {
  const [near, far] = BRAND_BUTTERFLY_PATHS
  return (
    <svg viewBox={BRAND_BUTTERFLY_VIEW_BOX} fill="currentColor" aria-hidden="true" focusable="false" {...props}>
      <path className="wing-near" d={near} />
      <path className="wing-far" d={far} />
    </svg>
  )
}
