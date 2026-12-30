'use client'

/**
 * The seven recap cards and the finish card. Each one is a flat illustrated
 * poster that fills the stage; the artwork gives way first on short screens so
 * the words and buttons always fit.
 */

import Image from 'next/image'
import { motion } from 'framer-motion'
import {
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Download,
  Gift,
  Heart,
  MapPin,
  RotateCcw,
  Share2,
  Snowflake,
} from 'lucide-react'
import {
  DermaspaceEmblem,
  DermaspaceWordmark,
} from '@/components/shared/dermaspace-emblem'
import {
  formatLongDate,
  formatNairaCompact,
  type RecapPayload,
  type SlideSpec,
} from '@/lib/birthday'
import type { CelebrationOccasion, OccasionThemeCopy } from '@/lib/celebrations'
import type { RecapPhotos } from '@/lib/recap-photos'
import {
  SHARE_CARD_SITE,
  getShareCardColors,
  getShareCardContent,
} from '@/lib/recap-share-card'
import { DaysArt, OccasionScene, PhotoDressing, VisitsArt } from './art'
import type { ShareStatus } from './use-recap-share'

const PRIMARY_BUTTON =
  'flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-sm font-semibold transition-colors active:scale-[0.98]'
const ON_DARK = 'bg-white text-[#7B2D8E] hover:bg-[#F5ECFA]'

function OccasionIcon({
  occasion,
  isBirthdayToday = false,
  className,
}: {
  occasion: CelebrationOccasion
  isBirthdayToday?: boolean
  className: string
}) {
  const Icon =
    occasion === 'christmas'
      ? Snowflake
      : occasion === 'new-year'
        ? Clock
        : isBirthdayToday
          ? Gift
          : Heart
  return <Icon className={className} aria-hidden />
}

function OrdinalDate({ day, suffix }: { day: number; suffix: string }) {
  return (
    <>
      {day}
      <sup className="ml-px text-[0.55em]">{suffix}</sup>
    </>
  )
}

function ShareLabel({ status, label }: { status: ShareStatus; label: string }) {
  if (status === 'idle' || status === 'preparing') {
    return (
      <>
        <Share2 className="h-4 w-4" aria-hidden />
        <span className="truncate">{status === 'preparing' ? 'Getting your card ready' : label}</span>
      </>
    )
  }
  return (
    <>
      {status === 'saved' ? (
        <Download className="h-4 w-4" aria-hidden />
      ) : (
        <Check className="h-4 w-4" aria-hidden />
      )}
      {status === 'saved' ? 'Picture saved' : status === 'copied' ? 'Copied to clipboard' : 'Shared'}
    </>
  )
}

// ----- 1. Intro: an arched poster of the occasion -----

export function SlideIntro({ firstName, theme }: { firstName: string; theme: OccasionThemeCopy }) {
  const copy = theme.intro
  const light = theme.occasion === 'christmas'

  return (
    <div
      className={`relative flex h-full flex-col overflow-hidden rounded-b-[28px] rounded-t-[180px] border-2 sm:rounded-t-[200px] [@media(max-height:500px)]:flex-row [@media(max-height:500px)]:items-center [@media(max-height:500px)]:rounded-[28px] ${
        light ? 'border-white bg-white text-[#3E104B]' : 'border-[#E9D5FF] bg-[#3E104B] text-white'
      }`}
    >
      <div className="relative min-h-0 flex-1 [@media(max-height:500px)]:self-stretch">
        <OccasionScene occasion={theme.occasion} className="absolute inset-0 h-full w-full" />
      </div>

      <div className="relative px-5 pb-5 text-center sm:px-6 sm:pb-6 [@media(max-height:500px)]:w-1/2 [@media(max-height:500px)]:pb-0">
        <div
          className={`mx-auto -mt-6 [@media(max-height:500px)]:hidden grid h-12 w-12 place-items-center rounded-full border-2 bg-white text-[#7B2D8E] ${
            light ? 'border-[#7B2D8E]' : 'border-[#3E104B]'
          }`}
        >
          <DermaspaceEmblem className="h-6 w-6" />
        </div>

        <p
          className={`mt-3 text-[10.5px] font-semibold uppercase tracking-[0.22em] ${
            light ? 'text-[#7B2D8E]' : 'text-[#E9D5FF]'
          }`}
        >
          {copy.eyebrow}
        </p>
        <h1
          className={`font-serif mt-1 text-balance font-bold leading-[1.05] tracking-tight [overflow-wrap:anywhere] ${
            firstName.length > 10 ? 'text-3xl sm:text-4xl [@media(max-height:500px)]:text-2xl' : 'text-4xl sm:text-5xl'
          }`}
        >
          Hi {firstName}!
        </h1>

        {copy.dateText && (
          <div
            className={`mt-4 w-full rounded-2xl px-4 py-3 ${
              light ? 'bg-[#5A1D6A] text-white' : 'bg-white text-[#1a0d1f]'
            }`}
          >
            <p
              className={`text-[10.5px] font-bold uppercase tracking-[0.2em] ${
                light ? 'text-[#E9D5FF]' : 'text-[#7B2D8E]'
              }`}
            >
              {copy.cardLabel}
            </p>
            <p className="font-serif mt-0.5 text-xl font-bold leading-tight lining-nums sm:text-2xl">
              {copy.dateText.month}{' '}
              <OrdinalDate day={copy.dateText.day} suffix={copy.dateText.suffix} />
              {copy.dateText.year ? `, ${copy.dateText.year}` : ''}
            </p>
          </div>
        )}

        <p
          className={`mt-3.5 text-[10.5px] font-medium uppercase tracking-[0.14em] [@media(max-height:600px)]:hidden ${
            light ? 'text-[#5A1D6A]' : 'text-white/80'
          }`}
        >
          {copy.subtitleLead}
          {copy.subtitleLead.endsWith('with') || copy.subtitleLead.endsWith('by') ? ' ' : ' · '}
          <span className={`font-bold ${light ? 'text-[#7B2D8E]' : 'text-white'}`}>{copy.subtitleBrand}</span>
        </p>
      </div>
    </div>
  )
}

// ----- 2. Joined: one mark for every day, around the number -----

export function SlideJoined({
  daysWithUs,
  joinedOn,
  theme,
}: {
  daysWithUs: number
  joinedOn: string | null
  theme: OccasionThemeCopy
}) {
  const date = formatLongDate(joinedOn)
  const days = daysWithUs.toLocaleString('en-NG')

  return (
    <div className="relative h-full px-2 py-2">
      <motion.div
        initial={{ rotate: 0, opacity: 0 }}
        animate={{ rotate: -3, opacity: 1 }}
        transition={{ delay: 0.08, duration: 0.35 }}
        className="absolute inset-x-1 inset-y-3 rounded-[28px] border-2 border-[#E9D5FF] bg-[#9B4DB0]"
      />
      <motion.div
        initial={{ rotate: 0, opacity: 0 }}
        animate={{ rotate: 2.5, opacity: 1 }}
        transition={{ delay: 0.12, duration: 0.35 }}
        className="absolute inset-x-1 inset-y-3 rounded-[28px] border-2 border-white bg-[#F5ECFA]"
      />

      <div className="relative flex h-full flex-col overflow-hidden rounded-[28px] border-2 border-[#E9D5FF] bg-[#3E104B] px-5 py-5 text-white sm:px-6 [@media(max-height:500px)]:py-3">
        <div className="flex items-center justify-between gap-3">
          {date ? (
            <p className="font-serif text-sm font-semibold lining-nums text-white">
              {date.monthTitle} <OrdinalDate day={date.day} suffix={date.suffix} />, {date.year}
              <span className="mx-1.5 text-[#D8B4FE]">·</span>You Joined
            </p>
          ) : (
            <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#E9D5FF]">
              {theme.joined.eyebrowFallback}
            </p>
          )}
          <DermaspaceEmblem className="h-5 w-5 shrink-0 text-white" />
        </div>

        <div className="relative -mx-3 my-2 min-h-[120px] flex-1 [@media(max-height:500px)]:min-h-0">
          <DaysArt occasion={theme.occasion} days={daysWithUs} className="absolute inset-0 h-full w-full" />
          <div className="absolute inset-0 grid place-items-center">
            <span
              className={`font-serif font-bold leading-none tracking-tight lining-nums text-white ${
                days.length > 4 ? 'text-4xl sm:text-5xl' : 'text-6xl sm:text-7xl [@media(max-height:500px)]:text-4xl'
              }`}
            >
              {days}
            </span>
          </div>
        </div>

        <div className="text-center">
          <p className="text-[11px] font-semibold uppercase leading-snug tracking-[0.16em] text-[#E9D5FF]">
            {daysWithUs === 1 ? 'Day' : 'Days'} of {theme.joined.unitHeadlineSuffix}{' '}
            <span className="font-bold text-white">Dermaspace</span>
          </p>
          <p className="mx-auto mt-2.5 max-w-[290px] [@media(max-height:500px)]:mt-1 [@media(max-height:500px)]:max-w-none text-balance text-[13px] leading-relaxed text-white/90 sm:text-sm">
            {theme.joined.description}
          </p>
        </div>
      </div>
    </div>
  )
}

// ----- 3. Stats: one candle, firework or bauble per visit -----

export function SlideStats({
  recap,
  firstName,
  theme,
}: {
  recap: RecapPayload
  firstName: string
  theme: OccasionThemeCopy
}) {
  const { totalBookings, totalSpentNaira, busiestMonth } = recap.stats

  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-[28px] border-2 border-white bg-white px-5 py-5 text-[#1a0d1f] sm:px-6 sm:py-6 [@media(max-height:500px)]:justify-center">
      <div className="flex items-center justify-between text-[10.5px] font-bold uppercase tracking-[0.18em] text-[#7B2D8E]">
        <span>{theme.stats.topLeftLabel}</span>
        <span>{theme.stats.topRightLabel}</span>
      </div>
      <h2 className="font-serif mt-1.5 text-4xl font-bold leading-[0.95] tracking-tight text-[#7B2D8E] sm:text-5xl">
        {theme.stats.headlineLine1}
        <br />
        {theme.stats.headlineLine2}
      </h2>
      <p className="mt-2 truncate text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#5A1D6A]">
        {theme.stats.ringLabel(firstName)}
      </p>

      <div className="relative -mx-2 mt-2 min-h-[110px] flex-1 [@media(max-height:500px)]:hidden">
        <VisitsArt
          occasion={theme.occasion}
          visits={totalBookings}
          className="absolute inset-0 h-full w-full"
        />
      </div>
      <p className="mt-1.5 text-center text-[11px] font-semibold tracking-wide text-[#5A1D6A]">
        <span className="hidden [@media(max-height:500px)]:inline">{totalBookings} </span>
        {totalBookings === 1 ? 'Total Booking' : 'Total Bookings'}
      </p>

      <div className="mt-3 grid grid-cols-2 divide-x divide-[#E9D5FF] rounded-2xl bg-[#F5ECFA] px-1 py-3">
        <div className="px-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#7B2D8E]">
            {theme.stats.investedLabel}
          </p>
          <p className="mt-1 text-2xl font-bold leading-none tracking-tight tabular-nums">
            ₦{formatNairaCompact(totalSpentNaira)}
          </p>
          <p className="mt-1 text-[11px] leading-tight text-gray-600">On your self-care</p>
        </div>
        <div className="px-3">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-[#7B2D8E]">
            {theme.stats.peakLabel}
          </p>
          <p className="mt-1 text-2xl font-bold leading-none tracking-tight">{busiestMonth ?? '—'}</p>
          <p className="mt-1 text-[11px] leading-tight text-gray-600">Most active month</p>
        </div>
      </div>

      <div className="mt-3.5 flex items-center justify-between [@media(max-height:600px)]:hidden">
        <DermaspaceWordmark className="text-[#7B2D8E]" emblemClassName="h-5 w-5" />
        <OccasionIcon occasion={theme.occasion} className="h-4 w-4 text-[#7B2D8E]" />
      </div>
    </div>
  )
}

// ----- 4. Favourite treatment: a real photo in the spa arch -----

export function SlideTreatment({
  name,
  count,
  photo,
  theme,
}: {
  name: string
  count: number
  photo: string
  theme: OccasionThemeCopy
}) {
  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-[28px] border-2 border-[#E9D5FF] bg-[#5A1D6A] px-5 py-5 text-center text-white sm:px-6 sm:py-6 [@media(max-height:500px)]:grid [@media(max-height:500px)]:grid-cols-2 [@media(max-height:500px)]:content-center [@media(max-height:500px)]:gap-x-4 [@media(max-height:500px)]:overflow-hidden">
      <p className="text-[10.5px] [@media(max-height:500px)]:col-start-2 font-bold uppercase tracking-[0.2em] text-[#E9D5FF]">
        {theme.treatment.eyebrow}
      </p>

      <div className="relative -mx-5 my-3 min-h-[110px] flex-1 sm:-mx-6 [@media(max-height:500px)]:col-start-1 [@media(max-height:500px)]:row-span-3 [@media(max-height:500px)]:row-start-1 [@media(max-height:500px)]:min-h-[230px]">
        <div className="absolute inset-0 flex justify-center">
          <div className="relative aspect-[4/5] h-full max-w-[78%]">
            <div className="absolute inset-0 overflow-hidden rounded-b-3xl rounded-t-[140px] border-4 border-white bg-[#3E104B]">
              <Image src={photo} alt="" fill sizes="300px" className="object-cover" draggable={false} />
            </div>
            <div className="absolute -bottom-2 -right-7 z-10 grid h-[84px] w-[84px] place-items-center rounded-full border-4 border-[#5A1D6A] bg-white text-[#7B2D8E]">
              <div>
                <p className="font-serif text-3xl font-bold leading-none tracking-tight lining-nums">{count}</p>
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#5A1D6A]">
                  {count === 1 ? 'Session' : 'Sessions'}
                </p>
              </div>
            </div>
          </div>
        </div>
        <PhotoDressing occasion={theme.occasion} className="pointer-events-none absolute inset-0 h-full w-full" />
      </div>

      <h2 className="font-serif [@media(max-height:500px)]:col-start-2 text-balance text-3xl font-bold leading-[1.08] tracking-tight [overflow-wrap:anywhere] sm:text-4xl [@media(max-height:500px)]:text-2xl">
        {name}
      </h2>
      <p className="[@media(max-height:500px)]:col-start-2 mx-auto mt-2.5 max-w-[280px] text-balance text-[13px] leading-relaxed text-white/90 sm:text-sm">
        {theme.treatment.note}
      </p>
    </div>
  )
}

// ----- 5. Branch: a club pass with the customer's own spa on it -----

export function SlideLocation({
  name,
  count,
  photo,
  theme,
}: {
  name: string
  count: number
  photo: string
  theme: OccasionThemeCopy
}) {
  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-[28px] border-2 border-white bg-white text-[#3E104B]">
      <div className="relative min-h-[110px] flex-1 overflow-hidden bg-[#5A1D6A] [@media(max-height:500px)]:min-h-[44px]">
        <Image src={photo} alt="" fill sizes="400px" className="object-cover" draggable={false} />
        <div className="absolute bottom-3 left-4 inline-flex sm:left-5 items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#5A1D6A]">
          <MapPin className="h-3.5 w-3.5" aria-hidden />
          Dermaspace · Lagos
        </div>
      </div>

      <div className="px-5 pb-4 pt-4 sm:px-6">
        <p className="text-[10.5px] font-bold uppercase tracking-[0.2em] text-[#7B2D8E]">
          {theme.location.eyebrow}
        </p>
        <h2 className="font-serif mt-1 text-balance text-3xl font-bold uppercase leading-[0.98] tracking-tight [overflow-wrap:anywhere] sm:text-4xl">
          {name}
        </h2>
        <p className="mt-2.5 text-balance text-[13px] leading-relaxed text-[#3E104B] sm:text-sm">
          {theme.location.note}
        </p>
      </div>

      <div className="relative flex items-center" aria-hidden="true">
        <span className="-ml-3 h-6 w-6 shrink-0 rounded-full bg-[#7B2D8E]" />
        <span className="h-px flex-1 border-t-2 border-dashed border-[#D8B4FE]" />
        <span className="-mr-3 h-6 w-6 shrink-0 rounded-full bg-[#7B2D8E]" />
      </div>

      <div className="flex items-center justify-between gap-4 px-5 pb-5 pt-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="font-serif text-5xl font-bold leading-none tracking-tight lining-nums text-[#7B2D8E]">{count}</span>
          <span className="max-w-[84px] text-[11px] font-semibold uppercase leading-snug tracking-[0.12em]">
            {theme.location.visitLabel(count)}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[#7B2D8E]">
          <span className="max-w-[96px] text-right text-[10.5px] font-semibold uppercase leading-snug tracking-[0.1em] text-[#5A1D6A]">
            {theme.location.passLabel.replace(' · ', ' ')}
          </span>
          <DermaspaceEmblem className="h-8 w-8" />
        </div>
      </div>
    </div>
  )
}

// ----- 6. Share: the card customers post -----

/** On-screen twin of ShareCardPicture (share-card-picture.tsx): change both. */
export function ShareCard({ recap, theme }: { recap: RecapPayload; theme: OccasionThemeCopy }) {
  const content = getShareCardContent(recap, theme)
  const colors = getShareCardColors(theme.occasion)
  const ownerSize =
    content.owner.length <= 9 ? 'text-[11.8cqw]' : content.owner.length <= 13 ? 'text-[9.6cqw]' : 'text-[6.6cqw]'

  return (
    <div
      className="relative flex h-full w-full flex-col items-center overflow-hidden rounded-[22px] border-2 border-white [container-type:inline-size]"
      style={{ backgroundColor: colors.ground, color: colors.text }}
    >
      <DermaspaceEmblem className="absolute left-[6.6%] top-[5.5%] h-[9.6cqw] w-[9.6cqw]" />
      <p className="font-serif absolute right-[6.6%] top-[5.5%] text-right text-[4.8cqw] font-bold leading-[1.1] lining-nums">
        {content.tag.split(' ').map((word) => (
          <span key={word} className="block">
            {word}
          </span>
        ))}
      </p>

      <div
        className="mt-[6.6%] h-[54%] w-[87%] shrink-0 overflow-hidden rounded-b-[14px] rounded-t-[44cqw] border-2"
        style={{ borderColor: colors.frame }}
      >
        <OccasionScene occasion={theme.occasion} className="h-full w-full" />
      </div>

      <div className="flex w-[87%] min-h-0 flex-1 flex-col items-center justify-evenly pb-[4%] pt-[2%] text-center">
        <p className="font-serif font-bold leading-[1.06] tracking-tight">
          <span className={`block whitespace-nowrap ${ownerSize}`}>{content.owner}</span>
          <span className="block whitespace-nowrap text-[9.6cqw]">{content.title}</span>
        </p>
        <div className="flex w-full border-t pt-[3.5%]" style={{ borderColor: colors.line }}>
          {content.facts.map((fact, i) => (
            <p
              key={fact.label}
              className={`flex flex-1 flex-col items-center gap-[1cqw] ${i > 0 ? 'border-l' : ''}`}
              style={{ borderColor: colors.line }}
            >
              <span className="font-serif text-[8.6cqw] font-bold leading-none lining-nums">{fact.value}</span>
              <span className="whitespace-nowrap text-[max(10px,3.7cqw)] font-medium" style={{ color: colors.soft }}>
                {fact.label}
              </span>
            </p>
          ))}
        </div>
        {content.favourite && (
          <p
            className="line-clamp-2 text-[max(10px,3.8cqw)] font-medium leading-tight [@media(max-height:500px)]:hidden"
            style={{ color: colors.soft }}
          >
            Favourite: {content.favourite}
          </p>
        )}
        <p className="text-[max(10px,3.8cqw)] font-medium">{SHARE_CARD_SITE}</p>
      </div>
    </div>
  )
}

/** Plain patterned back of a card, used where a card peeks out from behind. */
function CardBack({ className, tone }: { className: string; tone: string }) {
  return (
    <div className={`flex items-center justify-center rounded-[22px] border-2 border-white ${className}`} style={{ backgroundColor: tone }}>
      <DermaspaceEmblem className="h-2/5 w-2/5 text-white" />
    </div>
  )
}

export function SlideShare({
  recap,
  theme,
  shareStatus,
  onShare,
}: {
  recap: RecapPayload
  theme: OccasionThemeCopy
  shareStatus: ShareStatus
  onShare: () => void
}) {
  const firstName = recap.user.firstName?.trim() || 'Friend'

  return (
    <div className="flex h-full flex-col items-center text-center [@media(max-height:500px)]:grid [@media(max-height:500px)]:grid-cols-2 [@media(max-height:500px)]:content-center [@media(max-height:500px)]:gap-x-6">
      <h2 className="font-serif text-balance text-2xl font-bold leading-tight lining-nums text-white sm:text-3xl">
        {theme.share.headlineLine1}
        <br className="[@media(max-height:600px)]:hidden" /> {theme.share.headlineLine2}
      </h2>

      <div className="relative mt-4 min-h-0 w-full flex-1 [@media(max-height:500px)]:col-start-2 [@media(max-height:500px)]:row-span-2 [@media(max-height:500px)]:row-start-1 [@media(max-height:500px)]:mt-0 [@media(max-height:500px)]:h-[270px]">
        <div className="absolute inset-0 flex justify-center">
          <div className="relative aspect-[9/16] h-full max-w-full">
            <motion.div
              initial={{ rotate: 0, x: 0 }}
              animate={{ rotate: -5, x: -15 }}
              transition={{ delay: 0.15, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0"
            >
              <CardBack className="h-full w-full" tone="#9B4DB0" />
            </motion.div>
            <motion.div
              initial={{ rotate: 0, x: 0 }}
              animate={{ rotate: 5, x: 15 }}
              transition={{ delay: 0.15, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              className="absolute inset-0"
            >
              <CardBack className="h-full w-full" tone="#3E104B" />
            </motion.div>
            <div className="relative h-full">
              <ShareCard recap={recap} theme={theme} />
            </div>
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={onShare}
        className={`${PRIMARY_BUTTON} ${ON_DARK} relative z-10 mt-4 tracking-wide`}
      >
        <ShareLabel status={shareStatus} label={theme.share.buttonLabel(firstName)} />
      </button>
    </div>
  )
}

// ----- 7. Wish: a letter coming out of its envelope -----

export function SlideWish({
  firstName,
  theme,
  isBirthdayToday,
  onBook,
  onSecondary,
}: {
  firstName: string
  theme: OccasionThemeCopy
  isBirthdayToday: boolean
  onBook: () => void
  onSecondary: (href: string) => void
}) {
  return (
    <div className="relative flex h-full flex-col justify-center">
      <div className="recap-letter relative mx-3 flex min-h-0 flex-1 flex-col items-center overflow-hidden rounded-t-[28px] border-2 border-[#E9D5FF] bg-white px-4 pb-12 pt-5 [@media(max-height:600px)]:min-h-fit [@media(max-height:600px)]:flex-none [@media(max-height:600px)]:pb-11 [@media(max-height:600px)]:pt-4 text-center text-[#3E104B] sm:mx-4">
        <div className="relative min-h-0 w-full flex-1 [@media(max-height:600px)]:hidden">
          <div className="absolute inset-0 flex justify-center">
            <div className="aspect-[4/5] h-full max-h-[230px] self-center overflow-hidden rounded-b-2xl rounded-t-[120px] border-2 border-[#7B2D8E]">
              <OccasionScene occasion={theme.occasion} className="h-full w-full" />
            </div>
          </div>
        </div>
        <p className="mt-3 text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#7B2D8E] [@media(max-height:600px)]:hidden">
          {theme.wish.eyebrow}
        </p>
        <h2 className="font-serif mt-1 text-balance text-2xl font-bold leading-[1.15] lining-nums [overflow-wrap:anywhere] sm:text-[28px] [@media(max-height:600px)]:text-xl [@media(max-height:600px)]:leading-[1.15] [@media(max-height:500px)]:text-lg">
          {theme.wish.headlineTop}{' '}
          <span className="whitespace-nowrap italic text-[#7B2D8E]">{theme.wish.headlineAccent}</span>{' '}
          {theme.wish.headlineBottom(firstName)}
        </h2>
      </div>

      {/* Front of the envelope */}
      <div className="relative -mt-9">
        <svg viewBox="0 0 360 40" preserveAspectRatio="none" className="block h-10 w-full" aria-hidden="true">
          <path d="M0 40V0L166 32Q180 36 194 32L360 0V40Z" fill="#5A1D6A" />
          <path d="M1 40V1L166 32Q180 36 194 32L359 1V40" fill="none" stroke="#E9D5FF" strokeWidth="2" vectorEffect="non-scaling-stroke" />
        </svg>
        <div className="absolute left-1/2 top-3 grid h-12 w-12 -translate-x-1/2 place-items-center rounded-full border-2 border-[#5A1D6A] bg-[#F5ECFA] text-[#7B2D8E]">
          <OccasionIcon occasion={theme.occasion} isBirthdayToday={isBirthdayToday} className="h-5 w-5" />
        </div>
        <div className="-mt-px rounded-b-[28px] border-x-2 border-b-2 border-[#E9D5FF] bg-[#5A1D6A] px-5 pb-5 pt-7 text-center text-white">
          <p className="flex [@media(max-height:500px)]:hidden items-center justify-center gap-2 text-[10.5px] font-bold uppercase tracking-[0.14em]">
            <Calendar className="h-3.5 w-3.5 shrink-0" aria-hidden />
            {theme.wish.boxLabel}
          </p>
          <p className="mt-1.5 text-balance text-[13px] leading-relaxed text-white/95">{theme.wish.boxBody}</p>
          <button type="button" onClick={onBook} className={`${PRIMARY_BUTTON} ${ON_DARK} mt-3.5`}>
            {theme.wish.primaryCta}
            <ArrowRight className="h-4 w-4" aria-hidden />
          </button>
          {theme.wish.secondaryCta && (
            <button
              type="button"
              onClick={() => onSecondary(theme.wish.secondaryCta!.href)}
              className="mt-2 inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-full border border-white/40 bg-[#5A1D6A] px-5 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-white transition-colors hover:bg-white hover:text-[#7B2D8E] active:scale-[0.98]"
            >
              {theme.wish.secondaryCta.label}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ----- Small art-only cards: the finish fan and the desktop neighbours -----

export function MiniCard({
  id,
  recap,
  photos,
  theme,
}: {
  id: SlideSpec['id']
  recap: RecapPayload
  photos: RecapPhotos
  theme: OccasionThemeCopy
}) {
  const frame = 'relative h-full w-full overflow-hidden rounded-[18px] border-2'
  if (id === 'treatment' || id === 'location') {
    return (
      <div className={`${frame} border-white bg-[#5A1D6A]`}>
        <Image src={photos[id]} alt="" fill sizes="240px" className="object-cover" draggable={false} />
      </div>
    )
  }
  if (id === 'joined') {
    return (
      <div className={`${frame} grid place-items-center border-[#E9D5FF] bg-[#3E104B]`}>
        <DaysArt occasion={theme.occasion} days={recap.daysWithUs} className="w-[118%] max-w-none" />
      </div>
    )
  }
  if (id === 'stats') {
    return (
      <div className={`${frame} flex items-center border-white bg-white`}>
        <VisitsArt occasion={theme.occasion} visits={recap.stats.totalBookings} className="w-full" />
      </div>
    )
  }
  if (id === 'intro') {
    return (
      <div className={`${frame} border-white`}>
        <OccasionScene occasion={theme.occasion} />
      </div>
    )
  }
  return <CardBack className="h-full w-full" tone={id === 'share' ? '#9B4DB0' : '#3E104B'} />
}

// ----- Finish: the whole story as a hand of cards -----

export function FinishedCard({
  recap,
  photos,
  slides,
  theme,
  shareStatus,
  onReplay,
  onClose,
  onShare,
  onBook,
  onSecondary,
}: {
  recap: RecapPayload
  photos: RecapPhotos
  slides: SlideSpec[]
  theme: OccasionThemeCopy
  shareStatus: ShareStatus
  onReplay: () => void
  onClose: () => void
  onShare: () => void
  onBook: () => void
  onSecondary: (href: string) => void
}) {
  const firstName = recap.user.firstName?.trim() || 'Friend'
  // The opening poster sits in the middle, on top of the hand.
  const shown = slides.filter((s) => s.id !== 'share' && s.id !== 'wish')
  const hand = shown.slice(1)
  hand.splice(Math.floor(hand.length / 2), 0, shown[0])
  const middle = (hand.length - 1) / 2
  const order = hand
    .map((slide, i) => ({ slide, offset: i - middle }))
    .sort((a, b) => Math.abs(b.offset) - Math.abs(a.offset))
  const link =
    'inline-flex min-h-[34px] items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-white/85 hover:text-white'

  return (
    <div className="flex h-full max-h-[620px] w-full max-w-[358px] flex-col items-center justify-center text-center sm:max-w-[400px]">
      <div className="relative min-h-0 w-full max-h-[270px] flex-1" aria-hidden="true">
        {order.map(({ slide, offset }) => (
          <motion.div
            key={slide.id}
            initial={{ x: '-50%', y: 24, rotate: 0, opacity: 0 }}
            animate={{ x: `calc(-50% + ${offset * 38}px)`, y: Math.abs(offset) * 13, rotate: offset * 8, opacity: 1 }}
            transition={{ delay: 0.1 + Math.abs(offset) * 0.06, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
            className="absolute left-1/2 top-3 aspect-[5/8] h-[80%] origin-bottom"
          >
            <MiniCard id={slide.id} recap={recap} photos={photos} theme={theme} />
          </motion.div>
        ))}
      </div>

      <p className="mt-3 text-[10.5px] font-bold uppercase tracking-[0.18em] text-[#E9D5FF]">
        {theme.finished.eyebrow}
      </p>
      <h2 className="font-serif mt-1.5 text-balance text-3xl font-bold leading-[1.1] tracking-tight lining-nums text-white [overflow-wrap:anywhere] sm:text-4xl">
        {theme.finished.headline(firstName)}
      </h2>
      <p className="mt-2 max-w-[300px] text-balance text-[13px] leading-relaxed text-white/90 sm:text-sm">
        {theme.finished.body}
      </p>

      <div className="mt-4 flex w-full flex-col gap-2">
        <button type="button" onClick={onShare} className={`${PRIMARY_BUTTON} ${ON_DARK}`}>
          <ShareLabel status={shareStatus} label={theme.finished.shareButton} />
        </button>
        <button
          type="button"
          onClick={onBook}
          className={`${PRIMARY_BUTTON} border border-white/40 bg-[#5A1D6A] text-white hover:bg-white hover:text-[#7B2D8E]`}
        >
          {theme.finished.bookButton}
          <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
        <div className="flex flex-wrap items-center justify-center gap-x-4">
          <button type="button" onClick={onReplay} className={link}>
            <RotateCcw className="h-3.5 w-3.5" aria-hidden />
            Watch again
          </button>
          {theme.finished.secondaryCta && (
            <button type="button" onClick={() => onSecondary(theme.finished.secondaryCta!.href)} className={link}>
              {theme.finished.secondaryCta.label}
            </button>
          )}
          <button type="button" onClick={onClose} className={link}>
            Dashboard
          </button>
        </div>
      </div>
    </div>
  )
}
