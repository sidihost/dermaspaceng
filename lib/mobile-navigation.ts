/**
 * One route policy for the bottom bar, its reserved space and page loaders.
 * Match whole path segments: /dashboard-old is not part of /dashboard.
 */
const NO_MOBILE_NAV_ROUTES = [
  '/signin',
  '/signup',
  '/logout',
  '/forgot-password',
  '/reset-password',
  '/appeal',
  '/complete-profile',
  '/verify-email',
  '/offline',
  '/maintenance',
  '/admin',
  '/staff',
  '/blocked',
  '/dashboard',
] as const

export function isDashboardRoute(pathname: string | null): boolean {
  return pathname === '/dashboard' || Boolean(pathname?.startsWith('/dashboard/'))
}

export function hasMobileBottomNav(pathname: string | null): boolean {
  return !NO_MOBILE_NAV_ROUTES.some(
    (route) => pathname === route || pathname?.startsWith(`${route}/`),
  )
}
