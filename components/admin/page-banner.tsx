import { cn } from '@/lib/utils'

/** Slim solid header for admin pages, with the page icon on the right. */
export function PageBanner({
  icon,
  className,
  children,
}: {
  icon: React.ReactNode
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('relative bg-[#7B2D8E] text-white', className)}>
      <span className="ds-pop absolute right-5 top-5 grid h-12 w-12 place-items-center rounded-2xl bg-white text-[#7B2D8E] sm:right-7 sm:top-7 sm:h-14 sm:w-14">
        {icon}
      </span>
      {children}
    </div>
  )
}
