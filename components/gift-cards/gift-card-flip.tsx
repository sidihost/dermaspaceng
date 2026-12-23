'use client'

import { useState, type ReactNode } from 'react'
import { FlipHorizontal2 } from 'lucide-react'

/** One gift card with two real sides. Tap the card or use the control to turn it. */
export function GiftCardFlip({ front, back }: { front: ReactNode; back: ReactNode }) {
  const [side, setSide] = useState<'front' | 'back'>('front')
  const [lean, setLean] = useState({ x: 0, y: 0 })
  const flipped = side === 'back'
  const face = '[backface-visibility:hidden] [-webkit-backface-visibility:hidden]'

  return (
    <div>
      <div
        className="[perspective:1600px]"
        onPointerMove={(e) => {
          if (e.pointerType !== 'mouse' || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
          const box = e.currentTarget.getBoundingClientRect()
          setLean({
            x: (0.5 - (e.clientY - box.top) / box.height) * 8,
            y: ((e.clientX - box.left) / box.width - 0.5) * 10,
          })
        }}
        onPointerLeave={() => setLean({ x: 0, y: 0 })}
      >
        <button
          type="button"
          onClick={() => setSide(flipped ? 'front' : 'back')}
          aria-label={flipped ? 'Turn card to the front' : 'Turn card to the back'}
          className="relative block w-full cursor-pointer rounded-2xl text-left outline-none transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] [transform-style:preserve-3d] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-4 focus-visible:ring-offset-[#5A1D6A] motion-reduce:transition-none"
          style={{ transform: `rotateX(${lean.x}deg) rotateY(${lean.y + (flipped ? 180 : 0)}deg)` }}
        >
          <div className={face} aria-hidden={flipped}>{front}</div>
          <div className={`absolute inset-0 [transform:rotateY(180deg)] ${face}`} aria-hidden={!flipped}>{back}</div>
        </button>
      </div>
      <div className="mt-3 flex justify-center print:hidden">
        <div role="group" aria-label="Card side" className="inline-flex items-center gap-1 rounded-full border border-[#E9D5FF]/25 p-1">
          {(['front', 'back'] as const).map(s => (
            <button
              key={s}
              type="button"
              aria-pressed={side === s}
              onClick={() => setSide(s)}
              className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full px-4 text-xs sm:text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-white ${side === s ? 'bg-white text-[#5A1D6A]' : 'text-[#E9D5FF] hover:text-white'}`}
            >
              {s === 'back' && <FlipHorizontal2 className="h-4 w-4" aria-hidden />}
              {s === 'front' ? 'Front' : 'Back'}
            </button>
          ))}
        </div>
      </div>
    </div>
  )
}
