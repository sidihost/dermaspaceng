/** A small face that shades where each skin type shows. Decorative: the text beside it says the same. */
export function SkinFace({ type, className }: { type: string; className?: string }) {
  const tZone = <path d="M14 15c5-5 23-5 28 0 1 4-3 6-9 6.5l-1 14h-8l-1-14c-6-.5-10-2.5-9-6.5Z" />
  const chin = <ellipse cx="28" cy="50" rx="7" ry="4" />
  return (
    <svg viewBox="0 0 56 64" className={className} aria-hidden="true" fill="none">
      <path d="M28 4c13 0 20 9 20 23 0 17-9 33-20 33S8 44 8 27C8 13 15 4 28 4Z" className="fill-white stroke-derma-600" strokeWidth="1.5" />
      <g className="fill-derma-300">
        {type === 'Oily' && (
          <>
            {tZone}
            <ellipse cx="16" cy="37" rx="5.5" ry="7" />
            <ellipse cx="40" cy="37" rx="5.5" ry="7" />
            {chin}
          </>
        )}
        {type === 'Combination' && (
          <>
            {tZone}
            {chin}
          </>
        )}
      </g>
      {type === 'Dry' && (
        <g className="stroke-derma-500" strokeWidth="1.5" strokeLinecap="round">
          <path d="M13 35l3 2M12 40l4 2M15 45l3 1M43 35l-3 2M44 40l-4 2M41 45l-3 1M23 13l3 1M31 11l3 1" />
        </g>
      )}
      {type === 'Sensitive' && (
        <g className="fill-derma-500">
          {[[14, 35], [18, 34], [16, 39], [20, 38], [14, 43], [42, 35], [38, 34], [40, 39], [36, 38], [42, 43]].map(([x, y]) => (
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1.3" />
          ))}
        </g>
      )}
      <g className="stroke-derma-800" strokeWidth="1.5" strokeLinecap="round">
        <path d="M15 28c2 2 5 2 7 0M34 28c2 2 5 2 7 0M28 30v7M24 45c2.5 2 5.5 2 8 0" />
      </g>
    </svg>
  )
}
