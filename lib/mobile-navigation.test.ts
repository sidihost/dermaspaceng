import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { hasMobileBottomNav, isDashboardRoute } from './mobile-navigation'

test('the dashboard and every nested route omit the mobile bottom bar', () => {
  for (const path of [
    '/dashboard', '/dashboard/', '/dashboard/bookings', '/dashboard/settings',
    '/dashboard/wallet/bank-transfer/reference', '/dashboard/consultations/id/responses',
    '/dashboard/new/future/page',
  ]) {
    assert.equal(hasMobileBottomNav(path), false, path)
    assert.equal(isDashboardRoute(path), true, path)
  }
})

test('every dashboard page in the repository follows the policy', () => {
  function walk(dir: string): void {
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      const name = join(dir, file.name)
      if (file.isDirectory()) walk(name)
      else if (file.name === 'page.tsx') {
        const route = name.replace(/^app/, '').replace(/\/page\.tsx$/, '')
        assert.equal(hasMobileBottomNav(route), false, route)
      }
    }
  }
  walk('app/dashboard')
})

test('route boundaries do not hide the public bar or mark public pages as dashboard', () => {
  for (const path of ['/', '/services', '/booking', '/dashboard-preview', '/dashboarding', '/staffing', '/admin-guide', null]) {
    assert.equal(hasMobileBottomNav(path), true, String(path))
    assert.equal(isDashboardRoute(path), false, String(path))
  }
})

test('existing no-bar routes and their nested pages remain consistent', () => {
  for (const route of ['/signin', '/signup', '/logout', '/forgot-password', '/reset-password', '/appeal',
    '/complete-profile', '/verify-email', '/offline', '/maintenance', '/admin', '/staff', '/blocked']) {
    assert.equal(hasMobileBottomNav(route), false, route)
    assert.equal(hasMobileBottomNav(`${route}/nested`), false, route)
  }
})

test('bar, reserved padding and loader use the same policy', () => {
  for (const name of ['components/layout/mobile-nav.tsx', 'components/layout/body-wrapper.tsx', 'components/shared/page-loader.tsx']) {
    const source = readFileSync(name, 'utf8')
    assert.match(source, /import.*hasMobileBottomNav.*from '@\/lib\/mobile-navigation'/, name)
    assert.match(source, /hasMobileBottomNav\(pathname\)/, name)
    assert.doesNotMatch(source, /const (hiddenPages|noPaddingPages|NO_NAV_PAGES)/, name)
  }
})

test('signed-in phone header has no menu icon and puts Search and Services in the account dropdown', () => {
  const source = readFileSync('components/layout/header.tsx', 'utf8')
  assert.match(source, /isDashboardRoute\(usePathname\(\)\)/)
  const signedInHeader = source.slice(source.indexOf('{/* Mobile Minimal Header'), source.indexOf('{/* Full Header'))
  assert.doesNotMatch(signedInHeader, /aria-label="Open menu"/)
  assert.match(signedInHeader, /setShowProfileDropdown\(false\)[\s\S]*?setShowSearch\(true\)/)
  assert.match(signedInHeader, /href="\/services"/)
  assert.match(source, /Mobile Menu Button[\s\S]*?aria-label="Open menu"/)
  assert.match(source, /<SearchSheet open=\{showSearch\} onClose=\{\(\) => setShowSearch\(false\)\} signedIn=\{Boolean\(user\)\}/)
  for (const href of ['/gift-cards', '/blog', '/feature-requests', '/services', '/booking', '/dashboard/wallet', '/dashboard/settings']) {
    assert.ok(source.includes(`'${href}'`) || source.includes(`"${href}"`), href)
  }
  assert.doesNotMatch(source, /\/dashboard\?tab=appointments/)
  assert.ok(source.includes("'/dashboard/bookings'"))
  assert.match(source, /logoutAndRedirect\('\/'\)/)
  assert.match(source, /inert=\{!isMobileMenuOpen\}/)
})

test('floating controls retain public offsets and use dashboard safe-area clearance', () => {
  const css = readFileSync('app/globals.css', 'utf8')
  assert.match(css, /body:has\(\[data-dashboard-shell\]\)/)
  for (const name of ['--ds-launcher-bottom', '--ds-floating-bottom', '--ds-plugin-bottom']) {
    assert.ok(css.includes(`${name}: calc(1.5rem + env(safe-area-inset-bottom))`))
  }
  for (const file of ['components/shared/derma-ai.tsx', 'components/shared/derma-ai-mount.tsx']) {
    assert.match(readFileSync(file, 'utf8'), /var\(--ds-launcher-bottom,7rem\)/)
  }
  for (const file of ['components/pwa/service-worker-register.tsx', 'components/shared/ambient-music.tsx']) {
    assert.match(readFileSync(file, 'utf8'), /var\(--ds-floating-bottom,6rem\)/)
  }
  assert.match(readFileSync('components/shared/plugin-runtime.tsx', 'utf8'), /var\(--ds-plugin-bottom,5rem\)/)
})
