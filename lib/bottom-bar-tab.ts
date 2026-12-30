export type BottomBarTab = 'home' | 'services' | 'search' | 'book' | 'account'

const SERVICES_PATHS = [
  '/services',
  '/packages',
  '/laser-tech',
  '/survey',
  '/consultation',
  '/free-consultation',
]

const within = (pathname: string, path: string) =>
  pathname === path || pathname.startsWith(`${path}/`)

/**
 * The one tab the phone bottom bar shows as selected. An open sheet wins over
 * the page underneath it, so two tabs are never lit at once.
 */
export function activeBottomBarTab(
  pathname: string,
  openSheet: 'services' | 'search' | 'account' | null = null,
): BottomBarTab | null {
  if (openSheet) return openSheet
  if (pathname === '/') return 'home'
  if (within(pathname, '/booking')) return 'book'
  if (within(pathname, '/dashboard')) return 'account'
  if (SERVICES_PATHS.some((path) => within(pathname, path))) return 'services'
  return null
}
