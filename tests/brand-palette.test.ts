import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { test } from 'node:test'
import assert from 'node:assert/strict'

// Owned by the parallel complaint-detail and booking-preview PRs.
const parallelWork = new Set([
  'app/admin/complaints/[id]/page.tsx',
  'app/dashboard/support/[ticketId]/page.tsx',
  'app/staff/complaints/[id]/page.tsx',
  'components/support/ticket-review-prompt.tsx',
  'components/home/booking-section.tsx',
])
const foreignUtility = /\b(?:red|rose|teal|green|amber|orange|blue|yellow|emerald|cyan|sky|lime|indigo|pink|violet|purple|fuchsia)-(?:50|[1-9]00|950)\b/g

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
    const path = join(dir, entry.name)
    return entry.isDirectory() ? files(path) : /\.(tsx?|css)$/.test(path) ? [path] : []
  })
}

test('app-owned UI utilities stay inside plum and neutrals', () => {
  const violations = ['app', 'components', 'src', 'styles'].flatMap(files)
    .filter(path => !parallelWork.has(path))
    .flatMap(path => [...readFileSync(path, 'utf8').matchAll(foreignUtility)].map(match => `${path}: ${match[0]}`))
  assert.deepEqual(violations, [])
})

const css = readFileSync('app/globals.css', 'utf8')
function token(name: string) {
  const value = css.match(new RegExp(`--color-derma-${name}:\\s*(#[\\da-f]{6})`, 'i'))?.[1]
  assert.ok(value, `missing plum token ${name}`)
  return value
}
function luminance(hex: string) {
  const channels = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722
}
function contrast(a: string, b: string) {
  const values = [luminance(a), luminance(b)].sort((a, b) => b - a)
  return (values[0] + 0.05) / (values[1] + 0.05)
}

test('plum scale retains the exact existing brand and a monotonic lightness ladder', () => {
  assert.equal(token('500'), '#9B4DB0')
  assert.equal(token('600'), '#7B2D8E')
  assert.equal(token('800'), '#5A1D6A')
  const shades = ['50', '100', '200', '300', '400', '500', '600', '700', '800', '900', '950']
  for (let i = 1; i < shades.length; i++) {
    assert.ok(luminance(token(shades[i - 1])) > luminance(token(shades[i])))
  }
})

test('normal-sized status text and filled actions meet AA contrast', () => {
  for (const foreground of ['500', '600', '700', '800', '900', '950']) {
    assert.ok(contrast(token(foreground), '#ffffff') >= 4.5, `plum ${foreground} on white`)
  }
  for (const background of ['50', '100', '200']) {
    assert.ok(contrast(token('700'), token(background)) >= 4.5, `status text on plum ${background}`)
  }
  assert.ok(contrast(token('950'), token('300')) >= 4.5, 'dark destructive control')
})

test('destructive controls use their foreground token in both themes', () => {
  const button = readFileSync('components/ui/button.tsx', 'utf8')
  assert.match(button, /bg-destructive text-destructive-foreground/)
  assert.match(css, /--destructive-foreground: #ffffff;/)
  assert.match(css, /--destructive-foreground: #2C0D34;/)
})

test('popup and transactional email alerts do not reintroduce red, green or amber', () => {
  for (const path of ['lib/x-callback-html.ts', 'lib/email.ts', 'lib/wallet-emails.ts', 'lib/ticket-status-email.ts']) {
    assert.doesNotMatch(readFileSync(path, 'utf8'), /#(?:dc2626|991b1b|b91c1c|166534|fef3c7|92400e|fecaca|dcfce7)\b/i, path)
  }
})
