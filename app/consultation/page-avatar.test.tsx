import test from 'node:test'
import assert from 'node:assert/strict'
import React from 'react'
import * as jsx from 'react/jsx-runtime'
import { renderToStaticMarkup } from 'react-dom/server'
import * as icons from 'lucide-react'
import { load } from '../../tests/helpers/route-module'
import { UserAvatar } from '../../components/shared/user-avatar'
import { formatAccountSubtitle } from '../../lib/auth-onboarding'

;(globalThis as { React?: typeof React }).React = React

const customer = {
  id: 'fixture-customer',
  firstName: 'Demo',
  lastName: 'Customer',
  email: 'demo@example.test',
}

function renderBookingIdentity(avatarUrl?: string | null, signedIn = true) {
  let stateIndex = 0
  const { default: Page } = load('app/consultation/page.tsx', {
    'react/jsx-runtime': jsx,
    react: {
      ...React,
      useState(initial: unknown) {
        // Hydrated user is the tenth state; all remaining page hooks run normally.
        const value = stateIndex++ === 9 && signedIn
          ? { ...customer, avatarUrl }
          : initial
        return React.useState(value)
      },
    },
    'next/navigation': { useRouter: () => ({ push() {} }) },
    'next/link': { default: 'a' },
    '@/components/layout/header': { default: () => null },
    '@/components/layout/footer': { default: () => null },
    'lucide-react': icons,
    '@/components/shared/hcaptcha': { default: () => null },
    '@/components/shared/user-avatar': { UserAvatar },
    '@/components/membership/membership-ornaments': {
      latticePattern: () => ({}), Rosette: () => null, scallopEdge: () => ({}),
    },
    '@/lib/location-pref': { resolvePreferredLocationId: () => null },
    '@/lib/consultation-mode': { resolveSignedInConsultationIdentity: () => customer },
    '@/lib/auth-onboarding': { formatAccountSubtitle },
  })
  return renderToStaticMarkup(<Page />)
}

test('Booking as renders the signed-in photo inside the existing 32px circle', () => {
  const html = renderBookingIdentity('https://images.example.test/customer.jpg')
  assert.match(html, /Booking as/)
  assert.match(html, /src="https:\/\/images\.example\.test\/customer\.jpg"/)
  assert.match(html, /h-8 w-8[^"]*overflow-hidden rounded-full/)
  assert.match(html, /Demo<!-- --> Customer|Demo Customer/)
})

test('Booking as uses the usual customer initials without a photo', () => {
  for (const avatar of [undefined, null, '   ']) {
    const html = renderBookingIdentity(avatar)
    assert.match(html, />DC<\/span>/)
    assert.doesNotMatch(html, /lucide-user/)
  }
})

test('Booking as preserves locally selected avatars through the shared renderer', () => {
  const html = renderBookingIdentity('/avatars/f1.jpg')
  assert.match(html, /%2Favatars%2Ff1\.jpg/)
  assert.match(html, /width="64" height="64"/)
})

test('guests still have no Booking as card', () => {
  assert.doesNotMatch(renderBookingIdentity(null, false), /Booking as/)
})
