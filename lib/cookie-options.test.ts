import { describe, it, afterEach } from 'node:test'
import assert from 'node:assert/strict'
import {
  getAuthCookieOptions,
  getClientReadableCookieOptions,
  isCrossOriginIframeContext,
  isLocalOrPrivateHostname,
  isSecureContext,
} from './cookie-options'
import {
  hashBackupCode,
  normalizeBackupCodeInput,
  parseBackupCodesList,
} from './totp'

describe('cookie-options across deployment & browser contexts', () => {
  const origNodeEnv = process.env.NODE_ENV
  const origPublicAppUrl = process.env.NEXT_PUBLIC_APP_URL
  const origAppUrl = process.env.APP_URL

  afterEach(() => {
    ;(process.env as Record<string, string | undefined>).NODE_ENV = origNodeEnv
    if (origPublicAppUrl === undefined) delete process.env.NEXT_PUBLIC_APP_URL
    else process.env.NEXT_PUBLIC_APP_URL = origPublicAppUrl
    if (origAppUrl === undefined) delete process.env.APP_URL
    else process.env.APP_URL = origAppUrl
  })

  it('recognizes standard Web Request objects on HTTPS top-level requests', () => {
    ;(process.env as Record<string, string | undefined>).NODE_ENV = 'production'
    delete process.env.APP_URL
    process.env.NEXT_PUBLIC_APP_URL = 'https://dermaspaceng.com'

    const req = new Request('https://dermaspaceng.com/api/auth/signin', {
      method: 'POST',
      headers: {
        host: 'dermaspaceng.com',
        origin: 'https://dermaspaceng.com',
        'sec-fetch-site': 'same-origin',
        'sec-fetch-dest': 'empty',
      },
    })

    const opts = getAuthCookieOptions({ maxAge: 3600 }, req)
    assert.equal(opts.httpOnly, true)
    assert.equal(opts.secure, true)
    assert.equal(opts.sameSite, 'lax')
    assert.equal(opts.partitioned, undefined)
  })

  it('parses multi-hop x-forwarded-proto headers ("https, http") accurately', () => {
    ;(process.env as Record<string, string | undefined>).NODE_ENV = 'production'
    delete process.env.APP_URL

    const req = new Request('http://10.0.0.12:3000/api/auth/signin', {
      method: 'POST',
      headers: {
        host: 'dermaspaceng.com',
        'x-forwarded-proto': 'https, http',
        'x-forwarded-host': 'dermaspaceng.com',
      },
    })

    assert.equal(isSecureContext(req), true)
    const opts = getAuthCookieOptions({}, req)
    assert.equal(opts.secure, true)
    assert.equal(opts.sameSite, 'lax')
  })

  it('drops Secure flag on plain HTTP localhost / LAN even under production build with HTTPS NEXT_PUBLIC_APP_URL', () => {
    ;(process.env as Record<string, string | undefined>).NODE_ENV = 'production'
    process.env.NEXT_PUBLIC_APP_URL = 'https://dermaspaceng.com'
    process.env.APP_URL = 'https://preview.example.com'

    const localhostReq = new Request('http://localhost:3000/api/auth/signin', {
      method: 'POST',
      headers: {
        host: 'localhost:3000',
        origin: 'http://localhost:3000',
      },
    })
    const authOpts = getAuthCookieOptions({}, localhostReq)
    assert.equal(authOpts.secure, false)
    assert.equal(authOpts.sameSite, 'lax')
    assert.equal(authOpts.partitioned, undefined)

    const lanReq = new Request('http://192.168.1.42:3000/api/auth/me', {
      headers: {
        host: '192.168.1.42:3000',
      },
    })
    const clientOpts = getClientReadableCookieOptions({}, lanReq)
    assert.equal(clientOpts.httpOnly, false)
    assert.equal(clientOpts.secure, false)
    assert.equal(clientOpts.sameSite, 'lax')
    assert.equal(isLocalOrPrivateHostname('192.168.1.42:3000'), true)
    assert.equal(isLocalOrPrivateHostname('172.20.0.5:3000'), true)
    assert.equal(isLocalOrPrivateHostname('dermaspaceng.com'), false)
  })

  it('enables SameSite=None + Secure + Partitioned (CHIPS) in cross-origin HTTPS iframes', () => {
    ;(process.env as Record<string, string | undefined>).NODE_ENV = 'production'
    delete process.env.APP_URL

    const iframeReq = new Request('https://preview.dermaspaceng.com/api/auth/signin', {
      method: 'POST',
      headers: {
        'x-forwarded-proto': 'https',
        'sec-fetch-dest': 'iframe',
        'sec-fetch-site': 'cross-site',
      },
    })

    assert.equal(isCrossOriginIframeContext(iframeReq), true)
    const opts = getAuthCookieOptions({}, iframeReq)
    assert.equal(opts.secure, true)
    assert.equal(opts.sameSite, 'none')
    assert.equal(opts.partitioned, true)
  })

  it('uses SameSite=Lax for top-level same-origin tab even when APP_URL is configured', () => {
    ;(process.env as Record<string, string | undefined>).NODE_ENV = 'production'
    process.env.APP_URL = 'https://container.aistudio.example.com'

    const topLevelReq = new Request('https://container.aistudio.example.com/api/auth/me', {
      headers: {
        'x-forwarded-proto': 'https',
        'sec-fetch-site': 'same-origin',
        'sec-fetch-dest': 'empty',
      },
    })

    assert.equal(isCrossOriginIframeContext(topLevelReq), false)
    const opts = getAuthCookieOptions({}, topLevelReq)
    assert.equal(opts.sameSite, 'lax')
    assert.equal(opts.partitioned, undefined)
  })
})

describe('TOTP backup code helpers', () => {
  it('parses JSON strings, native arrays, and handles malformed values safely', () => {
    assert.deepEqual(parseBackupCodesList('["abc","def"]'), ['abc', 'def'])
    assert.deepEqual(parseBackupCodesList(['abc', 'def']), ['abc', 'def'])
    assert.deepEqual(parseBackupCodesList(null), [])
    assert.deepEqual(parseBackupCodesList('{not-an-array}'), [])
    assert.deepEqual(parseBackupCodesList('invalid-json'), [])
  })

  it('normalizes and hashes 8-char backup codes identically regardless of case or hyphens', () => {
    assert.equal(normalizeBackupCodeInput(' a1b2-c3d4 '), 'A1B2C3D4')
    assert.equal(hashBackupCode('A1B2-C3D4'), hashBackupCode('a1b2c3d4'))
    assert.equal(hashBackupCode('A1B2-C3D4'), hashBackupCode(' a1b2 - c3d4 '))
  })
})
