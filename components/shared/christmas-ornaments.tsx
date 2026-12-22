/**
 * Flat hanging Christmas ornaments shared by the compact festive surfaces
 * (celebration popup, dashboard Christmas card, /christmas story and its
 * locked screen) so they echo the hero slide's tableau.
 *
 * Brand palette only (#7B2D8E ground, #5A1D6A, #9B4DB0, #D8B4FE, #E9D5FF,
 * #F5ECF8, #FFFFFF). Zero gradients, zero shadows, no Sparkles/Zap shapes.
 * Sway uses the existing `.christmas-sway-*` classes, which are switched off
 * under prefers-reduced-motion in globals.css.
 */

/** Three baubles on strings of different lengths, drawn for a purple ground. */
export function HangingBaubles({
  className = 'w-24 h-auto',
  animated = true,
}: {
  className?: string
  animated?: boolean
}) {
  return (
    <svg viewBox="0 0 120 72" fill="none" aria-hidden="true" className={className}>
      {/* Frost bauble with two bands */}
      <g className={animated ? 'christmas-sway-a' : undefined}>
        <line x1="22" y1="0" x2="22" y2="22" stroke="#E9D5FF" strokeOpacity="0.8" strokeWidth="1" />
        <rect x="18.5" y="21" width="7" height="4" rx="1.5" fill="#E9D5FF" />
        <circle cx="22" cy="36" r="11" fill="#F5ECF8" />
        <path d="M11.2 34.5 H32.8" stroke="#9B4DB0" strokeWidth="1.2" />
        <path d="M11.8 39 H32.2" stroke="#D8B4FE" strokeWidth="1" />
        <circle cx="18" cy="31.5" r="1.8" fill="#FFFFFF" />
      </g>

      {/* Plum bauble with a six-arm snow crystal */}
      <g className={animated ? 'christmas-sway-b' : undefined} style={{ animationDelay: '0.5s' }}>
        <line x1="62" y1="0" x2="62" y2="36" stroke="#E9D5FF" strokeOpacity="0.8" strokeWidth="1" />
        <rect x="58" y="35" width="8" height="4" rx="1.5" fill="#E9D5FF" />
        <circle cx="62" cy="52" r="13" fill="#5A1D6A" stroke="#E9D5FF" strokeWidth="1.1" />
        <g stroke="#F5ECF8" strokeWidth="1.2" strokeLinecap="round">
          <line x1="62" y1="44.5" x2="62" y2="59.5" />
          <line x1="55.5" y1="48.25" x2="68.5" y2="55.75" />
          <line x1="68.5" y1="48.25" x2="55.5" y2="55.75" />
        </g>
        <circle cx="62" cy="52" r="1.8" fill="#F5ECF8" />
      </g>

      {/* Finial drop */}
      <g className={animated ? 'christmas-sway-a' : undefined} style={{ animationDelay: '1.1s' }}>
        <line x1="100" y1="0" x2="100" y2="14" stroke="#E9D5FF" strokeOpacity="0.8" strokeWidth="1" />
        <rect x="97" y="13" width="6" height="3.5" rx="1.2" fill="#FFFFFF" />
        <path d="M100 17 C110 24, 112 36, 100 48 C88 36, 90 24, 100 17 Z" fill="#9B4DB0" stroke="#E9D5FF" strokeWidth="1" />
        <path d="M91.5 31 H108.5" stroke="#F5ECF8" strokeWidth="1.1" />
        <circle cx="100" cy="31" r="2.2" fill="#FFFFFF" />
      </g>
    </svg>
  )
}

/** A single plum bauble on a string, sized for narrow side panels. */
export function HangingBauble({
  className = 'w-8 h-auto',
  animated = true,
}: {
  className?: string
  animated?: boolean
}) {
  return (
    <svg viewBox="0 0 32 60" fill="none" aria-hidden="true" className={className}>
      <g className={animated ? 'christmas-sway-a' : undefined}>
        <line x1="16" y1="0" x2="16" y2="24" stroke="#E9D5FF" strokeOpacity="0.85" strokeWidth="1" />
        <rect x="12.5" y="23" width="7" height="4" rx="1.5" fill="#E9D5FF" />
        <circle cx="16" cy="40" r="12" fill="#F5ECF8" />
        <g stroke="#7B2D8E" strokeWidth="1.2" strokeLinecap="round">
          <line x1="16" y1="33" x2="16" y2="47" />
          <line x1="9.9" y1="36.5" x2="22.1" y2="43.5" />
          <line x1="22.1" y1="36.5" x2="9.9" y2="43.5" />
        </g>
        <circle cx="16" cy="40" r="1.7" fill="#7B2D8E" />
      </g>
    </svg>
  )
}
