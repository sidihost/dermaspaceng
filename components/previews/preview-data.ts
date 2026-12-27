/* What the homepage previews show. Every service, price, branch and
 * assistant step here exists on the site: preview-data.test.ts fails if
 * the catalog, opening days or Derma AI's own wording moves away. */

export interface PreviewTreatment {
  categorySlug: string
  id: string
  name: string
  minutes: number
  naira: number
}

export const TREATMENTS = {
  facial: {
    categorySlug: 'facial-treatments',
    id: 'signature-facial-rejuvenation',
    name: 'Signature Facial Rejuvenation',
    minutes: 60,
    naira: 70000,
  },
  massage: {
    categorySlug: 'body-treatments',
    id: 'deep-tissue-massage',
    name: 'Deep Tissue Massage',
    minutes: 60,
    naira: 48000,
  },
  pedicure: {
    categorySlug: 'nail-care',
    id: 'classic-pedicure',
    name: 'Classic Pedicure',
    minutes: 45,
    naira: 10000,
  },
  acne: {
    categorySlug: 'facial-treatments',
    id: 'acne-facial',
    name: 'Acne Facial',
    minutes: 60,
    naira: 55000,
  },
  acneExtraction: {
    categorySlug: 'facial-treatments',
    id: 'acne-facial-with-extraction',
    name: 'Acne Facial with Extraction',
    minutes: 90,
    naira: 58000,
  },
} satisfies Record<string, PreviewTreatment>

/** Ikoyi opens Tuesday to Saturday (0 = Sunday). */
export const IKOYI_OPEN_DAYS = [2, 3, 4, 5, 6]
export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6]
export const PREVIEW_SLOTS = ['13:00', '13:30', '14:00', '14:30', '15:00', '15:30']
export const PREVIEW_TIME = '14:30'

export const naira = (amount: number) => `₦${amount.toLocaleString('en-US')}`

export interface PreviewDay {
  iso: string
  day: number
  /** "Thu" */
  short: string
  /** "Thursday" */
  long: string
  /** "Dec" */
  month: string
}

const fmt = (d: Date, options: Intl.DateTimeFormatOptions) =>
  d.toLocaleDateString('en-GB', { ...options, timeZone: 'UTC' })

/** The next days a branch opens in Lagos (Ikoyi unless told otherwise), from tomorrow, skipping Christmas,
 *  Boxing Day and New Year's Day. Keeps the preview's dates from going stale. */
export function nextOpenDays(now: Date, count = 5, openDays = IKOYI_OPEN_DAYS): PreviewDay[] {
  const cursor = new Date(now.getTime() + 60 * 60 * 1000) // Lagos is UTC+1, no DST
  cursor.setUTCHours(0, 0, 0, 0)
  const days: PreviewDay[] = []
  while (days.length < count) {
    cursor.setUTCDate(cursor.getUTCDate() + 1)
    const iso = cursor.toISOString().slice(0, 10)
    if (!openDays.includes(cursor.getUTCDay())) continue
    if (['12-25', '12-26', '01-01'].includes(iso.slice(5))) continue
    days.push({
      iso,
      day: cursor.getUTCDate(),
      short: fmt(cursor, { weekday: 'short' }),
      long: fmt(cursor, { weekday: 'long' }),
      month: fmt(cursor, { month: 'short' }),
    })
  }
  return days
}

/** "14:30" + 60 -> "15:30" */
export function endTime(start: string, minutes: number): string {
  const [h, m] = start.split(':').map(Number)
  const total = h * 60 + m + minutes
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${pad(Math.floor(total / 60) % 24)}:${pad(total % 60)}`
}

/* ---------------------------- Derma AI ---------------------------- */

export type JobId = 'book' | 'move' | 'wallet' | 'skin'

export interface AssistantStep {
  tool: string
  /** Same words the chat shows while that tool runs. */
  label: string
}

export interface AssistantJob {
  id: JobId
  tab: string
  title: string
  copy: string
  steps: AssistantStep[]
}

export const JOBS: AssistantJob[] = [
  {
    id: 'book',
    tab: 'Book',
    title: 'Books with you',
    copy: 'Say what, where and when. Check it, then confirm.',
    steps: [
      { tool: 'getCurrentDateTime', label: 'Checking the calendar' },
      { tool: 'getServices', label: 'Searching our services' },
      { tool: 'createBooking', label: 'Preparing your booking' },
    ],
  },
  {
    id: 'move',
    tab: 'Move',
    title: 'Moves your visit',
    copy: 'Plans changed? Your booking and reminder both move.',
    steps: [
      { tool: 'getBookings', label: 'Looking up your appointments' },
      { tool: 'getCurrentDateTime', label: 'Checking the calendar' },
      { tool: 'rescheduleBooking', label: 'Moving your appointment' },
    ],
  },
  {
    id: 'wallet',
    tab: 'Top up',
    title: 'Tops up your wallet',
    copy: 'Tell it how much. You finish safely on Paystack.',
    steps: [
      { tool: 'getWalletBalance', label: 'Checking your wallet' },
      { tool: 'fundWallet', label: 'Preparing your top-up' },
    ],
  },
  {
    id: 'skin',
    tab: 'Skin',
    title: 'Helps your skin',
    copy: 'Say what bothers you. See real treatments and prices.',
    steps: [
      { tool: 'getServices', label: 'Searching our services' },
      { tool: 'getConsultation', label: 'Preparing your consultation info' },
    ],
  },
]

export const TOP_UP_NAIRA = 50000

/** What the visitor asks and what Derma AI answers, using live dates. */
export function jobScript(id: JobId, days: PreviewDay[]): { ask: string; reply: string } {
  const visit = days[1]
  const moved = days[2]
  switch (id) {
    case 'book':
      return {
        ask: `Book me a facial at Ikoyi on ${visit.long}, 2:30pm`,
        reply: 'Your booking is ready. Have a look, then confirm.',
      }
    case 'move':
      return {
        ask: `Move my massage to ${moved.long}, 11am`,
        reply: `Done. See you on ${moved.long}. Your reminder moved too.`,
      }
    case 'wallet':
      return {
        ask: `Top up my wallet with ${naira(TOP_UP_NAIRA)}`,
        reply: 'Ready. Tap below to pay, and your wallet fills up.',
      }
    case 'skin':
      return {
        ask: 'My face keeps breaking out. What can help?',
        reply: 'These two help with breakouts. Consultations are free.',
      }
  }
}
