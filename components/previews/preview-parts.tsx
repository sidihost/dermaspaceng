import type { CSSProperties } from 'react'
import { Pause, Play } from 'lucide-react'
import s from './previews.module.css'

export const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties

/** Check mark that draws itself. */
export function DrawnTick({ className = 'h-3 w-3', wait = 0 }: { className?: string; wait?: number }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" className={className} aria-hidden="true">
      <path
        d="M3.2 8.4 6.6 11.8 12.9 4.6"
        pathLength={1}
        className={s.tick}
        style={delay(wait)}
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

/** Filled purple disc with a drawn tick. */
export function TickDisc({ wait = 0, className = 'h-5 w-5' }: { wait?: number; className?: string }) {
  return (
    <span
      className={`${s.pop} ${className} inline-flex shrink-0 items-center justify-center rounded-full bg-[#7B2D8E] text-white`}
      style={delay(wait)}
      aria-hidden="true"
    >
      <DrawnTick className="h-[62%] w-[62%]" wait={wait + 150} />
    </span>
  )
}

/** Ripple that shows where the preview "tapped". The parent must be relative. */
export function Tap({ x = '50%' }: { x?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`${s.tap} pointer-events-none absolute top-1/2 h-14 w-14 rounded-full bg-[#7B2D8E] opacity-0`}
      style={{ left: x }}
    />
  )
}

/** Text that arrives word by word. */
export function Words({ text }: { text: string }) {
  return (
    <>
      {text.split(' ').map((word, i) => (
        <span key={i}>
          <span className={s.word} style={delay(i * 45)}>
            {word}
          </span>{' '}
        </span>
      ))}
    </>
  )
}

export function PauseButton({
  paused,
  onToggle,
  className = '',
}: {
  paused: boolean
  onToggle: () => void
  className?: string
}) {
  const Icon = paused ? Play : Pause
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={paused ? 'Play the preview' : 'Pause the preview'}
      className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors motion-reduce:hidden ${className}`}
    >
      <Icon className="h-4 w-4" aria-hidden="true" />
    </button>
  )
}

/** The butterfly from the Dermaspace logo, as one flat shape. */
export function LogoButterfly({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 100 82" fill="currentColor" className={className} aria-hidden="true">
      <path d="M29.21 2.12L28.74 2.47L28.39 3.42L27.33 8.83L27.09 17.67L28.03 23.91L29.68 29.45L33.22 36.63L37.22 42.05L41.93 46.64L47.94 51.00L47.11 51.47L41.22 52.30L35.22 54.42L29.56 57.83L25.68 61.48L25.44 62.19L25.91 62.78L27.68 63.84L31.10 65.37L35.10 66.55L38.87 67.14L43.46 67.26L46.41 67.02L50.18 66.31L54.42 65.02L57.95 63.37L61.84 60.90L66.20 56.77L66.78 55.48L68.08 48.29L68.20 40.99L67.49 35.45L65.14 27.80L62.54 22.61L59.13 17.67L55.95 14.13L50.77 9.78L45.70 6.71L39.93 4.24L32.98 2.47Z" />
      <path d="M92.82 2.36L85.16 4.00L80.21 5.65L76.56 7.30L72.79 9.42L69.26 11.90L65.02 15.90L63.96 17.31L64.19 18.61L66.67 22.38L68.79 26.86L70.67 33.10L71.61 38.40L71.85 41.58L71.73 49.71L71.97 49.94L72.67 49.47L76.21 44.17L78.68 38.63L78.80 36.98L76.91 36.98L75.74 36.04L75.50 35.45L75.50 34.16L75.85 33.45L77.27 32.16L78.56 32.04L79.74 32.98L80.45 34.75L80.45 37.22L79.62 40.16L78.68 42.29L73.85 50.06L74.09 50.41L80.57 49.00L85.98 46.88L90.22 44.29L91.99 42.05L92.46 40.40L92.11 39.22L90.93 38.40L88.93 38.52L87.87 39.34L87.40 40.40L87.63 41.81L89.16 42.87L88.69 43.70L84.10 46.29L78.92 48.17L77.50 48.17L83.27 42.40L85.63 39.46L88.93 34.16L91.17 29.09L92.93 23.09L93.99 15.55L93.99 10.25L93.52 3.30Z" />
      <path d="M6.36 0.94L3.89 6.12L2.24 10.95L0.82 17.20L0.00 25.44L0.12 29.45L0.94 36.40L2.12 41.46L5.30 50.06L7.66 54.53L11.07 59.72L13.31 62.54L17.31 66.78L21.44 70.32L25.56 73.26L33.69 77.62L39.10 79.62L44.05 80.92L51.47 81.98L59.72 81.98L65.49 81.27L70.20 80.21L74.32 78.92L79.03 77.03L84.33 74.20L88.57 71.38L93.17 67.61L96.58 64.19L99.65 60.42L100.00 59.60L92.34 66.43L88.22 69.38L83.51 72.08L80.57 73.50L74.56 75.74L70.20 76.91L65.49 77.74L56.18 78.21L51.71 77.86L46.64 77.03L43.23 76.21L37.10 74.09L31.92 71.61L28.50 69.61L24.26 66.67L20.49 63.49L17.43 60.42L14.13 56.54L9.31 49.12L6.83 43.93L4.83 38.28L3.89 34.63L2.94 28.98L2.59 21.08L2.94 16.14L4.00 9.89L7.18 0.00Z" />
    </svg>
  )
}

export { s as motion }
