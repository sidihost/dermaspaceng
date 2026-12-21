'use client'

import Link from 'next/link'
import Image from 'next/image'
import {
  Crown,
  Wallet,
  Receipt,
  Star,
  Percent,
  Calendar,
  ChevronRight,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { getMembershipPlan, formatGlowPoints } from '@/lib/membership-plans'

/*
 * Subscribed-member dashboard card: shown on /dashboard for any user
 * with an active Silver / Gold / Platinum membership.
 *
 * Strict Dermaspace visual language:
 *   - Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB),
 *     flat white surfaces, 1px hairline borders.
 *   - ZERO gradients, ZERO shadows, ZERO Sparkles or Zap icons.
 *
 * Layout (2026-12 redesign):
 *   - Header: tier chip, member name in Playfair, "Member since", avatar.
 *   - Headline figure: wallet balance (Platinum) with a flat progress
 *     rail of balance against funded amount; site tiers (Silver, Gold)
 *     headline their Glow Points instead and never imply wallet money.
 *   - Benefit tiles: Glow Points, credit redeemed, treatment discount
 *     and renewal date, two per row on a hairline grid.
 *   - Renewal CTAs only when the membership is expiring or has lapsed.
 * Amounts arrive as whole naira from /api/auth/me (unchanged).
 */

export type MembershipBlock = {
  tier: string | null
  status: string | null
  startedAt: string | null
  expiresAt: string | null
  fundedAmount: number
  balance: number
  /** Current Glow Points balance — loyalty reward earned through
   *  the membership. Shown as the headline benefit on the card so
   *  members can see what their tier has unlocked at a glance. */
  glowPoints: number
}

interface MembershipCardProps {
  membership: MembershipBlock | null | undefined
  /** Customer first name — drives the headline and the avatar
   *  initial fallback. */
  firstName?: string | null
  /** Customer last name — combined with firstName for the full
   *  display name. Optional; omit for a first-name-only render. */
  lastName?: string | null
  /** Optional R2 avatar URL. When present we render it as a real
   *  <Image>; otherwise we fall back to the first-name initial in a
   *  brand-purple circle. */
  avatarUrl?: string | null
}

// Naira formatter — wallet balances are always NGN, no kobo.
function formatNaira(amount: number): string {
  if (!Number.isFinite(amount)) return '₦0'
  return `₦${Math.round(amount).toLocaleString('en-NG')}`
}

// Days remaining on the subscription — positive while active,
// 0 on expiry day, negative once lapsed. The card uses this for
// both the "Days remaining" row and the expiring-soon CTA.
function daysUntil(iso: string | null): number | null {
  if (!iso) return null
  const ms = new Date(iso).getTime() - Date.now()
  if (Number.isNaN(ms)) return null
  return Math.ceil(ms / (1000 * 60 * 60 * 24))
}

// "Member since Mar 2024" — short and friendly. en-NG keeps the
// ordering consistent with the rest of the product.
function formatMemberSince(iso: string | null): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString('en-NG', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    })
  } catch {
    return '—'
  }
}

// Full renewal date for the "Renews on" line in the footer.
function formatExpiry(iso: string | null): string {
  if (!iso) return '—'
  try {
    return new Date(iso).toLocaleDateString('en-NG', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    })
  } catch {
    return '—'
  }
}

// Benefit tile: label, value and an optional sublabel. Rendered on a
// two-column hairline grid so four benefits read at a glance.
function BenefitTile({
  icon: Icon,
  label,
  value,
  sublabel,
  className,
}: {
  icon: typeof Wallet
  label: string
  value: string
  sublabel?: string
  className?: string
}) {
  return (
    <div className={cn('min-w-0 bg-white p-3.5 lg:p-4', className)}>
      <p className="flex items-center gap-1.5 text-[11px] font-medium text-gray-500">
        <Icon className="w-3.5 h-3.5 text-[#7B2D8E]" aria-hidden="true" />
        {label}
      </p>
      <p className="mt-1.5 text-[15px] lg:text-base font-semibold text-gray-900 tabular-nums leading-tight truncate">
        {value}
      </p>
      {sublabel && (
        <p className="text-[11px] text-gray-500 leading-snug mt-0.5">{sublabel}</p>
      )}
    </div>
  )
}

export function MembershipCard({
  membership,
  firstName,
  lastName,
  avatarUrl,
}: MembershipCardProps) {
  // Non-members get nothing here: the dashboard summary strip already
  // shows them a "Standard / Upgrade" cell.
  if (!membership || !membership.tier) return null

  const plan = getMembershipPlan(membership.tier)
  const tierLabel = plan ? plan.name.toUpperCase() : 'MEMBER'
  const isActive = membership.status === 'active'
  const isExpired =
    membership.status === 'expired' || membership.status === 'cancelled'
  const daysLeft = daysUntil(membership.expiresAt)
  // 30-day window matches the renewal email cadence.
  const expiringSoon =
    isActive && daysLeft !== null && daysLeft <= 30 && daysLeft >= 0

  const spent = Math.max(0, membership.fundedAmount - membership.balance)
  const treatmentDiscount = plan?.treatmentDiscountPct ?? 0
  const isSiteTier = plan?.siteWideOnly ?? false
  const balancePct =
    membership.fundedAmount > 0
      ? Math.min(100, Math.max(0, (membership.balance / membership.fundedAmount) * 100))
      : 0

  const displayName =
    [firstName, lastName].filter(Boolean).join(' ').trim() || 'Member'
  const initial = (firstName || 'M').slice(0, 1).toUpperCase()

  const renewalSub =
    isActive && daysLeft !== null
      ? daysLeft > 0
        ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} remaining`
        : 'Expires today'
      : isExpired
        ? 'Reactivate to restore benefits'
        : undefined

  // Benefit tiles in display order; an odd last tile spans the row.
  const tiles: Array<{ icon: typeof Wallet; label: string; value: string; sublabel?: string }> = [
    ...(!isSiteTier
      ? [
          { icon: Star, label: 'Glow Points', value: formatGlowPoints(membership.glowPoints), sublabel: 'Unlocks features' },
          { icon: Receipt, label: 'Credit redeemed', value: formatNaira(spent), sublabel: 'On bookings & treatments' },
        ]
      : []),
    ...(treatmentDiscount > 0
      ? [{ icon: Percent, label: 'Treatment discount', value: `${treatmentDiscount}%`, sublabel: 'Auto-applied at the spa' }]
      : []),
    {
      icon: Calendar,
      label: isExpired ? 'Expired on' : 'Renews on',
      value: formatExpiry(membership.expiresAt),
      sublabel: renewalSub,
    },
  ]

  return (
    <section
      aria-label={`${plan?.name ?? 'Membership'} membership`}
      className="h-full flex flex-col rounded-2xl border border-gray-100 bg-white overflow-hidden"
    >
      {/* Header */}
      <div className="p-4 lg:p-5 flex items-center gap-3.5">
        <div className="w-12 h-12 rounded-2xl bg-[#7B2D8E] flex items-center justify-center text-white font-semibold text-lg flex-shrink-0 overflow-hidden">
          {avatarUrl ? (
            <Image
              src={avatarUrl}
              alt={displayName}
              width={48}
              height={48}
              className="w-full h-full object-cover"
            />
          ) : (
            <span aria-hidden="true">{initial}</span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="font-serif text-lg font-semibold text-gray-900 leading-tight truncate">
            {displayName}
          </h3>
          {membership.startedAt && (
            <p className="text-[11.5px] text-gray-500 mt-0.5 truncate">
              Member since {formatMemberSince(membership.startedAt)}
            </p>
          )}
        </div>
        <span className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full border border-[#7B2D8E]/20 bg-[#FAF6FB] text-[#7B2D8E] text-[10.5px] font-bold tracking-[0.14em] flex-shrink-0">
          <Crown className="w-3.5 h-3.5" aria-hidden="true" />
          {tierLabel}
        </span>
      </div>

      {/* Headline figure on soft lilac */}
      <div className="mx-4 lg:mx-5 rounded-2xl border border-[#7B2D8E]/10 bg-[#FAF6FB] p-4 lg:p-5">
        {!isSiteTier ? (
          <>
            <div className="flex items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7B2D8E]">
                  Wallet balance
                </p>
                <p className="mt-1 font-serif text-[32px] lg:text-[40px] leading-none font-semibold text-gray-900 tabular-nums truncate">
                  {formatNaira(membership.balance)}
                </p>
              </div>
              <Link
                href="/dashboard/wallet"
                className="group inline-flex items-center gap-1 h-9 px-3.5 rounded-xl bg-[#7B2D8E] text-white text-[12.5px] font-semibold hover:bg-[#5A1D6A] transition-colors flex-shrink-0"
              >
                <Wallet className="w-3.5 h-3.5" aria-hidden="true" />
                Wallet
              </Link>
            </div>
            <div
              className="mt-4 h-1.5 rounded-full bg-[#7B2D8E]/10 overflow-hidden"
              role="progressbar"
              aria-label="Wallet balance remaining"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={Math.round(balancePct)}
            >
              <div
                className="h-full rounded-full bg-[#7B2D8E] motion-safe:transition-[width] motion-safe:duration-700"
                style={{ width: `${balancePct}%` }}
              />
            </div>
            <p className="mt-2 flex justify-between text-[11.5px] text-gray-500 tabular-nums">
              <span>{Math.round(balancePct)}% left</span>
              <span>of {formatNaira(membership.fundedAmount)} funded</span>
            </p>
          </>
        ) : (
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7B2D8E]">
                Glow Points
              </p>
              <p className="mt-1 font-serif text-[32px] lg:text-[40px] leading-none font-semibold text-gray-900 tabular-nums truncate">
                {formatGlowPoints(membership.glowPoints)}
              </p>
              <p className="mt-2 text-[11.5px] text-gray-500">Unlocks features across Dermaspace</p>
            </div>
          </div>
        )}
      </div>

      {/* Benefits enjoyed so far */}
      <div className="px-4 lg:px-5 pt-4 pb-4 flex-1">
        <h4 className="text-[11px] font-semibold text-gray-500 uppercase tracking-[0.14em] mb-2.5">
          Benefits enjoyed so far
        </h4>
        <div className="grid grid-cols-2 gap-px rounded-xl border border-gray-100 bg-gray-100 overflow-hidden">
          {tiles.map((tile, i) => (
            <BenefitTile
              key={tile.label}
              {...tile}
              className={tiles.length % 2 === 1 && i === tiles.length - 1 ? 'col-span-2' : undefined}
            />
          ))}
        </div>
      </div>

      {/* Footer: renewal CTAs only when they matter, wallet link always. */}
      <div className="px-4 lg:px-5 py-3 border-t border-gray-100 flex items-center gap-2">
        {expiringSoon && (
          <Link
            href="/membership"
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#7B2D8E] text-white text-[12.5px] font-semibold hover:bg-[#5A1D6A] transition-colors"
          >
            Renew membership
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        )}
        {isExpired && (
          <Link
            href="/membership"
            className="inline-flex items-center gap-1 h-8 px-3 rounded-lg bg-[#7B2D8E] text-white text-[12.5px] font-semibold hover:bg-[#5A1D6A] transition-colors"
          >
            Reactivate {plan?.name ?? 'membership'}
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        )}
        <Link
          href="/dashboard/transactions"
          className="text-[12px] font-medium text-gray-500 hover:text-[#7B2D8E] transition-colors"
        >
          Transactions
        </Link>
        <Link
          href="/dashboard/wallet"
          className="group ml-auto inline-flex items-center gap-0.5 text-[12px] font-semibold text-[#7B2D8E] hover:text-[#5A1D6A]"
        >
          View wallet
          <ChevronRight className="w-3.5 h-3.5 motion-safe:transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>
    </section>
  )
}
