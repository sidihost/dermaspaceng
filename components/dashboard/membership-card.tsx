'use client'

import Link from 'next/link'
import { ArrowUpRight, ChevronRight, Wallet } from 'lucide-react'
import { cn } from '@/lib/utils'
import { getMembershipPlan, formatGlowPoints } from '@/lib/membership-plans'
import { DermaspaceLineMark } from '@/components/dashboard/dermaspace-line-mark'

/*
 * Subscribed-member dashboard panel: shown on /dashboard for any user
 * with an active Silver / Gold / Platinum membership.
 *
 * Strict Dermaspace visual language:
 *   - Brand purple (#7B2D8E), deep plum (#5A1D6A), soft lilac (#FAF6FB),
 *     flat white surfaces, 1px hairline borders.
 *   - ZERO gradients, ZERO shadows, ZERO Sparkles or Zap icons.
 *   - Tier and status as plain text, no chips or pills.
 *
 * Layout (2026-12 redesign, v2):
 *   - The member card: a flat deep plum card in bank-card proportions
 *     with the Dermaspace moon and butterfly engraved in 1px line art,
 *     the tier in Playfair, the member's name, "since" and "valid thru".
 *   - The ledger beside it: wallet balance set large in Playfair with a
 *     flat rail (balance against funded), then Glow Points, credit
 *     redeemed, treatment discount and renewal on a hairline grid.
 *     Site tiers (Silver, Gold) headline Glow Points instead and never
 *     imply wallet money.
 *   - Renewal actions only when the membership is expiring or lapsed.
 * Amounts arrive as whole naira from /api/auth/me (unchanged).
 */

export type MembershipBlock = {
  tier: string | null
  status: string | null
  startedAt: string | null
  expiresAt: string | null
  fundedAmount: number
  balance: number
  /** Current Glow Points balance: loyalty reward earned through
   *  the membership. */
  glowPoints: number
}

interface MembershipCardProps {
  membership: MembershipBlock | null | undefined
  /** Customer first name, printed on the member card. */
  firstName?: string | null
  /** Customer last name, combined with firstName on the card. */
  lastName?: string | null
  /** Kept for API compatibility with earlier callers; the card now
   *  carries the name instead of a photo (the hero shows the avatar). */
  avatarUrl?: string | null
}

// Naira, whole amounts only.
function formatNaira(amount: number): string {
  if (!Number.isFinite(amount)) return '₦0'
  return `₦${Math.round(amount).toLocaleString('en-NG')}`
}

// Large Playfair figure with a smaller, raised naira sign.
function NairaFigure({ amount, className }: { amount: number; className?: string }) {
  const value = Number.isFinite(amount) ? Math.round(amount).toLocaleString('en-NG') : '0'
  return (
    <span className={cn('lining-nums tabular-nums', className)}>
      <span className="mr-1 align-[0.42em] text-[0.5em] font-medium text-[#7B2D8E]">₦</span>
      {value}
    </span>
  )
}

// Days remaining on the subscription: positive while active,
// 0 on expiry day, negative once lapsed.
function daysUntil(iso: string | null): number | null {
  if (!iso) return null
  const ms = new Date(iso).getTime() - Date.now()
  if (Number.isNaN(ms)) return null
  return Math.ceil(ms / (1000 * 60 * 60 * 24))
}

function formatDate(iso: string | null, opts: Intl.DateTimeFormatOptions): string {
  if (!iso) return '—'
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-NG', { timeZone: 'Africa/Lagos', ...opts })
}

// "05/27", printed on the card like a bank card's expiry.
function formatValidThru(iso: string | null): string | null {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    month: '2-digit',
    year: '2-digit',
  }).formatToParts(d)
  const mm = parts.find((p) => p.type === 'month')?.value
  const yy = parts.find((p) => p.type === 'year')?.value
  return mm && yy ? `${mm}/${yy}` : null
}

export function MembershipCard({
  membership,
  firstName,
  lastName,
}: MembershipCardProps) {
  // Non-members get nothing here: the dashboard hero shows them a
  // "Standard / Upgrade" summary instead.
  if (!membership || !membership.tier) return null

  const plan = getMembershipPlan(membership.tier)
  const tierName = plan?.name ?? membership.tier.charAt(0).toUpperCase() + membership.tier.slice(1)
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
  const validThru = formatValidThru(membership.expiresAt)

  const renewalSub =
    isActive && daysLeft !== null
      ? daysLeft > 0
        ? `${daysLeft} day${daysLeft === 1 ? '' : 's'} left`
        : 'Expires today'
      : isExpired
        ? 'Reactivate to restore benefits'
        : undefined

  // Ledger cells in display order.
  const cells: Array<{ label: string; value: React.ReactNode; sub?: string }> = [
    ...(!isSiteTier
      ? [
          { label: 'Glow Points', value: Math.max(0, Math.round(membership.glowPoints)).toLocaleString('en-NG'), sub: 'Unlocks features' },
          { label: 'Credit redeemed', value: formatNaira(spent), sub: 'On bookings' },
        ]
      : []),
    ...(treatmentDiscount > 0
      ? [{ label: 'Treatment discount', value: `${treatmentDiscount}%`, sub: 'Applied at the spa' }]
      : []),
    {
      label: isExpired ? 'Expired on' : 'Renews on',
      value: formatDate(membership.expiresAt, { day: 'numeric', month: 'short', year: 'numeric' }),
      sub: renewalSub,
    },
  ]

  return (
    <section
      aria-label={`${tierName} membership`}
    >
      <div className="grid gap-3 lg:gap-4 lg:grid-cols-[minmax(0,400px)_minmax(0,1fr)]">
        {/* The member card */}
        <div
          className="group relative isolate aspect-[1.586/1] lg:aspect-auto lg:min-h-[260px] w-full overflow-hidden rounded-[22px] border border-[#5A1D6A] bg-[#5A1D6A] text-white motion-safe:animate-in motion-safe:fade-in motion-safe:zoom-in-95 motion-safe:duration-700 motion-safe:fill-mode-both"
        >
          {/* Engraved moon and butterfly */}
          <DermaspaceLineMark className="pointer-events-none absolute -right-[6%] -bottom-[16%] h-[100%] w-auto text-white/[0.22] motion-safe:transition-transform motion-safe:duration-[1200ms] motion-safe:ease-out group-hover:-translate-x-1 group-hover:-translate-y-1" />
          {/* Fine inner frame, like a printed card border */}
          <div className="pointer-events-none absolute inset-2.5 rounded-[15px] border border-white/10" aria-hidden="true" />

          <div className="relative flex h-full flex-col justify-between p-5 sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <p className="text-[11px] font-medium uppercase tracking-[0.32em] text-white/70">
                Dermaspace
              </p>
              <p className="text-[11px] font-medium text-white/60">Member</p>
            </div>

            <div>
              <p className="font-serif text-[34px] sm:text-[40px] font-semibold leading-none tracking-tight">
                {tierName}
              </p>
              <p className="mt-2 text-[12px] text-white/60">
                {isExpired ? 'Membership lapsed' : isActive ? 'Active membership' : 'Membership'}
              </p>
            </div>

            <div className="flex items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="truncate text-[13px] font-medium uppercase tracking-[0.14em]">
                  {displayName}
                </p>
                {membership.startedAt && (
                  <p className="mt-1 text-[11px] text-white/55">
                    Since {formatDate(membership.startedAt, { month: 'long', year: 'numeric' })}
                  </p>
                )}
              </div>
              {validThru && (
                <div className="shrink-0 text-right">
                  <p className="text-[9px] font-medium uppercase tracking-[0.2em] text-white/50">
                    {isExpired ? 'Expired' : 'Valid thru'}
                  </p>
                  <p className="mt-0.5 text-[13px] font-medium tabular-nums">{validThru}</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* The ledger */}
        <div className="flex min-w-0 flex-col rounded-[22px] border border-[#7B2D8E]/10 bg-white p-5 sm:p-6 lg:px-7">
          {!isSiteTier ? (
            <div>
              <div className="flex items-start justify-between gap-3">
                <p className="text-[12.5px] font-medium text-gray-500">Wallet balance</p>
                <Link
                  href="/dashboard/wallet"
                  className="group/link inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#7B2D8E] hover:text-[#5A1D6A]"
                >
                  <Wallet className="h-3.5 w-3.5" aria-hidden="true" />
                  Wallet
                  <ArrowUpRight className="h-3.5 w-3.5 motion-safe:transition-transform group-hover/link:-translate-y-0.5 group-hover/link:translate-x-0.5" aria-hidden="true" />
                </Link>
              </div>
              <p className="mt-1.5 font-serif text-[44px] sm:text-[52px] font-semibold leading-none tracking-tight text-gray-900 lining-nums">
                <NairaFigure amount={membership.balance} />
              </p>
              <div
                className="mt-5 h-1 overflow-hidden rounded-full bg-[#7B2D8E]/10"
                role="progressbar"
                aria-label="Wallet balance remaining"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.round(balancePct)}
              >
                <div
                  className="h-full origin-left rounded-full bg-[#7B2D8E] motion-safe:animate-in motion-safe:slide-in-from-left-full motion-safe:duration-1000 motion-safe:ease-out motion-safe:fill-mode-both"
                  style={{ width: `${balancePct}%` }}
                />
              </div>
              <p className="mt-2 flex justify-between gap-3 text-[12px] text-gray-500 tabular-nums">
                <span>{Math.round(balancePct)}% remaining</span>
                <span>of {formatNaira(membership.fundedAmount)} funded</span>
              </p>
            </div>
          ) : (
            <div>
              <p className="text-[12.5px] font-medium text-gray-500">Glow Points</p>
              <p className="mt-1.5 font-serif text-[44px] sm:text-[52px] font-semibold leading-none tracking-tight text-gray-900 lining-nums tabular-nums">
                {Math.max(0, Math.round(membership.glowPoints)).toLocaleString('en-NG')}
              </p>
              <p className="mt-3 text-[12px] text-gray-500">
                {formatGlowPoints(membership.glowPoints)}, unlocking features across Dermaspace
              </p>
            </div>
          )}

          <dl
            className={cn(
              'mt-6 grid grid-cols-2 gap-y-5 border-t border-[#7B2D8E]/10 pt-5',
              cells.length >= 4 ? 'sm:grid-cols-4' : cells.length === 3 ? 'sm:grid-cols-3' : '',
            )}
          >
            {cells.map((cell, i) => (
              <div
                key={cell.label}
                className={cn(
                  'min-w-0 pr-3',
                  i > 0 && 'sm:border-l sm:border-[#7B2D8E]/10 sm:pl-4',
                  i % 2 === 1 && 'border-l border-[#7B2D8E]/10 pl-4',
                )}
              >
                <dt className="text-[11.5px] text-gray-500">{cell.label}</dt>
                <dd className="mt-1 font-serif text-[20px] font-semibold leading-tight text-gray-900 lining-nums tabular-nums truncate">
                  {cell.value}
                </dd>
                {cell.sub && <dd className="mt-0.5 text-[11.5px] text-gray-400 truncate">{cell.sub}</dd>}
              </div>
            ))}
          </dl>

          <div className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-2 pt-5">
            {expiringSoon && (
              <Link
                href="/membership"
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#7B2D8E] px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#5A1D6A]"
              >
                Renew membership
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
            {isExpired && (
              <Link
                href="/membership"
                className="inline-flex h-9 items-center gap-1 rounded-xl bg-[#7B2D8E] px-3.5 text-[12.5px] font-semibold text-white transition-colors hover:bg-[#5A1D6A]"
              >
                Reactivate {plan?.name ?? 'membership'}
                <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
            <Link
              href="/dashboard/transactions"
              className="text-[12.5px] font-medium text-gray-500 transition-colors hover:text-[#7B2D8E]"
            >
              Transactions
            </Link>
            <Link
              href="/membership"
              className="text-[12.5px] font-medium text-gray-500 transition-colors hover:text-[#7B2D8E]"
            >
              Membership benefits
            </Link>
            <Link
              href="/dashboard/wallet"
              className="group/link ml-auto inline-flex items-center gap-0.5 text-[12.5px] font-semibold text-[#7B2D8E] hover:text-[#5A1D6A]"
            >
              View wallet
              <ChevronRight className="h-3.5 w-3.5 motion-safe:transition-transform group-hover/link:translate-x-0.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
