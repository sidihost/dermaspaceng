import {
  MEMBERSHIP_PLANS,
  formatGlowPoints,
  formatNgn,
} from './membership-plans'

/** JSON-safe membership facts returned by the assistant's getPackages tool. */
export function getChatMemberships() {
  return MEMBERSHIP_PLANS.map((plan) => ({
    name: `${plan.name} Membership`,
    price: `${formatNgn(plan.price)}/year`,
    validity: `${plan.validityMonths} months`,
    glowPointsOnSignup: formatGlowPoints(plan.glowPointsOnSignup),
    tagline: plan.tagline,
    siteWideOnly: plan.siteWideOnly,
    benefits: plan.perks,
  }))
}
