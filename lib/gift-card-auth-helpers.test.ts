import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  resolveGiftCardAuthViewState,
  formatGiftCardSenderName,
  sanitizeGiftCardReturnPath,
  buildGiftCardAuthHref,
} from './gift-card-auth-helpers'

describe('resolveGiftCardAuthViewState', () => {
  it('hides sign-in notice while auth is still hydrating', () => {
    assert.deepEqual(
      resolveGiftCardAuthViewState({ user: null, isLoading: true }),
      { isAuthenticated: false, showSignInNotice: false, lockCheckout: true },
    )
  })

  it('shows sign-in notice and locks checkout when guest auth finishes loading', () => {
    assert.deepEqual(
      resolveGiftCardAuthViewState({ user: null, isLoading: false }),
      { isAuthenticated: false, showSignInNotice: true, lockCheckout: true },
    )
  })

  it('unlocks checkout and hides sign-in notice as soon as user is present', () => {
    assert.deepEqual(
      resolveGiftCardAuthViewState({
        user: { firstName: 'Ada', lastName: 'Obi' },
        isLoading: false,
      }),
      { isAuthenticated: true, showSignInNotice: false, lockCheckout: false },
    )
  })
})

describe('formatGiftCardSenderName', () => {
  it('supports both camelCase and snake_case user name fields', () => {
    assert.equal(formatGiftCardSenderName({ firstName: 'Ada', lastName: 'Obi' }), 'Ada Obi')
    assert.equal(formatGiftCardSenderName({ first_name: 'Tunde', last_name: 'Bello' }), 'Tunde Bello')
    assert.equal(formatGiftCardSenderName(null), '')
  })
})

describe('buildGiftCardAuthHref', () => {
  it('preserves safe internal return paths and rejects open redirects', () => {
    assert.equal(buildGiftCardAuthHref('signin', '/gift-cards'), '/signin?redirect=%2Fgift-cards')
    assert.equal(buildGiftCardAuthHref('signup', '/gift-cards'), '/signup?redirect=%2Fgift-cards')
    assert.equal(sanitizeGiftCardReturnPath('https://evil.test'), '/gift-cards')
    assert.equal(sanitizeGiftCardReturnPath('//evil.test'), '/gift-cards')
  })
})
