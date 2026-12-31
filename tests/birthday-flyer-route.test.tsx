import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createRequire } from 'node:module'
import { load } from './helpers/route-module'
import { birthdayFlyerUrl } from '../lib/birthday-flyer'

const require = createRequire(import.meta.url)
process.env.JWT_SECRET ||= 'birthday-fixture-secret-not-for-production'

test('flyer route prints on-time and belated greetings for named and plain flyers', async () => {
  for (const belated of [false, true]) {
    for (const name of ['Ada', 'there', '李', 'W'.repeat(25), 'W'.repeat(24), 'Olúwaṣeun']) {
      let rendered: any
      const route = load('app/api/email/birthday-flyer/route.tsx', {
        'react/jsx-runtime': require('react/jsx-runtime'),
        'node:fs/promises': { readFile: async () => Buffer.from('fixture') },
        'node:path': require('node:path'),
        'next/og': { ImageResponse: class { constructor(element: any) { rendered = element } } },
        '@/lib/birthday-flyer': require('../lib/birthday-flyer.ts'),
      }, { process })
      await route.GET(new Request(birthdayFlyerUrl('https://example.invalid', name, belated)))
      const json = JSON.stringify(rendered)
      assert.equal(json.includes('Happy belated birthday'), belated)
      assert.ok(json.includes(belated ? 'Happy belated birthday' : 'Happy birthday'))
      if (name === 'Ada' || name === 'Olúwaṣeun') assert.ok(json.includes(`${name}.`))
      if (name === 'there' || name === '李' || name.length > 24) assert.ok(!json.includes(`${name}.`))
    }
  }
})
