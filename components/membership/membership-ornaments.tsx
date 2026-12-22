import type { CSSProperties } from 'react'
import { Crown } from 'lucide-react'

/**
 * Membership ornaments
 * --------------------------------------------------------------
 * Flat, single-colour SVG patterns and ornaments shared by the
 * membership surfaces (/membership, the plan sheet, checkout and
 * the dashboard membership card).
 *
 * Same technique as `components/receipt/receipt-chrome.tsx`:
 * tiny inline SVG tiles encoded as data URIs and repeated with
 * `background-image`. No CSS gradients, no shadows, no blur,
 * no sparkle / zap shapes. Colours always come from the caller
 * (brand purple, white, or a plan's own `accent` from
 * `lib/membership-plans.ts`), so nothing here adds a new colour.
 *
 * Patterns stay behind headers and bands only, never under body
 * copy, so every line of text keeps its plain contrast.
 */

function svgUrl(svg: string): string {
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`
}

/** Diamond trellis with a dot at every crossing. */
export function latticePattern(
  color: string,
  opacity = 0.16,
  size = 28,
): CSSProperties {
  const h = size / 2
  return {
    backgroundImage: svgUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" fill="none"><path d="M${h} 1L${size - 1} ${h}L${h} ${size - 1}L1 ${h}Z" stroke="${color}" stroke-opacity="${opacity}" stroke-width="1"/><circle cx="${h}" cy="${h}" r="1.6" fill="${color}" fill-opacity="${opacity * 1.4}"/><circle cx="0" cy="0" r="1.6" fill="${color}" fill-opacity="${opacity * 1.4}"/><circle cx="${size}" cy="0" r="1.6" fill="${color}" fill-opacity="${opacity * 1.4}"/><circle cx="0" cy="${size}" r="1.6" fill="${color}" fill-opacity="${opacity * 1.4}"/><circle cx="${size}" cy="${size}" r="1.6" fill="${color}" fill-opacity="${opacity * 1.4}"/></svg>`,
    ),
    backgroundRepeat: 'repeat',
    backgroundPosition: 'center',
  }
}

/** Little crowns on a half-drop grid — the membership signature. */
export function crownPattern(
  color: string,
  opacity = 0.22,
): CSSProperties {
  const crown = (x: number, y: number) =>
    `<path transform="translate(${x} ${y})" d="M0 7L1.6 1.6L4.5 4.6L7 0L9.5 4.6L12.4 1.6L14 7Z" fill="${color}" fill-opacity="${opacity}"/><rect transform="translate(${x} ${y})" x="0" y="8.4" width="14" height="1.6" rx="0.8" fill="${color}" fill-opacity="${opacity}"/>`
  return {
    backgroundImage: svgUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" width="48" height="40" viewBox="0 0 48 40" fill="none">${crown(5, 5)}${crown(29, 25)}<circle cx="36" cy="10" r="1.4" fill="${color}" fill-opacity="${opacity}"/><circle cx="12" cy="30" r="1.4" fill="${color}" fill-opacity="${opacity}"/></svg>`,
    ),
    backgroundRepeat: 'repeat',
    backgroundPosition: 'center',
  }
}

/** Scalloped edge: a row of half-circles in `color`, used to finish a
 *  patterned band so it melts into the white card body below it. */
export function scallopEdge(color: string, size = 16): CSSProperties {
  const r = size / 2
  return {
    backgroundImage: svgUrl(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${r}" viewBox="0 0 ${size} ${r}"><path d="M0 ${r}A${r} ${r} 0 0 1 ${size} ${r}Z" fill="${color}"/></svg>`,
    ),
    backgroundRepeat: 'repeat-x',
    backgroundPosition: 'bottom center',
    backgroundSize: `${size}px ${r}px`,
  }
}

/**
 * Band behind a tier's seal. Site tiers get a light wash of their own
 * catalog accent with crowns in that accent; the flagship spa tier
 * sits on the deep plum the upgrade sheet already uses, with white
 * crowns.
 */
export function tierBandStyle(accent: string, flagship: boolean): CSSProperties {
  if (flagship) {
    return { backgroundColor: '#3F1349', ...crownPattern('#FFFFFF', 0.16) }
  }
  return { backgroundColor: `${accent}2E`, ...crownPattern(accent, 0.5) }
}

/**
 * Round tier seal: solid accent disc, a dotted orbit and a crown.
 * Decorative only (aria-hidden), sized with `size` in px.
 */
export function TierSeal({
  accent,
  ink = '#FFFFFF',
  rimColor = '#FFFFFF',
  size = 56,
  className = '',
}: {
  accent: string
  ink?: string
  rimColor?: string
  size?: number
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={`relative inline-flex items-center justify-center flex-shrink-0 ${className}`}
      style={{ width: size, height: size }}
    >
      <svg
        viewBox="0 0 56 56"
        width={size}
        height={size}
        className="absolute inset-0"
        fill="none"
      >
        <circle cx="28" cy="28" r="27" fill={rimColor} />
        <circle cx="28" cy="28" r="24" fill={accent} />
        <circle
          cx="28"
          cy="28"
          r="20"
          stroke={ink}
          strokeOpacity="0.55"
          strokeWidth="1.2"
          strokeDasharray="1.5 3"
          strokeLinecap="round"
        />
      </svg>
      <Crown
        className="relative"
        style={{ width: size * 0.36, height: size * 0.36, color: ink }}
        strokeWidth={2.2}
      />
    </span>
  )
}

/**
 * Centered ornamental rule: hairline, diamond, small crown, diamond,
 * hairline. Used under section eyebrows instead of decorative pills.
 */
export function OrnamentRule({
  color = '#7B2D8E',
  className = '',
}: {
  color?: string
  className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={`flex items-center justify-center gap-2 ${className}`}
    >
      <span className="h-px w-10 sm:w-14" style={{ backgroundColor: color, opacity: 0.35 }} />
      <span className="h-1.5 w-1.5 rotate-45" style={{ backgroundColor: color, opacity: 0.6 }} />
      <Crown className="w-4 h-4" style={{ color }} strokeWidth={2.2} />
      <span className="h-1.5 w-1.5 rotate-45" style={{ backgroundColor: color, opacity: 0.6 }} />
      <span className="h-px w-10 sm:w-14" style={{ backgroundColor: color, opacity: 0.35 }} />
    </span>
  )
}

/**
 * Big flat rosette: concentric rings, a dotted orbit, a ring of
 * petals and a solid diamond at the centre. Decorative backdrop for purple
 * surfaces. Pass `spin` for a very slow turn that stops under
 * prefers-reduced-motion.
 */
export function Rosette({
  color = '#FFFFFF',
  opacity = 0.14,
  className = '',
  spin = false,
}: {
  color?: string
  opacity?: number
  className?: string
  spin?: boolean
}) {
  const petals = Array.from({ length: 16 }, (_, i) => i * 22.5)
  const studs = Array.from({ length: 32 }, (_, i) => i * 11.25)
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 200 200"
      fill="none"
      className={`${className} ${
        spin ? 'animate-spin [animation-duration:90s] motion-reduce:animate-none' : ''
      }`}
      style={{ opacity }}
    >
      <circle cx="100" cy="100" r="98" stroke={color} strokeWidth="1.5" />
      <circle cx="100" cy="100" r="90" stroke={color} strokeWidth="1" strokeDasharray="2 5" strokeLinecap="round" />
      {studs.map((a) => (
        <circle
          key={`s${a}`}
          cx="100"
          cy="17"
          r="2"
          fill={color}
          transform={`rotate(${a} 100 100)`}
        />
      ))}
      <circle cx="100" cy="100" r="74" stroke={color} strokeWidth="1.5" />
      {petals.map((a) => (
        <path
          key={`p${a}`}
          d="M100 30C108 44 108 56 100 66C92 56 92 44 100 30Z"
          stroke={color}
          strokeWidth="1.5"
          transform={`rotate(${a} 100 100)`}
        />
      ))}
      <circle cx="100" cy="100" r="32" stroke={color} strokeWidth="1.5" />
      <rect x="88" y="88" width="24" height="24" rx="2" fill={color} transform="rotate(45 100 100)" />
      <circle cx="100" cy="100" r="22" stroke={color} strokeWidth="1" strokeDasharray="2 4" strokeLinecap="round" />
    </svg>
  )
}
