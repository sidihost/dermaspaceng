import type { CSSProperties } from 'react'
import { cn } from '@/lib/utils'
import './motion.css'

/**
 * Text whose letters roll up one after another.
 * Screen readers get the plain sentence once; the letters are decoration.
 */
export function SplitText({
  children,
  className,
  start = 0,
}: {
  children: string
  className?: string
  /** Letter position to start counting from, to chain two pieces of text. */
  start?: number
}) {
  let i = start
  return (
    <span className={cn('ds-split', className)}>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        {children.split(' ').map((word, w, all) => (
          <span key={w}>
            <span className="ds-word">
              {Array.from(word).map((ch, k) => (
                <span key={k} className="ds-letter" style={{ '--i': i++ } as CSSProperties}>
                  {ch}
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
