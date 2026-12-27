import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import test from 'node:test'

/** Rotated squares that do a job: menu-close bars, tooltip arrows and the add-ons ribbon. */
const FUNCTIONAL = new Set([
  'app/admin/addons/page.tsx',
  'components/admin/sidebar.tsx',
  'components/staff/sidebar.tsx',
  'components/layout/header.tsx',
  'components/ui/navigation-menu.tsx',
  'components/ui/tooltip.tsx',
])

test('no page draws a diamond ornament', () => {
  const files = execFileSync('git', ['ls-files', 'app/**/*.tsx', 'components/**/*.tsx'], { encoding: 'utf8' })
    .split('\n')
    .filter(Boolean)
  assert.ok(files.length > 100)
  const offenders = files.filter(
    (file) => !FUNCTIONAL.has(file) && /(?<!-)\brotate-45\b|<rect[^>]*rotate\(45/.test(readFileSync(file, 'utf8')),
  )
  assert.deepEqual(offenders, [])
})
