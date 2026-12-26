import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import './pattern.css'

/**
 * Text whose letters roll up one after another, then ripple now and again.
 * Screen readers get the plain sentence once; the letters are decoration.
 */
export function SplitText({
  children,
  className,
  start = 0,
  wave = true,
}: {
  children: string
  className?: string
  /** Letter position to start counting from, to chain two pieces of text. */
  start?: number
  /** Repeat a soft ripple after the entrance. */
  wave?: boolean
}) {
  let i = start
  return (
    <span className={cn('ds-split', wave && 'ds-split-wave', className)}>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        {children.split(' ').map((word, w, all) => (
          <span key={w}>
            <span className="ds-word">
              {Array.from(word).map((ch, k) => (
                <span key={k} className="ds-letter" style={{ '--i': i++ } as CSSProperties}>
                  <span className="ds-letter-in">{ch}</span>
                </span>
              ))}
            </span>
            {w < all.length - 1 ? ' ' : ''}
          </span>
        ))}
      </span>
    </span>
  )
}
