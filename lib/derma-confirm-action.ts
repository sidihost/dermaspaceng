import { z } from 'zod'
import {
  CONFIRMABLE_ACTIONS,
  naira,
  readableTime,
  refundWords,
  type ConfirmableAction,
} from './derma-action-card'
import { consultationDateError } from './consultation-mode'
import { LATE_CHANGE_MESSAGE, isPastNoticePeriod, lagosToday } from './visit-notice'

/**
 * confirmAction shows the customer what is about to happen and waits.
 *
 * It only reads. The action itself still runs through its own tool, after the
 * customer says yes, with that tool's own checks.
 */

export const confirmActionInput = z.object({
  action: z.enum(CONFIRMABLE_ACTIONS).describe('The tool you will call once the customer says yes'),
  bookingReference: z.string().nullish().describe('cancelBooking, rescheduleBooking: e.g. DS-AB12CD34'),
  newDate: z.string().nullish().describe('rescheduleBooking: YYYY-MM-DD'),
  newTime: z.string().nullish().describe('rescheduleBooking: 24-hour HH:MM'),
  amount: z.coerce.number().nullish().describe('fundWallet: amount in Naira'),
  category: z.string().nullish().describe('createSupportTicket'),
  subject: z.string().nullish().describe('createSupportTicket'),
  message: z.string().nullish().describe("createSupportTicket: the customer's own words, in full"),
  priority: z.string().nullish().describe('createSupportTicket'),
  firstName: z.string().nullish().describe('bookConsultation, updateProfile'),
  lastName: z.string().nullish().describe('bookConsultation, updateProfile'),
  email: z.string().nullish().describe('bookConsultation'),
  phone: z.string().nullish().describe('bookConsultation, updateProfile'),
  location: z.string().nullish().describe('bookConsultation: branch'),
  appointmentDate: z.string().nullish().describe('bookConsultation: YYYY-MM-DD'),
  appointmentTime: z.string().nullish().describe('bookConsultation'),
  concerns: z.array(z.string()).nullish().describe('bookConsultation, updatePreferences'),
  notes: z.string().nullish().describe('bookConsultation'),
  skinType: z.string().nullish().describe('updatePreferences'),
  preferredServices: z.array(z.string()).nullish().describe('updatePreferences'),
  preferredLocation: z.string().nullish().describe('updatePreferences'),
  fact: z.string().nullish().describe('forgetMemory: the remembered fact'),
})

export type ConfirmActionInput = z.infer<typeof confirmActionInput>

export interface BookingPreview {
  reference: string
  status: string
  service: string
  location: string
  locationId: string
  date: string
  time: string
  duration: number
  priceKobo: number
  paymentStatus?: string | null
  paymentMethod?: string | null
}

export interface ConfirmDeps {
  /** Actions this customer has switched off, or cannot use right now. */
  isBlocked: (action: ConfirmableAction) => boolean
  getUserId: () => Promise<string | null>
  getBooking: (userId: string, reference: string) => Promise<BookingPreview | null>
  getBalance: (userId: string) => Promise<number>
  getOpenTimes: (booking: BookingPreview, date: string) => Promise<{ slots: string[]; error: string | null }>
  isWalletOn: () => Promise<boolean>
  /** Tests pin the clock; everything else uses the real one. */
  now?: () => Date
}

const FIELDS: Record<ConfirmableAction, ReadonlyArray<keyof ConfirmActionInput>> = {
  cancelBooking: ['bookingReference'],
  rescheduleBooking: ['bookingReference', 'newDate', 'newTime'],
  fundWallet: ['amount'],
  bookConsultation: [
    'firstName', 'lastName', 'email', 'phone', 'location',
    'appointmentDate', 'appointmentTime', 'concerns', 'notes',
  ],
  createSupportTicket: ['category', 'subject', 'message', 'priority'],
  updateProfile: ['firstName', 'lastName', 'phone'],
  updatePreferences: ['skinType', 'concerns', 'preferredServices', 'preferredLocation'],
  forgetMemory: ['fact'],
}
const REQUIRED: Partial<Record<ConfirmableAction, ReadonlyArray<keyof ConfirmActionInput>>> = {
  cancelBooking: ['bookingReference'],
  rescheduleBooking: ['bookingReference', 'newDate', 'newTime'],
  fundWallet: ['amount'],
  bookConsultation: ['firstName', 'lastName', 'email', 'phone', 'location', 'appointmentDate', 'appointmentTime'],
  createSupportTicket: ['category', 'subject', 'message'],
  forgetMemory: ['fact'],
}
/** These work for guests too, exactly as their own tools do. */
const NO_SIGN_IN: readonly ConfirmableAction[] = ['bookConsultation', 'forgetMemory']

const toTime24 = (raw: string): string | null => {
  const m = raw.trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(AM|PM)?$/i)
  if (!m) return null
  let hour = Number(m[1])
  const half = m[3]?.toUpperCase()
  if (half === 'PM' && hour < 12) hour += 12
  if (half === 'AM' && hour === 12) hour = 0
  if (hour > 23 || Number(m[2] ?? 0) > 59) return null
  return `${String(hour).padStart(2, '0')}:${m[2] ?? '00'}`
}

export async function prepareConfirmation(input: ConfirmActionInput, deps: ConfirmDeps) {
  const { action } = input
  const now = deps.now?.() ?? new Date()
  const no = (message: string, extra: Record<string, unknown> = {}) => ({
    success: false,
    action,
    message,
    ...extra,
  })

  if (deps.isBlocked(action)) {
    // A visitor without an account has not switched anything off.
    if (await deps.getUserId()) return no('This is switched off in your Derma AI settings.')
    return action === 'bookConsultation'
      ? no('Without an account, you can book your free consultation on the consultation page.')
      : no('Please sign in to do this.', { link: '/signin' })
  }
  const details: Record<string, unknown> = Object.fromEntries(
    FIELDS[action].map((key) => [key, input[key]]).filter(([, v]) => v !== null && v !== undefined && v !== ''),
  )
  const missing = (REQUIRED[action] ?? []).filter((key) => details[key] === undefined)
  if (missing.length || Object.keys(details).length === 0) {
    return no('A few details are still missing.', { missing })
  }
  const ask = () => ({ success: true, needsConfirmation: true, action, details })

  if (action === 'bookConsultation') {
    const dateError = consultationDateError(String(details.appointmentDate), lagosToday(now))
    if (dateError) return no(dateError)
  }

  const userId = await deps.getUserId()
  if (!userId && !NO_SIGN_IN.includes(action)) return no('Please sign in to do this.', { link: '/signin' })

  if (action === 'fundWallet') {
    if (!(await deps.isWalletOn())) {
      return no('Customer wallet features are currently paused on the website.', { paused: true })
    }
    if (Number(details.amount) < 100) return no(`The smallest top-up is ${naira(100)}.`)
    details.balance = await deps.getBalance(userId!)
    return ask()
  }

  if (action === 'cancelBooking' || action === 'rescheduleBooking') {
    const reference = String(details.bookingReference).trim().toUpperCase()
    const booking = await deps.getBooking(userId!, reference)
    if (!booking) return no(`No booking found with reference ${reference}.`)
    if (booking.status === 'cancelled' || booking.status === 'completed') {
      return no(`Booking ${reference} is already ${booking.status}.`)
    }
    // Never ask about a change the next step would have to refuse.
    if (isPastNoticePeriod(booking, now)) return no(LATE_CHANGE_MESSAGE)
    Object.assign(details, {
      reference,
      service: booking.service,
      location: booking.location,
      date: booking.date,
      time: booking.time,
      price: naira(Math.round(booking.priceKobo / 100)),
    })
    delete details.bookingReference
    if (action === 'cancelBooking') {
      const { refund } = refundWords({
        kobo: booking.paymentStatus === 'paid' ? booking.priceKobo : 0,
        method: booking.paymentMethod,
      })
      if (refund) details.refund = refund
    }

    if (action === 'rescheduleBooking') {
      const time = toTime24(String(details.newTime))
      const date = String(details.newDate).trim().slice(0, 10)
      if (!time || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return no('I need the new day and time, for example 2027-01-09 at 14:30.')
      }
      if (date < lagosToday(now)) {
        return no('That day has already passed. Which day would you like instead?')
      }
      Object.assign(details, { newDate: date, newTime: time })
      const { slots, error } = await deps.getOpenTimes(booking, date)
      if (error) return no(error, { details })
      const isSameSlot = date === booking.date && time === booking.time.slice(0, 5)
      if (!isSameSlot && !slots.includes(time)) {
        return no(
          slots.length
            ? `${readableTime(time)} is not available at ${booking.location}. Open times: ${slots.slice(0, 12).join(', ')}.`
            : `There are no open times at ${booking.location} that day. Try another day.`,
          { details, availableTimes: slots },
        )
      }
    }
  }
  return ask()
}
