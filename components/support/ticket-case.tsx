import type { ReactNode } from 'react'
import { Check, Copy, Lock, Mail, Phone } from 'lucide-react'
import { latticePattern, scallopEdge } from '@/components/membership/membership-ornaments'
import {
  Lotus,
  PetalRule,
  PlumPanel,
  PortraitSeal,
  PriorityPicker,
  StatusJourney,
  statusLabel,
  TearLine,
} from '@/components/support/ticket-ornaments'

/**
 * The parts of a support ticket page: the ticket itself (team pages), the
 * customer's letter, the conversation and the customer's details. Pages
 * own the data and the actions; everything here only draws them.
 */

const CARD = 'rounded-2xl border border-[#E4D3EC] bg-white'

export const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString('en-NG', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

export const formatTime = (iso: string) =>
  new Date(iso).toLocaleTimeString('en-NG', { hour: '2-digit', minute: '2-digit' })

export function CaseTicket({
  kind,
  code,
  subject,
  name,
  category,
  createdAt,
  avatar,
  status,
  priority,
  updating,
  onStatusChange,
  onPriorityChange,
  actions,
  pageClassName,
}: {
  kind: string
  code: string
  subject: string
  name: string
  category?: string | null
  createdAt: string
  avatar: ReactNode
  status: string
  priority: string
  updating: boolean
  onStatusChange: (value: string) => void
  onPriorityChange: (value: string) => void
  actions: ReactNode
  pageClassName: string
}) {
  return (
    <section className={`relative grid overflow-hidden xl:grid-cols-[minmax(0,1fr)_336px] ${CARD}`}>
      <PlumPanel className="xl:[&>div:last-child]:h-full">
        <div className="flex h-full flex-col px-5 pb-8 pt-5 sm:px-7 sm:pt-6 xl:pb-6">
          <div className="flex flex-wrap items-center gap-2 text-xs font-medium">
            <span>{kind}</span>
            <span aria-hidden="true" className="h-1.5 w-1.5 rotate-45 bg-white/70" />
            <span className="min-w-0 break-all">{code}</span>
            <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-white py-1 pl-2 pr-3 font-semibold text-[var(--derma-purple)]">
              <Lotus status={status} className="w-5" />
              <span>{statusLabel(status)}</span>
            </span>
          </div>
          <div className="mt-6 flex items-center gap-4 sm:gap-5 xl:my-auto xl:py-6">
            <PortraitSeal className="h-20 w-20 self-start sm:h-28 sm:w-28 sm:self-center">{avatar}</PortraitSeal>
            <div className="min-w-0 flex-1">
              <h1 className="break-words text-xl font-semibold leading-snug sm:text-2xl">{subject}</h1>
              <p className="mt-2 break-words text-sm font-medium">{name}</p>
              <p className="mt-0.5 break-words text-xs leading-relaxed text-[#F1E6F5]">
                {category ? `${category}, ` : ''}received {formatDay(createdAt)} at {formatTime(createdAt)}
              </p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2 xl:mt-0">{actions}</div>
        </div>
      </PlumPanel>

      <div className="relative">
        <TearLine vertical pageClassName={pageClassName} />
        <div className="grid gap-x-8 gap-y-5 px-4 pb-5 pt-6 md:grid-cols-2 md:px-7 xl:grid-cols-1 xl:px-5" aria-label="Manage request" role="group">
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold text-gray-900">Status</legend>
            <StatusJourney status={status} disabled={updating} onChange={onStatusChange} />
          </fieldset>
          <fieldset className="min-w-0">
            <legend className="mb-2 text-sm font-semibold text-gray-900">Priority</legend>
            <PriorityPicker priority={priority} disabled={updating} onChange={onPriorityChange} />
          </fieldset>
          <p className="text-xs leading-relaxed text-gray-600 md:col-span-full" role="status">
            {updating ? 'Saving…' : 'Saved as you tap. A new status may email the customer.'}
          </p>
        </div>
      </div>
    </section>
  )
}

/** Buttons that sit on the plum half of the ticket. */
export const ticketButton = {
  solid:
    'inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-white px-3 sm:px-5 text-sm font-semibold text-[var(--derma-purple)] transition-colors hover:bg-[#F1E6F5] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60 sm:flex-none',
  outline:
    'inline-flex min-h-11 flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-white/60 bg-[var(--derma-purple)] px-3 sm:px-5 text-sm font-semibold text-white transition-colors hover:bg-[var(--derma-purple-dark)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-60 sm:flex-none',
}

/** What the customer wrote, set as the letter it is. */
export function CustomerLetter({
  title,
  message,
  name,
  createdAt,
  action,
}: {
  title: string
  message: string
  name: string
  createdAt: string
  action?: ReactNode
}) {
  return (
    <section className={`overflow-hidden ${CARD}`}>
      <header className="relative bg-[#F1E6F5]" style={latticePattern('#7B2D8E', 0.14, 24)}>
        <div aria-hidden="true" className="absolute inset-x-0 bottom-0 h-2" style={scallopEdge('#FFFFFF', 16)} />
        <div className="relative flex min-h-14 items-center justify-between gap-3 px-5 pb-3 pt-1.5 sm:px-7">
          <h2 className="text-sm font-semibold text-[var(--derma-purple-dark)]">{title}</h2>
          {action}
        </div>
      </header>
      <div className="px-5 pb-6 pt-4 sm:px-7">
        <p className="whitespace-pre-wrap break-words text-[14px] leading-relaxed text-gray-800 sm:text-[15px]">
          {message}
        </p>
        <PetalRule className="mt-6">
          <Lotus status="resolved" className="w-9" />
        </PetalRule>
        <p className="mt-3 text-center text-sm font-semibold text-gray-900">{name}</p>
        <p className="mt-0.5 text-center text-xs text-gray-600">
          {formatDay(createdAt)}, {formatTime(createdAt)}
        </p>
      </div>
    </section>
  )
}

export interface ThreadMessage {
  id: string | number
  author: string
  avatar: ReactNode
  fromTeam: boolean
  internal?: boolean
  /** Small note beside the name, e.g. the alias a reply was sent under. */
  note?: string
  createdAt: string
  message: string
}

/** Two-sided thread. The viewer's own side sits on the right; the team
 *  always speaks in plum, the customer in the pale tint. */
export function ConversationThread({
  messages,
  viewer,
  empty,
}: {
  messages: ThreadMessage[]
  viewer: 'team' | 'customer'
  empty: { title: string; detail: string }
}) {
  if (messages.length === 0) {
    return (
      <div className="mt-4 rounded-xl bg-[#F7F1FA] px-5 py-7 text-center">
        <Lotus status="open" className="mx-auto w-20" />
        <p className="mt-3 text-sm font-semibold text-gray-900">{empty.title}</p>
        <p className="mx-auto mt-1 max-w-xs text-xs leading-relaxed text-gray-600">{empty.detail}</p>
      </div>
    )
  }
  return (
    <div className="mt-4 space-y-4">
      {messages.map((item, i) => {
        const day = formatDay(item.createdAt)
        const newDay = i === 0 || formatDay(messages[i - 1].createdAt) !== day
        const own = item.fromTeam === (viewer === 'team')
        return (
          <div key={item.id} className="space-y-4">
            {newDay && (
              <PetalRule>
                <span className="text-xs font-medium text-gray-600">{day}</span>
              </PetalRule>
            )}
            <div className={`flex gap-2.5 ${own ? 'flex-row-reverse' : ''}`}>
              <div
                aria-hidden="true"
                className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#F1E6F5] text-xs font-semibold text-[var(--derma-purple)]"
              >
                {item.avatar}
              </div>
              <div className={`flex min-w-0 max-w-[calc(100%-46px)] flex-col sm:max-w-[80%] ${own ? 'items-end' : 'items-start'}`}>
                <div className={`mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-gray-600 ${own ? 'justify-end' : ''}`}>
                  <span className="max-w-[180px] truncate font-semibold text-gray-900">{item.author}</span>
                  {item.note && <span className="font-medium text-[var(--derma-purple)]">{item.note}</span>}
                  <time dateTime={item.createdAt}>{formatTime(item.createdAt)}</time>
                </div>
                <div
                  className={`whitespace-pre-wrap break-words rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                    item.internal
                      ? 'border-2 border-dashed border-[#C79BDB] bg-white text-gray-800'
                      : item.fromTeam
                        ? 'bg-[var(--derma-purple)] text-white'
                        : 'bg-[#F1E6F5] text-gray-900'
                  } ${own ? 'rounded-tr-sm' : 'rounded-tl-sm'}`}
                >
                  {item.internal && (
                    <span className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-[var(--derma-purple)]">
                      <Lock aria-hidden="true" className="h-3 w-3" />
                      Internal note
                    </span>
                  )}
                  {item.message}
                </div>
              </div>
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function CountHeading({ children, count }: { children: ReactNode; count: number }) {
  return (
    <h2 className="flex items-center gap-2 text-sm font-semibold text-gray-900">
      {children}
      <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-[#F1E6F5] px-2 text-xs font-semibold text-[var(--derma-purple)]">
        {count}
      </span>
    </h2>
  )
}

export function CustomerDetails({
  email,
  phone,
  facts,
  copied,
  onCopy,
}: {
  email: string
  phone: string | null
  facts: { label: string; value?: string | null }[]
  copied?: string | null
  onCopy?: (kind: 'email' | 'phone', value: string) => void
}) {
  const contacts = [
    { kind: 'email' as const, label: 'Email', value: email, href: `mailto:${email}`, Icon: Mail },
    { kind: 'phone' as const, label: 'Phone', value: phone, href: `tel:${phone}`, Icon: Phone },
  ].filter((c) => c.value)
  return (
    <section className={`p-5 ${CARD}`}>
      <h2 className="text-sm font-semibold text-gray-900">Customer details</h2>
      <div className="mt-3 space-y-2">
        {contacts.map(({ kind, label, value, href, Icon }) => (
          <div key={kind} className="flex items-center gap-1 rounded-xl bg-[#F7F1FA] pr-1">
            <a
              href={href}
              className="group flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl py-2 pl-2.5 focus-visible:outline-2 focus-visible:outline-[var(--derma-purple)]"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--derma-purple)] text-white">
                <Icon aria-hidden="true" className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-xs text-gray-600">{label}</span>
                <span className="mt-0.5 block break-all text-sm font-medium leading-snug text-gray-900 group-hover:text-[var(--derma-purple)]">
                  {value}
                </span>
              </span>
            </a>
            {onCopy && (
              <button
                type="button"
                onClick={() => onCopy(kind, value || '')}
                aria-label={`Copy ${kind}`}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[var(--derma-purple)] transition-colors hover:bg-[#E4D3EC] focus-visible:outline-2 focus-visible:outline-[var(--derma-purple)]"
              >
                {copied === kind ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </button>
            )}
          </div>
        ))}
      </div>
      <dl className="mt-4 divide-y divide-[#F1E6F5]">
        {facts.filter((f) => f.value).map(({ label, value }) => (
          <div key={label} className="flex items-baseline justify-between gap-4 py-2.5 text-xs">
            <dt className="shrink-0 text-gray-600">{label}</dt>
            <dd className="min-w-0 break-words text-right font-medium text-gray-900">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
