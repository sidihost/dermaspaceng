import test from 'node:test'
import assert from 'node:assert/strict'
import { S3Client, PutObjectCommand } from '@aws-sdk/client-s3'
import { uploadToR2 } from './r2-upload'

test('R2 upload sends bytes and MIME to the existing bucket and returns a public URL', async () => {
  const keys = ['ACCOUNT_ID', 'ACCESS_KEY_ID', 'SECRET_ACCESS_KEY', 'BUCKET_NAME', 'PUBLIC_URL']
    .map(k => `CLOUDFLARE_R2_${k}`)
  const previous = keys.map(k => process.env[k])
  keys.forEach(k => { process.env[k] = 'fixture' })
  process.env.CLOUDFLARE_R2_PUBLIC_URL = 'https://media.example.com/'
  const original = S3Client.prototype.send
  let command: PutObjectCommand | undefined
  S3Client.prototype.send = (async (input: PutObjectCommand) => {
    command = input
    return {}
  }) as typeof original
  try {
    const file = new File(['fixture image'], 'image.png', { type: 'image/png' })
    assert.equal(await uploadToR2('derma-ai/test.png', file), 'https://media.example.com/derma-ai/test.png')
    assert.ok(command instanceof PutObjectCommand)
    assert.equal(command.input.Bucket, 'fixture')
    assert.equal(command.input.Key, 'derma-ai/test.png')
    assert.equal(command.input.ContentType, 'image/png')
    assert.equal(Buffer.from(command.input.Body as Uint8Array).toString(), 'fixture image')
    assert.equal(command.input.CacheControl, 'public, max-age=31536000, immutable')
    delete process.env.CLOUDFLARE_R2_PUBLIC_URL
    await assert.rejects(uploadToR2('test.png', file), /CLOUDFLARE_R2_PUBLIC_URL must be configured/)
  } finally {
    S3Client.prototype.send = original
    keys.forEach((k, i) => {
      if (previous[i] === undefined) delete process.env[k]
      else process.env[k] = previous[i]
    })
  }
})
