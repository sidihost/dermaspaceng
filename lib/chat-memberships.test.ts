import test from 'node:test'
import assert from 'node:assert/strict'
import { getChatMemberships } from './chat-memberships'
import {
  MEMBERSHIP_PLANS,
  formatGlowPoints,
  formatNgn,
} from './membership-plans'

test('assistant membership benefits survive JSON serialization for every plan', () => {
  // Tool results cross the model boundary as JSON. Undefined fields disappear,
  // which previously removed all benefits from the getPackages result.
  const serialized: ReturnType<typeof getChatMemberships> =
    JSON.parse(JSON.stringify(getChatMemberships()))

  assert.equal(serialized.length, MEMBERSHIP_PLANS.length)
  for (const [index, plan] of MEMBERSHIP_PLANS.entries()) {
    assert.ok(plan.perks.length > 0, `${plan.id} has canonical perks`)
    assert.deepEqual(serialized[index], {
      name: `${plan.name} Membership`,
      price: `${formatNgn(plan.price)}/year`,
      validity: `${plan.validityMonths} months`,
      glowPointsOnSignup: formatGlowPoints(plan.glowPointsOnSignup),
      tagline: plan.tagline,
      siteWideOnly: plan.siteWideOnly,
      benefits: plan.perks,
    })
  }
})
