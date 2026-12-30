import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import test from 'node:test'
import { renderToStaticMarkup } from 'react-dom/server'
import { AtSign, Camera, PenLine, UserRound } from 'lucide-react'
import { STEP_PHOTOS, StepTrail } from '@/components/auth/profile-setup-art'

const STEPS = [
  { key: 'photo', Icon: Camera },
  { key: 'about', Icon: UserRound },
  { key: 'username', Icon: AtSign },
  { key: 'polish', Icon: PenLine },
]

test('every profile step has its own photo, and the reminder uses a different one', () => {
  const photos = STEP_PHOTOS.map((photo) => photo.src as string)
  assert.equal(photos.length, STEPS.length)
  assert.equal(new Set(photos).size, photos.length)
  for (const src of photos) assert.ok(existsSync(join('public', src)), src)

  const banner = readFileSync('components/auth/incomplete-profile-banner.tsx', 'utf8')
  for (const src of photos) assert.ok(!banner.includes(src), src)
})

test('profile surfaces have four matching corners and the original sans lettering', () => {
  for (const file of [
    'app/complete-profile/page.tsx',
    'components/auth/profile-setup-art.tsx',
    'components/auth/incomplete-profile-banner.tsx',
  ]) {
    const source = readFileSync(file, 'utf8')
    assert.doesNotMatch(source, /rounded-(?:[trblse]|tl|tr|bl|br|ss|se|es|ee)-/, file)
    assert.doesNotMatch(source, /rounded-\[[^\]]*_[^\]]*\]/, file)
    assert.doesNotMatch(source, /font-serif/, file)
  }
})

test('the step trail announces progress and adds no visible words', () => {
  const html = renderToStaticMarkup(<StepTrail steps={STEPS} current={1} />)
  assert.match(html, /role="progressbar"/)
  assert.match(html, /aria-valuenow="2"/)
  assert.match(html, /aria-label="Step 2 of 4"/)
  assert.equal(html.replace(/<[^>]+>/g, '').trim(), '')
})
