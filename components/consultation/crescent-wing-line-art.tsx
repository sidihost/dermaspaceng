import { cn } from '@/lib/utils'

/**
 * Dermaspace crescent and butterfly, drawn as 1px line art.
 *
 * Same paths as the filled emblem in components/shared/dermaspace-emblem.tsx,
 * stroked instead of filled. `vector-effect: non-scaling-stroke` keeps every
 * line a true hairline at any size, so it can sit large and quiet behind a
 * header as a signature, or small inside an empty state.
 *
 * Strict Dermaspace visual language:
 *   • Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB),
 *     flat white surfaces, and 1px hairline borders.
 *   • ZERO gradients, ZERO shadows, ZERO Sparkles or Zap icons.
 */
export function CrescentWingLineArt({ className }: { className?: string }) {
  const stroke = {
    stroke: 'currentColor',
    strokeWidth: 1,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    vectorEffect: 'non-scaling-stroke' as const,
  }
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={cn('shrink-0', className)}
      aria-hidden="true"
      focusable="false"
    >
      <path
        d="M21 8C10.5 16.5 6.5 31 11.5 43.2C16.8 56 32 61.5 45.5 55.2C50.2 53 54 49.6 56.8 45.4C52.6 49.4 47.2 52 41 52.8C27.2 54.6 15.2 44.8 13.8 31.2C12.9 22.5 15.8 14.2 21 8Z"
        {...stroke}
      />
      <path
        d="M24.2 14.8C29.4 15.6 36.2 19.6 39.2 26.8C40.5 30 40.3 33.4 39.2 35.6C35.8 35.8 30.8 34.8 27 31.6C22.4 27.7 21.8 20.6 24.2 14.8Z"
        {...stroke}
      />
      <path
        d="M41.2 28.4C41.8 22.8 45.6 16.8 52.6 14.8C53.6 20.4 51.4 26.8 46.6 30.2C44.8 31.4 42.8 31.9 41.2 31.7C41 30.6 41 29.5 41.2 28.4Z"
        {...stroke}
      />
      <path
        d="M21.4 38.6C24.4 35.4 29.2 34.8 33.4 36.4C31.8 40.8 27.6 43.6 22.8 43.6C21.4 43.6 20.4 43.2 19.8 42.6C20 41.1 20.6 39.7 21.4 38.6Z"
        {...stroke}
      />
      <path d="M41.8 33.6C44.8 32.6 47.4 30.2 48.2 27.6" {...stroke} />
      <path d="M42.2 35.4C45.8 35.4 49 34 50.8 31.6" {...stroke} />
      <circle cx="48.4" cy="27.2" r="1.2" {...stroke} />
      <circle cx="51.1" cy="31.3" r="1.2" {...stroke} />
    </svg>
  )
}
