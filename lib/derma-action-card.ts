/**
 * What Derma AI's action card says.
 *
 * Everything here is pure: a tool name, what went in, what came out and the
 * customer's own tap go in; the words and the preview to draw come out.
 * `components/shared/derma-action-card.tsx` only draws it.
 */

export const DERMA_ACTIONS = [
  'createBooking',
  'cancelBooking',
  'rescheduleBooking',
  'bookConsultation',
  'joinBookingWaitlist',
  'fundWallet',
  'createSupportTicket',
  'requestCallback',
  'updateProfile',
  'updatePreferences',
  'sendPasswordResetEmail',
  'resendVerificationEmail',
  'forgetMemory',
  'logoutUser',
] as const

export type DermaAction = (typeof DERMA_ACTIONS)[number]

/** Actions the confirmAction tool can preview. The rest ask, or finish, on their own. */
export const CONFIRMABLE_ACTIONS = [
  'cancelBooking',
  'rescheduleBooking',
  'bookConsultation',
  'fundWallet',
  'createSupportTicket',
  'updateProfile',
  'updatePreferences',
  'forgetMemory',
] as const satisfies readonly DermaAction[]

export type ConfirmableAction = (typeof CONFIRMABLE_ACTIONS)[number]

export type CardState = 'pending' | 'working' | 'done' | 'failed' | 'cancelled' | 'answered' | 'expired'
export type CardDecision = 'confirmed' | 'cancelled'
type Data = Record<string, unknown>

export interface ActionToolResult {
  toolName: string
  result: Data
  input?: Data
  decision?: CardDecision
}

export interface Visit {
  date: string
  time?: string
}

export type CardPreview =
  | { type: 'visit'; visit: Visit; service: string; place?: string; struck?: boolean }
  | { type: 'move'; from?: Visit; to: Visit; service: string; place?: string }
  | { type: 'money'; amount: string; before?: string; after?: string }
  | { type: 'letter'; to: string; subject: string; body: string }
  | { type: 'quote'; text: string }

export type CardButton =
  | { kind: 'send'; label: string; prompt: string }
  | { kind: 'logout'; label: string }
  | { kind: 'link'; label: string; href: string }
  | { kind: 'external'; label: string; href: string }

export interface ActionCardModel {
  action: DermaAction
  state: CardState
  title: string
  subtitle?: string
  /** Heading of the framed preview. */
  heading: string
  /** Where things stand, in two or three plain words. */
  status: string
  preview?: CardPreview
  rows: Array<{ label: string; value: string }>
  note?: string
  primary?: CardButton
  /** Label of the button that turns the action down. */
  decline?: string
  links: CardButton[]
  /** Open times the customer can pick from when the one asked for is taken. */
  choices: Array<{ label: string; prompt: string }>
}

export const isDermaAction = (name: string): name is DermaAction =>
  (DERMA_ACTIONS as readonly string[]).includes(name)

const text = (v: unknown): string => {
  if (typeof v === 'string') return v.trim()
  if (typeof v === 'number') return String(v)
  return ''
}
const list = (v: unknown): string =>
  Array.isArray(v) ? v.map(text).filter(Boolean).join(', ') : ''
const record = (v: unknown): Data =>
  v && typeof v === 'object' && !Array.isArray(v) ? (v as Data) : {}
const defined = (o: Data): Data =>
  Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== ''))

export function toNumber(v: unknown): number {
  const n = typeof v === 'number' ? v : Number(text(v).replace(/[^\d.]/g, ''))
  return Number.isFinite(n) ? n : 0
}
export const naira = (n: number): string =>
  `₦${n.toLocaleString('en-NG', { maximumFractionDigits: 2 })}`

/** "14:30" becomes "2:30 PM"; anything already in words is left alone. */
export function readableTime(raw: string): string {
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if (!m) return raw.trim()
  const h = Number(m[1])
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? 'AM' : 'PM'}`
}

/** Splits an ISO date for the calendar leaf. Null when the date is still in words ("Saturday"). */
export function dateParts(raw: string) {
  const iso = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!iso) return null
  const d = new Date(`${iso[0]}T00:00:00Z`)
  if (Number.isNaN(d.getTime())) return null
  const f = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat('en-GB', { ...o, timeZone: 'UTC' }).format(d)
  return {
    day: f({ day: 'numeric' }),
    month: f({ month: 'short' }).slice(0, 3),
    weekday: f({ weekday: 'long' }),
    long: `${f({ weekday: 'long' })}, ${f({ day: 'numeric', month: 'long' })}`,
  }
}
/** The six open times closest to the one they wanted, in order of the day. */
function nearestTimes(times: string[], wanted: string): string[] {
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5))
  const target = minutes(wanted) || 0
  return times
    .filter((t) => /^\d{2}:\d{2}$/.test(t))
    .sort((a, b) => Math.abs(minutes(a) - target) - Math.abs(minutes(b) - target))
    .slice(0, 6)
    .sort()
}

/** Drops sentences that spell out a page address; the card has a button for that. */
const withoutPaths = (s: string) =>
  s.split(/(?<=[.!?])\s+/).filter((part) => !/(^|\s)\/[a-z]/i.test(part)).join(' ')
const readableDate = (raw: string) => dateParts(raw)?.long ?? raw
/** The year keeps it exact for the assistant; the words keep it readable in the customer's own bubble. */
const exactTime = (date: string, time: string) =>
  `${readableDate(date)}${dateParts(date) ? ` ${date.slice(0, 4)}` : ''} at ${readableTime(time)}`
const visitText = (v: Visit) =>
  [readableDate(v.date), v.time && readableTime(v.time)].filter(Boolean).join(' at ')
/** "2027-01-07", "14:30" becomes "Thursday, 7 January at 2:30 PM". */
export const readableVisit = (date: string, time?: string): string => visitText({ date, time })

/** Where the money goes when a paid visit is cancelled: a row for the card, a sentence once it is done. */
export function refundWords(input: { kobo: number; method?: string | null; failed?: boolean }): {
  refund?: string
  refundNote?: string
} {
  if (!input.kobo) return {}
  const amount = naira(Math.round(input.kobo / 100))
  if (input.failed) {
    return {
      refund: `${amount}, our team will finish this`,
      refundNote: `Your ${amount} refund needs our team to finish it. They will reach out to you.`,
    }
  }
  if (input.method === 'wallet') {
    return { refund: `${amount} to your wallet`, refundNote: `${amount} is back in your wallet.` }
  }
  return {
    refund: `${amount} to your original payment method`,
    refundNote: `Our team will return ${amount} to your original payment method. This can take a few business days.`,
  }
}

interface Copy {
  heading: string
  /** Asking, working, done, turned down, not done. */
  ask: string
  askSub: string
  working: string
  done: string
  kept: string
  keptSub: string
  failed: string
  yes: string
  no: string
  status: string
  note?: string
}

const COPY: Record<DermaAction, Copy> = {
  createBooking: {
    heading: 'Your visit',
    ask: 'Book this visit?',
    askSub: 'Here is what you asked for.',
    working: 'Getting your visit ready',
    done: 'Your visit is ready to book',
    kept: 'Visit not booked',
    keptSub: 'Nothing was booked.',
    failed: 'This visit was not booked',
    yes: 'Go to booking',
    no: 'Not now',
    status: 'Not booked yet',
    note: 'You choose your exact time and pay on the booking page.',
  },
  cancelBooking: {
    heading: 'Your visit',
    ask: 'Cancel this visit?',
    askSub: 'Check it is the right one. Nothing changes until you say yes.',
    working: 'Cancelling your visit',
    done: 'Your visit is cancelled',
    kept: 'Your visit is kept',
    keptSub: 'Nothing changed.',
    failed: 'Your visit was not cancelled',
    yes: 'Yes, cancel it',
    no: 'Keep it',
    status: 'Still booked',
  },
  rescheduleBooking: {
    heading: 'Your visit',
    ask: 'Move this visit?',
    askSub: 'Here is the change you asked for.',
    working: 'Moving your visit',
    done: 'Your visit is moved',
    kept: 'Your visit stays put',
    keptSub: 'Same day, same time.',
    failed: 'Your visit was not moved',
    yes: 'Yes, move it',
    no: 'Leave it',
    status: 'Not moved yet',
  },
  bookConsultation: {
    heading: 'Free consultation',
    ask: 'Book your consultation?',
    askSub: 'Check your details before we send this.',
    working: 'Booking your consultation',
    done: 'Your consultation is booked',
    kept: 'Consultation not booked',
    keptSub: 'Nothing was sent.',
    failed: 'Your consultation was not booked',
    yes: 'Yes, book it',
    no: 'Not now',
    status: 'Not sent yet',
  },
  joinBookingWaitlist: {
    heading: 'Booking waitlist',
    ask: 'Join the waitlist?',
    askSub: 'We will email you when online booking opens.',
    working: 'Adding you to the waitlist',
    done: 'You are on the waitlist',
    kept: 'Not added',
    keptSub: 'You are not on the waitlist.',
    failed: 'You were not added',
    yes: 'Yes, add me',
    no: 'Not now',
    status: 'Not added yet',
  },
  fundWallet: {
    heading: 'Wallet top-up',
    ask: 'Add this to your wallet?',
    askSub: 'Here is how your balance will look.',
    working: 'Getting your checkout ready',
    done: 'Your checkout is ready',
    kept: 'Top-up stopped',
    keptSub: 'No payment was started here.',
    failed: 'Your top-up did not start',
    yes: 'Yes, continue',
    no: 'Not now',
    status: 'Not paid yet',
    note: 'You pay on Paystack next. Nothing is charged before that.',
  },
  createSupportTicket: {
    heading: 'New message',
    ask: 'Send this to our team?',
    askSub: 'This is exactly what they will read.',
    working: 'Sending your message',
    done: 'Sent to our team',
    kept: 'Message not sent',
    keptSub: 'Nothing went to our team.',
    failed: 'Your message was not sent',
    yes: 'Yes, send it',
    no: 'Don’t send',
    status: 'Not sent yet',
  },
  requestCallback: {
    heading: 'Phone call',
    ask: 'Ask for a call back?',
    askSub: 'Our team will ring you.',
    working: 'Asking our team to call you',
    done: 'We will call you back',
    kept: 'No call requested',
    keptSub: 'Nothing was sent.',
    failed: 'Your call was not requested',
    yes: 'Yes, call me',
    no: 'Not now',
    status: 'Not sent yet',
  },
  updateProfile: {
    heading: 'Your details',
    ask: 'Save these changes?',
    askSub: 'This is what your profile will say.',
    working: 'Saving your details',
    done: 'Your details are saved',
    kept: 'Changes not saved',
    keptSub: 'Your profile is as it was.',
    failed: 'Your details were not saved',
    yes: 'Yes, save',
    no: 'Not now',
    status: 'Not saved yet',
  },
  updatePreferences: {
    heading: 'Your preferences',
    ask: 'Save these preferences?',
    askSub: 'We will use them for your suggestions.',
    working: 'Saving your preferences',
    done: 'Your preferences are saved',
    kept: 'Preferences not saved',
    keptSub: 'They are as they were.',
    failed: 'Your preferences were not saved',
    yes: 'Yes, save',
    no: 'Not now',
    status: 'Not saved yet',
  },
  sendPasswordResetEmail: {
    heading: 'Password reset',
    ask: 'Send a reset link?',
    askSub: 'It goes to the email below.',
    working: 'Sending your reset link',
    done: 'Check your inbox',
    kept: 'Link not sent',
    keptSub: 'Your password is unchanged.',
    failed: 'Your reset link was not sent',
    yes: 'Yes, send it',
    no: 'Not now',
    status: 'Not sent yet',
  },
  resendVerificationEmail: {
    heading: 'Email check',
    ask: 'Send a new code?',
    askSub: 'It goes to the email on your account.',
    working: 'Sending your new code',
    done: 'Your new code is on its way',
    kept: 'Code not sent',
    keptSub: 'Nothing was sent.',
    failed: 'Your code was not sent',
    yes: 'Yes, send it',
    no: 'Not now',
    status: 'Not sent yet',
  },
  forgetMemory: {
    heading: 'What I remember',
    ask: 'Forget this about you?',
    askSub: 'I will stop using it in our chats.',
    working: 'Forgetting this',
    done: 'Forgotten',
    kept: 'I will keep it in mind',
    keptSub: 'Nothing changed.',
    failed: 'I could not forget this',
    yes: 'Yes, forget it',
    no: 'Keep it',
    status: 'Still remembered',
  },
  logoutUser: {
    heading: 'Your account',
    ask: 'Sign out of Dermaspace?',
    askSub: 'You will need to sign in again for your wallet, visits and profile.',
    working: 'Signing you out',
    done: 'You are signed out',
    kept: 'You are still signed in',
    keptSub: 'Nothing changed.',
    failed: 'You are still signed in',
    yes: 'Yes, sign me out',
    no: 'Stay signed in',
    status: 'Signed in',
  },
}

const STATUS: Partial<Record<CardState, string>> = {
  working: 'Working on it',
  done: 'Done',
  failed: 'Not done',
}

/** One message to the assistant that is a clear yes and names the exact thing. */
function yesPrompt(action: DermaAction, d: Data): string {
  switch (action) {
    case 'cancelBooking':
      return `Yes, cancel booking ${text(d.reference)}.`
    case 'rescheduleBooking':
      return `Yes, move booking ${text(d.reference)} to ${exactTime(text(d.newDate), text(d.newTime))}.`
    case 'fundWallet':
      return `Yes, add ${naira(toNumber(d.amount))} to my wallet.`
    case 'bookConsultation':
      return 'Yes, book my free consultation with those details.'
    case 'createSupportTicket':
      return 'Yes, submit this ticket.'
    case 'updateProfile':
      return 'Yes, save those profile changes.'
    case 'updatePreferences':
      return 'Yes, save those preferences.'
    case 'forgetMemory':
      return `Yes, forget this: ${text(d.fact)}`
    default:
      return 'Yes, go ahead.'
  }
}

/** Tool inputs and results name the same things differently; this is the one shape the card reads. */
function readDetails(action: DermaAction, tr: ActionToolResult): Data {
  const input = defined(record(tr.input))
  const result = defined(record(tr.result))
  const flat = { ...input, ...result, ...defined(record(result.booking)), ...defined(record(result.details)) }
  const d: Data = { ...flat }
  d.reference = text(flat.reference) || text(flat.bookingReference).toUpperCase()
  if (action === 'createBooking') {
    d.date = text(flat.date) || text(flat.preferredDate)
    d.time = text(flat.time) || text(flat.preferredTime)
  }
  if (action === 'bookConsultation') {
    d.date = text(flat.date) || text(flat.appointmentDate)
    d.time = text(flat.time) || text(flat.appointmentTime)
  }
  if (action === 'createSupportTicket' || action === 'requestCallback') {
    // On a finished ticket `message` is our reply, not the customer's words.
    d.body = text(record(result.details).message) || text(input.message)
  }
  return d
}

/** Finds a visit already shown in this chat, so a finished card can still name the treatment. */
function knownVisit(history: ActionToolResult[], reference: string): Data {
  if (!reference) return {}
  for (const tr of [...history].reverse()) {
    const details = defined(record(record(tr.result).details))
    if (text(details.reference) === reference) return details
    const bookings = record(tr.result).bookings
    if (Array.isArray(bookings)) {
      const hit = bookings.map(record).find((b) => text(b.reference) === reference)
      if (hit) return { ...defined(hit), price: hit.totalPrice }
    }
  }
  return {}
}

function previewFor(action: DermaAction, d: Data, state: CardState): CardPreview | undefined {
  const visit: Visit = { date: text(d.date), time: text(d.time) }
  const place = text(d.location)
  const service = text(d.service) || 'Your visit'
  switch (action) {
    case 'createBooking':
    case 'bookConsultation':
    case 'cancelBooking':
      if (!visit.date) return undefined
      return {
        type: 'visit',
        visit,
        place,
        service: action === 'bookConsultation' ? 'Skin consultation' : service,
        struck: action === 'cancelBooking' && state === 'done',
      }
    case 'rescheduleBooking': {
      const to = { date: text(d.newDate), time: text(d.newTime) }
      if (!to.date) return undefined
      const from = { date: text(d.previousDate) || visit.date, time: text(d.previousTime) || visit.time }
      return { type: 'move', from: from.date ? from : undefined, to, service, place }
    }
    case 'fundWallet': {
      const amount = toNumber(d.amount)
      if (!amount) return undefined
      const known = d.balance !== undefined && Number.isFinite(Number(d.balance))
      const before = Number(d.balance)
      return {
        type: 'money',
        amount: naira(amount),
        before: known ? naira(before) : undefined,
        after: known ? naira(before + amount) : undefined,
      }
    }
    case 'createSupportTicket':
      if (!text(d.subject) && !text(d.body)) return undefined
      return {
        type: 'letter',
        to: 'Dermaspace support',
        subject: text(d.subject),
        // They read it before saying yes; the receipt only needs the subject.
        body: state === 'done' ? '' : text(d.body),
      }
    case 'forgetMemory':
      return text(d.fact) ? { type: 'quote', text: text(d.fact) } : undefined
    default:
      return undefined
  }
}

const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s)

function rowsFor(action: DermaAction, d: Data): ActionCardModel['rows'] {
  const name = [text(d.firstName), text(d.lastName)].filter(Boolean).join(' ')
  const rows: Record<DermaAction, Array<[string, string]>> = {
    createBooking: [],
    cancelBooking: [
      ['Booking', text(d.reference)],
      ['Price', text(d.price)],
      ['Refund', text(d.refund)],
    ],
    rescheduleBooking: [['Booking', text(d.reference)]],
    bookConsultation: [
      ['Name', name],
      ['Email', text(d.email)],
      ['Phone', text(d.phone)],
      ['Skin goals', list(d.concerns)],
      ['Notes', text(d.notes)],
      ['Price', 'Free'],
    ],
    joinBookingWaitlist: [['Email', text(d.email)]],
    fundWallet: [],
    createSupportTicket: [
      ['Topic', capital(text(d.category))],
      ['Priority', capital(text(d.priority))],
      ['Ticket', text(d.ticketId)],
    ],
    requestCallback: [
      ['About', text(d.reason)],
      ['When', text(d.preferredTime)],
      ['Ticket', text(d.ticketId)],
    ],
    updateProfile: [
      ['First name', text(d.firstName)],
      ['Last name', text(d.lastName)],
      ['Phone', text(d.phone)],
    ],
    updatePreferences: [
      ['Skin type', text(d.skinType)],
      ['Skin goals', list(d.concerns)],
      ['Interests', list(d.preferredServices)],
      ['Branch', text(d.preferredLocation)],
    ],
    sendPasswordResetEmail: [['Email', text(d.email)]],
    resendVerificationEmail: [['Email', text(d.email)]],
    forgetMemory: [],
    logoutUser: [['Name', text(d.viewerName)], ['Email', text(d.viewerEmail)]],
  }
  return rows[action].filter(([, value]) => value).map(([label, value]) => ({ label, value }))
}

/** The line under a finished title: only what the action really did. */
function doneSubtitle(action: DermaAction, d: Data): string | undefined {
  switch (action) {
    case 'cancelBooking':
      return [text(d.refundNote), 'We also stopped its reminder.'].filter(Boolean).join(' ')
    case 'rescheduleBooking':
      return d.newDate
        ? `See you on ${visitText({ date: text(d.newDate), time: text(d.newTime) })}.`
        : undefined
    case 'bookConsultation':
      return 'Our team will confirm your time shortly.'
    case 'joinBookingWaitlist':
      return 'We will email you when online booking opens.'
    case 'createSupportTicket':
      return 'We reply within 24 hours.'
    case 'requestCallback':
      return 'Keep your phone close.'
    case 'updateProfile':
    case 'updatePreferences':
      return 'You can change this any time in settings.'
    case 'sendPasswordResetEmail':
      return 'If this email has an account, a link is on its way. It works for 1 hour.'
    case 'resendVerificationEmail':
      return 'Check your spam folder too.'
    case 'forgetMemory':
      return 'I will not use this again.'
    case 'logoutUser':
      return 'Taking you to the homepage. See you soon.'
    default:
      return undefined
  }
}

function doneLinks(action: DermaAction, d: Data): CardButton[] {
  const link = (label: string, href: string): CardButton => ({ kind: 'link', label, href })
  switch (action) {
    case 'cancelBooking':
      return [link('Book another visit', '/booking')]
    case 'rescheduleBooking':
      return [link('See my bookings', '/dashboard/bookings')]
    case 'bookConsultation': {
      const href = text(d.consultationLink)
      return href.startsWith('/') ? [link('View consultation', href)] : []
    }
    case 'createSupportTicket':
    case 'requestCallback':
      return d.ticketId ? [link('View ticket', `/dashboard/support/${text(d.ticketId)}`)] : []
    case 'updateProfile':
    case 'updatePreferences':
      return [link('Open settings', '/dashboard/settings')]
    case 'resendVerificationEmail':
      return [link('Enter my code', '/verify-email')]
    default:
      return []
  }
}

function failureLinks(action: DermaAction, message: string, d: Data): CardButton[] {
  if (/sign in/i.test(message) || d.action === 'login_required') {
    return [{ kind: 'link', label: 'Sign in', href: '/signin' }]
  }
  if (d.paused) return []
  const where: Partial<Record<DermaAction, [string, string]>> = {
    cancelBooking: ['See my bookings', '/dashboard/bookings'],
    rescheduleBooking: ['See my bookings', '/dashboard/bookings'],
    fundWallet: ['Open wallet', '/dashboard/wallet'],
    bookConsultation: ['Open consultation page', '/consultation'],
    createSupportTicket: ['Open support', '/dashboard/support'],
    sendPasswordResetEmail: ['Reset it here', '/forgot-password'],
    updateProfile: ['Open settings', '/dashboard/settings'],
    updatePreferences: ['See my preferences', '/dashboard/preferences'],
  }
  const hit = where[action]
  return hit ? [{ kind: 'link', label: hit[0], href: hit[1] }] : []
}

export interface CardContext {
  /** Set while the customer's yes is being carried out, or once the chat has moved on. */
  state?: CardState
  history?: ActionToolResult[]
  viewer?: { name?: string; email?: string }
}

/** Builds the card for a tool result, or null when that result is not an action. */
export function buildActionCard(tr: ActionToolResult, ctx: CardContext = {}): ActionCardModel | null {
  const result = record(tr.result)
  const isConfirm = tr.toolName === 'confirmAction'
  const named = isConfirm ? text(result.action) : tr.toolName
  // Missing details are the assistant's next question, not something that went wrong.
  if (!isDermaAction(named) || result.missing) return null
  const action = named
  const copy = COPY[action]

  let d = readDetails(action, tr)
  if (d.reference) d = { ...knownVisit(ctx.history ?? [], text(d.reference)), ...defined(d) }
  if (action === 'fundWallet' && !isConfirm && d.balance === undefined) {
    // The question before this checkout already read the balance.
    const asked = [...(ctx.history ?? [])].reverse().map((t) => record(record(t.result).details))
      .find((x) => x.balance !== undefined && toNumber(x.amount) === toNumber(d.amount))
    if (asked) d.balance = asked.balance
  }
  if (ctx.viewer) d = { viewerName: ctx.viewer.name, viewerEmail: ctx.viewer.email, ...d }

  const asks =
    isConfirm || (action === 'createBooking' && result.confirmationRequired) || result.needsConfirmation
  const undelivered = result.sent === false
  let state: CardState = ctx.state ?? 'done'
  if (!ctx.state) {
    if (result.success === false || undelivered) state = 'failed'
    else if (tr.decision === 'cancelled') state = 'cancelled'
    else if (asks) state = 'pending'
  }

  const model: ActionCardModel = {
    action,
    state,
    title: copy.ask,
    subtitle: copy.askSub,
    heading: action === 'createSupportTicket' && state === 'done' ? 'Your message' : copy.heading,
    status: STATUS[state] ?? copy.status,
    preview: previewFor(action, d, state),
    rows: rowsFor(action, d),
    links: [],
    choices: [],
  }

  if (state === 'pending') {
    model.note = copy.note
    model.decline = copy.no
    if (action === 'fundWallet') model.title = `Add ${naira(toNumber(d.amount))} to your wallet?`
    if (action === 'createBooking') {
      model.primary = { kind: 'link', label: copy.yes, href: text(d.bookingLink) || '/booking' }
    } else if (action === 'logoutUser') {
      model.primary = { kind: 'logout', label: copy.yes }
    } else {
      model.primary = { kind: 'send', label: copy.yes, prompt: yesPrompt(action, d) }
    }
  } else if (state === 'working') {
    model.title = copy.working
    model.subtitle = 'This only takes a moment.'
    model.primary = undefined
  } else if (state === 'cancelled') {
    model.title = copy.kept
    model.subtitle = copy.keptSub
  } else if (state === 'answered') {
    // A short record of what was agreed; the full outcome is on the card below it.
    const ask = action === 'fundWallet' ? `Add ${naira(toNumber(d.amount))} to your wallet` : copy.ask
    const p = model.preview
    model.title = ask.replace(/\?$/, '')
    model.subtitle =
      p?.type === 'visit' || p?.type === 'move'
        ? [p.service, readableDate(p.type === 'visit' ? p.visit.date : p.to.date)].join(', ')
        : 'You said yes.'
  } else if (state === 'expired') {
    model.title = 'Not confirmed'
    model.subtitle = 'Ask me again if you still want this.'
  } else if (state === 'failed' && result.success !== false && !undelivered) {
    // The customer said yes, then the reply was cut off: we cannot know which way it went.
    model.title = 'The reply stopped early'
    model.subtitle = 'This may or may not have gone through. Please check before you try again.'
    model.status = 'Not sure yet'
    model.links = failureLinks(action, '', d)
  } else if (state === 'failed') {
    const message = undelivered ? 'The email did not go out. Please try again.' : withoutPaths(text(result.message))
    model.title = d.paused ? 'Paused for now' : copy.failed
    model.subtitle = message || 'Something went wrong. Please try again.'
    model.links = failureLinks(action, message, { ...d, ...result })
    if (action === 'logoutUser') model.primary = { kind: 'logout', label: 'Try again' }
    const times = result.availableTimes
    if (Array.isArray(times) && times.length) {
      const day = text(d.newDate)
      // The sentence already lists them; the buttons say it better.
      model.subtitle = `${readableTime(text(d.newTime))} is not available. These times are open:`
      model.choices = nearestTimes(times.map(text), text(d.newTime)).map((time) => ({
        label: readableTime(time),
        prompt: `Move booking ${text(d.reference)} to ${exactTime(day, time)}.`,
      }))
      model.links = []
    }
  } else {
    model.title = copy.done
    model.subtitle = doneSubtitle(action, d)
    model.links = doneLinks(action, d)
    if (action === 'fundWallet') {
      // The checkout link exists, but only the customer can pay on it.
      const amount = naira(toNumber(d.amount))
      const href = text(d.paymentLink)
      const opened = tr.decision === 'confirmed'
      model.status = opened ? 'Paystack is open' : 'Ready to pay'
      model.title = opened ? 'Finish on the Paystack page' : copy.done
      model.subtitle = opened
        ? 'Your balance updates once Paystack confirms the payment.'
        : 'Pay by card, bank or USSD on Paystack.'
      if (opened) model.links = [{ kind: 'link', label: 'Open wallet', href: '/dashboard/wallet' }]
      else model.decline = copy.no
      if (/^https:\/\//.test(href)) {
        model.primary = { kind: 'external', label: opened ? 'Open Paystack again' : `Pay ${amount} now`, href }
      }
    }
    if (result.alreadyLoggedOut) {
      model.title = 'You are already signed out'
      model.subtitle = 'Sign in again whenever you are ready.'
      model.links = [{ kind: 'link', label: 'Sign in', href: '/signin' }]
    }
    if (result.alreadyCancelled) {
      model.title = 'Already cancelled'
      model.subtitle = 'This visit was cancelled earlier.'
    }
    if (result.alreadyVerified) {
      model.title = 'Your email is already verified'
      model.subtitle = 'There is nothing more to do.'
      model.links = []
    }
    if (result.alreadyOnList) model.title = 'You are already on the waitlist'
  }
  return model
}

/** Drops a failed try when the same action was tried again in the same reply. */
export function dropSupersededFailures<T extends ActionToolResult>(results: T[]): T[] {
  const what = (tr: ActionToolResult) =>
    [tr.toolName, text(record(tr.result).action), text(record(tr.input).bookingReference).toUpperCase()].join()
  return results.filter((tr, i) => {
    if (record(tr.result).success !== false) return true
    if (!isDermaAction(tr.toolName) && tr.toolName !== 'confirmAction') return true
    return !results.slice(i + 1).some((later) => what(later) === what(tr))
  })
}

interface CardMessage {
  role: string
  content: string
  isError?: boolean
  aiContent?: string
  toolResults?: ActionToolResult[]
}

/**
 * Where a card in the thread stands. A question stops being answerable the
 * moment the chat moves on, so an old card can never cancel a live visit.
 */
export function cardStateInThread(
  messages: CardMessage[],
  messageIndex: number,
  resultIndex: number,
  isLoading: boolean,
): CardState | undefined {
  const message = messages[messageIndex]
  const tr = message?.toolResults?.[resultIndex]
  if (!tr) return undefined
  const result = record(tr.result)
  const isConfirm = tr.toolName === 'confirmAction'
  if (result.success === false) return undefined
  if (tr.decision === 'cancelled') return 'cancelled'
  if (!isConfirm) {
    const asks = result.confirmationRequired || result.needsConfirmation
    return asks && messageIndex < messages.length - 1 ? 'expired' : undefined
  }
  const later = [
    ...(message.toolResults ?? []).slice(resultIndex + 1),
    ...messages.slice(messageIndex + 1).flatMap((m) => m.toolResults ?? []),
  ]
  if (later.some((t) => t.toolName === result.action)) return 'answered'
  const reply = messages.slice(messageIndex + 1).find((m) => m.role === 'assistant')
  if (tr.decision === 'confirmed') {
    if (isLoading && !reply) return 'working'
    if (messageIndex === messages.length - 1) return undefined
    return !reply || reply.isError ? 'failed' : 'answered'
  }
  // They may be typing their yes right now, so do not call it unanswered yet.
  return messageIndex === messages.length - 1 || (isLoading && !reply) ? undefined : 'expired'
}

const NOTE_RE = /\s*\[Confirmation card:[^\]]*\]/g

/** The model only sees text, so tell it what its card showed and what the customer tapped. */
export function withCardNotes<T extends CardMessage>(messages: T[]): T[] {
  return messages.map((m) => {
    const notes = (m.toolResults ?? [])
      .filter((tr) => tr.toolName === 'confirmAction' && record(tr.result).success !== false)
      .map((tr) => {
        const { action, details } = record(tr.result)
        const shown = JSON.stringify(details ?? {}).replace(/\[/g, '(').replace(/\]/g, ')')
        const answer =
          tr.decision === 'cancelled'
            ? 'The customer said no. Do not do it.'
            : tr.decision === 'confirmed'
              ? 'The customer said yes in their next message.'
              : 'Not done yet. Wait for a clear yes.'
        return `[Confirmation card: ${text(action)} ${shown} ${answer}]`
      })
    return notes.length ? { ...m, aiContent: `${m.aiContent || m.content}\n\n${notes.join('\n')}` } : m
  })
}

/** Removes the note above if a model ever repeats it back. */
export const stripCardNotes = (s: string): string => s.replace(NOTE_RE, '')
