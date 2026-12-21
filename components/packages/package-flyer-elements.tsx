'use client'

/**
 * Shared flyer-inspired UI elements for Dermaspace Experience Package cards:
 * - `DermaspaceFlowerBullet`: 3-petal plum botanical bloom matching the official
 *   Dermaspace package flyers (replaces generic checkmark bullets).
 * - `PackagePriceCompare`: Displays the previous price with the flyer's crisp
 *   diagonal X-cross beside the current package price.
 */

export function DermaspaceFlowerBullet({ className = 'w-4 h-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={`mt-0.5 flex-shrink-0 text-[#7B2D8E] ${className}`}
    >
      {/* Lower-left sweeping petal */}
      <path
        d="M17.2 19.4 C12.5 21.2 6.8 20.1 2.4 16.8 C6.8 14.8 12.6 15.6 17.2 19.4 Z"
        fill="currentColor"
        fillOpacity="0.88"
      />
      {/* Middle diagonal petal */}
      <path
        d="M18.1 18.2 C12.8 15.8 9.2 11.4 8.2 5.2 C13.6 7.8 17.0 12.6 18.1 18.2 Z"
        fill="currentColor"
      />
      {/* Upper-right upright petal */}
      <path
        d="M19.4 17.8 C16.4 13.0 16.2 7.8 18.8 3.2 C21.8 7.8 21.8 13.0 19.4 17.8 Z"
        fill="currentColor"
        fillOpacity="0.94"
      />
    </svg>
  )
}

export function PackagePriceCompare({
  price,
  originalPrice,
  formatPrice,
}: {
  price: number
  originalPrice?: number
  formatPrice: (amount: number) => string
}) {
  return (
    <div className="mt-2 flex flex-wrap items-baseline gap-2.5">
      {typeof originalPrice === 'number' && originalPrice > price && (
        <span className="relative inline-flex items-center px-0.5 text-sm font-semibold leading-none tracking-tight text-gray-400 tabular-nums">
          <span className="sr-only">Was </span>
          {formatPrice(originalPrice)}
          <svg
            aria-hidden="true"
            viewBox="0 0 100 36"
            preserveAspectRatio="none"
            className="pointer-events-none absolute -inset-x-0.5 -inset-y-1.5 h-[calc(100%+12px)] w-[calc(100%+4px)] text-gray-500/85"
          >
            <line
              x1="14"
              y1="4"
              x2="86"
              y2="32"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
            <line
              x1="86"
              y1="4"
              x2="14"
              y2="32"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
            />
          </svg>
        </span>
      )}
      <span className="text-2xl font-bold leading-none tracking-tight text-gray-900 tabular-nums">
        {formatPrice(price)}
      </span>
    </div>
  )
}
