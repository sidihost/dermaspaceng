
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

test('offline feedback keeps main punctuation and reconnect wording in all handlers', () => {
  const source = readFileSync(new URL('./offline-content.tsx', import.meta.url), 'utf8')
  for (const text of [
    'Connection restored — returning you to Dermaspace…',
    'Connection detected — select Try again to continue.',
    "Still offline — this page will reconnect automatically once you're back online.",
  ]) assert.ok(source.includes(`setStatusNote(${JSON.stringify(text)})`) || source.includes(`setStatusNote('${text}')`), text)
})
