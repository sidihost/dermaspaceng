import { cn } from '@/lib/utils'
import { Mandala, type MandalaVariant } from '@/components/pattern/mandala'

/** Slim patterned header for admin pages, with the page icon at the heart of the rings. */
export function PatternBanner({
  icon,
  variant = 'bloom',
  className,
  ringClassName,
  children,
}: {
  icon: React.ReactNode
  variant?: MandalaVariant
  className?: string
  /** Overrides where the rings sit on a phone. */
  ringClassName?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('relative overflow-hidden bg-[#7B2D8E] text-white', className)}>
      <div
        className={cn(
          'pointer-events-none absolute right-[-64px] top-1/2 -mt-[118px] w-[236px] sm:right-[-10px] sm:top-1/2 sm:-mt-[190px] sm:w-[380px]',
          ringClassName,
        )}
      >
        <Mandala variant={variant}>
          <span className="text-[#7B2D8E]">{icon}</span>
        </Mandala>
      </div>
      <div className="relative">{children}</div>
    </div>
  )
}
