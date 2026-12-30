'use client'

import { usePathname } from 'next/navigation'
import { hasMobileBottomNav, isDashboardRoute } from '@/lib/mobile-navigation'

export default function BodyWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname() ?? ''
  // Public pages reserve space for the bar. Dashboard pages instead
  // reserve just the lower floating launcher's footprint, so the last
  // action (for example Save Username) can scroll completely above it.
  const isDashboard = isDashboardRoute(pathname)
  const className = hasMobileBottomNav(pathname) || isDashboard
    ? 'pb-[calc(5rem+env(safe-area-inset-bottom))] md:pb-0'
    : ''

  return (
    <div className={className} data-dashboard-shell={isDashboard ? '' : undefined}>
      {children}
    </div>
  )
}
