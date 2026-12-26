import { cn } from '@/lib/utils'

/** Vector portrait, traced from a free-licence photo taken in Lagos (Pexels 32707142). */
const PORTRAIT = '/images/auth/portrait.svg'

/** The two wings from the Dermaspace logo, on a 100 by 100 grid. */
const WINGS = [
  'M29.21 2.12L28.74 2.47L28.39 3.42L27.33 8.83L27.09 17.67L28.03 23.91L29.68 29.45L33.22 36.63L37.22 42.05L41.93 46.64L47.94 51.00L47.11 51.47L41.22 52.30L35.22 54.42L29.56 57.83L25.68 61.48L25.44 62.19L25.91 62.78L27.68 63.84L31.10 65.37L35.10 66.55L38.87 67.14L43.46 67.26L46.41 67.02L50.18 66.31L54.42 65.02L57.95 63.37L61.84 60.90L66.20 56.77L66.78 55.48L68.08 48.29L68.20 40.99L67.49 35.45L65.14 27.80L62.54 22.61L59.13 17.67L55.95 14.13L50.77 9.78L45.70 6.71L39.93 4.24L32.98 2.47Z',
  'M92.82 2.36L85.16 4.00L80.21 5.65L76.56 7.30L72.79 9.42L69.26 11.90L65.02 15.90L63.96 17.31L64.19 18.61L66.67 22.38L68.79 26.86L70.67 33.10L71.61 38.40L71.85 41.58L71.73 49.71L71.97 49.94L72.67 49.47L76.21 44.17L78.68 38.63L78.80 36.98L76.91 36.98L75.74 36.04L75.50 35.45L75.50 34.16L75.85 33.45L77.27 32.16L78.56 32.04L79.74 32.98L80.45 34.75L80.45 37.22L79.62 40.16L78.68 42.29L73.85 50.06L74.09 50.41L80.57 49.00L85.98 46.88L90.22 44.29L91.99 42.05L92.46 40.40L92.11 39.22L90.93 38.40L88.93 38.52L87.87 39.34L87.40 40.40L87.63 41.81L89.16 42.87L88.69 43.70L84.10 46.29L78.92 48.17L77.50 48.17L83.27 42.40L85.63 39.46L88.93 34.16L91.17 29.09L92.93 23.09L93.99 15.55L93.99 10.25L93.52 3.30Z',
]

/** x runs from the middle of the picture, y from its top, both in portrait units (she is 1040 wide). */
type Spot = { x: number; y: number; scale: number; turn?: number }
type Scene = { portrait: Spot; disc: Spot; butterflies: [Spot, Spot, Spot] }

/** One picture, composed a little differently on each page, so moving on feels like the same story. */
const SCENES = {
  signIn: {
    portrait: { x: -4, y: 48, scale: 1 },
    disc: { x: -4, y: 518, scale: 1 },
    butterflies: [
      { x: 703, y: 334, scale: 1, turn: 12 },
      { x: 567, y: 663, scale: 0.46, turn: -14 },
      { x: -712, y: 295, scale: 0.64, turn: -18 },
    ],
  },
  details: {
    portrait: { x: 96, y: 48, scale: 1 },
    disc: { x: 60, y: 560, scale: 0.94 },
    butterflies: [
      { x: -520, y: 250, scale: 0.9, turn: -10 },
      { x: -610, y: 600, scale: 0.44, turn: 16 },
      { x: 690, y: 470, scale: 0.62, turn: 14 },
    ],
  },
  name: {
    portrait: { x: -110, y: 56, scale: 1 },
    disc: { x: -40, y: 500, scale: 1.05 },
    butterflies: [
      { x: 540, y: 180, scale: 0.84, turn: 16 },
      { x: -650, y: 300, scale: 0.46, turn: -12 },
      { x: 660, y: 560, scale: 0.6, turn: -10 },
    ],
  },
  about: {
    portrait: { x: -120, y: 30, scale: 1.12 },
    disc: { x: 40, y: 470, scale: 1.08 },
    butterflies: [
      { x: 560, y: 220, scale: 0.72, turn: 20 },
      { x: 640, y: 560, scale: 0.98, turn: -8 },
      { x: -650, y: 640, scale: 0.44, turn: -20 },
    ],
  },
  terms: {
    portrait: { x: 20, y: 90, scale: 0.96 },
    disc: { x: 60, y: 420, scale: 1 },
    butterflies: [
      { x: -560, y: 190, scale: 0.6, turn: -16 },
      { x: 620, y: 250, scale: 0.46, turn: 18 },
      { x: 640, y: 620, scale: 0.9, turn: 6 },
    ],
  },
  code: {
    portrait: { x: 60, y: 60, scale: 1 },
    disc: { x: 40, y: 520, scale: 0.98 },
    butterflies: [
      { x: -500, y: 160, scale: 0.78, turn: -14 },
      { x: 560, y: 210, scale: 0.46, turn: 16 },
      { x: -570, y: 520, scale: 0.42, turn: 10 },
    ],
  },
} satisfies Record<string, Scene>

export type AuthSceneName = keyof typeof SCENES

const BUTTERFLY_COLOURS = ['text-[#7B2D8E]', 'text-[#4A1458]', 'text-[#7B2D8E]']

const place = ({ x, y, scale, turn = 0 }: Spot): React.CSSProperties => ({
  transform: `translate(calc(var(--u) * var(--spread) * ${x}), calc(var(--u) * ${y})) rotate(${turn}deg) scale(${scale})`,
})

/**
 * The illustration on the account pages. Give it a size; it fits itself to that
 * shape. When `scene` changes, everything travels to its new place.
 */
export function AuthArt({
  scene,
  layout,
  className,
}: {
  scene: AuthSceneName
  /** band: slim strip on phones. arch: small upright frame. panel, tall: desktop. */
  layout: 'band' | 'arch' | 'panel' | 'tall'
  className?: string
}) {
  const { portrait, disc, butterflies }: Scene = SCENES[scene]
  // Close-ups are for the large frames only, so small ones always show the whole face.
  const small = layout === 'band' || layout === 'arch'
  const figure = small ? { ...portrait, scale: Math.min(1, portrait.scale) } : portrait
  return (
    <div className={cn('ds-art', className)} data-layout={layout} aria-hidden="true">
      <div className="ds-art-stage">
        <div className="ds-art-spot" style={place(disc)}>
          <div className="ds-art-disc" />
        </div>
        <div className="ds-art-spot" style={place(figure)}>
          <img className="ds-art-portrait" src={PORTRAIT} alt="" fetchPriority="high" />
        </div>
        {butterflies.map((spot, i) => (
          <div key={i} className="ds-art-spot" style={place(spot)}>
            <div className={cn('ds-art-butterfly', BUTTERFLY_COLOURS[i])} data-n={i}>
              <svg viewBox="0 0 100 100" fill="currentColor">
                {WINGS.map((d) => (
                  <path key={d} d={d} />
                ))}
              </svg>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
