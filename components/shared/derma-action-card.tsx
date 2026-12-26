'use client'

import { useId, type CSSProperties, type ReactNode } from 'react'
import Link from 'next/link'
import {
  ArrowRight,
  Bell,
  Brain,
  Calendar,
  Clock,
  Heart,
  KeyRound,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  Trash2,
  User,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import {
  dateParts,
  readableTime,
  type ActionCardModel,
  type CardButton,
  type CardPreview,
  type CardState,
  type DermaAction,
  type Visit,
} from '@/lib/derma-action-card'

const ICONS: Record<DermaAction, LucideIcon> = {
  createBooking: Calendar,
  cancelBooking: Calendar,
  rescheduleBooking: Calendar,
  bookConsultation: Calendar,
  joinBookingWaitlist: Bell,
  fundWallet: Wallet,
  createSupportTicket: MessageSquare,
  requestCallback: Phone,
  updateProfile: User,
  updatePreferences: Heart,
  sendPasswordResetEmail: KeyRound,
  resendVerificationEmail: Mail,
  forgetMemory: Brain,
  logoutUser: LogOut,
}

const step = (n: number) => ({ '--dac-step': n }) as CSSProperties

/** Letters settle in word by word; screen readers get the plain sentence. */
function Words({ children }: { children: string }) {
  return (
    <>
      <span className="sr-only">{children}</span>
      <span aria-hidden="true">
        {children.split(' ').map((word, i) => (
          <span key={i} className="dac-word" style={step(i)}>
            {word}
            {' '}
          </span>
        ))}
      </span>
    </>
  )
}

/** A tick or cross that draws itself. */
function Mark({ state }: { state: 'done' | 'failed' | 'cancelled' | 'answered' | 'expired' }) {
  const isYes = state === 'done' || state === 'answered'
  return (
    <span
      aria-hidden="true"
      className={cn(
        'dac-mark flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
        state === 'done' ? 'bg-[#7B2D8E] text-white' : 'bg-[#EBDCF2] text-[#4A1458]',
      )}
    >
      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="2.75" strokeLinecap="round" strokeLinejoin="round">
        {isYes ? (
          <path className="dac-draw" pathLength={1} d="M5 12.5l4.6 4.6L19 7.5" />
        ) : state === 'failed' ? (
          <>
            <path className="dac-draw" pathLength={1} d="M12 5.5v8" />
            <path className="dac-draw" pathLength={1} d="M12 18.4v.1" />
          </>
        ) : (
          <path className="dac-draw" pathLength={1} d="M6.5 12h11" />
        )}
      </svg>
    </span>
  )
}

/** A tear-off calendar page, so the day is the first thing you read. */
function CalendarLeaf({ date, tone = 'solid', className }: { date: string; tone?: 'solid' | 'quiet'; className?: string }) {
  const parts = dateParts(date)
  const isQuiet = tone === 'quiet'
  return (
    <span
      aria-hidden="true"
      className={cn(
        'flex w-[62px] shrink-0 flex-col overflow-hidden rounded-[14px] bg-white text-center',
        className,
      )}
    >
      <span className={cn('py-1 text-[12px] font-medium leading-4', isQuiet ? 'bg-[#DCC6E5] text-[#4A1458]' : 'bg-[#7B2D8E] text-white')}>
        {parts?.month ?? 'Day'}
      </span>
      {parts ? (
        <span className={cn('pb-2 pt-1.5 text-[28px] font-semibold leading-8 tracking-tight tabular-nums', isQuiet ? 'text-[#8A6A97]' : 'text-[#2B0B35]')}>
          {parts.day}
        </span>
      ) : (
        <span className="flex h-[46px] items-center justify-center text-[#7B2D8E]">
          <Calendar className="h-6 w-6" strokeWidth={1.75} />
        </span>
      )}
    </span>
  )
}

const dayAndTime = (v: Visit) => ({
  day: dateParts(v.date)?.long ?? v.date,
  time: v.time ? readableTime(v.time) : '',
})

function Preview({ preview, state }: { preview: CardPreview; state: CardState }) {
  switch (preview.type) {
    case 'visit': {
      const { day, time } = dayAndTime(preview.visit)
      const struck = preview.struck
      return (
        <div className="flex items-center gap-3.5 px-3.5 py-4">
          <CalendarLeaf date={preview.visit.date} tone={struck ? 'quiet' : 'solid'} />
          <div className="min-w-0 flex-1">
            <p className={cn('text-[16px] font-semibold leading-[1.3]', struck ? 'text-[#6B5474]' : 'text-[#2B0B35]')}>
              <span className={struck ? 'dac-strike' : undefined}>{preview.service}</span>
            </p>
            <p className="mt-1 text-[13.5px] leading-snug text-[#4F3A57]">
              {[day, time].filter(Boolean).join(', ')}
            </p>
            {preview.place && <p className="text-[13.5px] leading-snug text-[#4F3A57]">{preview.place}</p>}
          </div>
        </div>
      )
    }
    case 'move': {
      const { from, to } = preview
      const cell = (v: Visit, label: string, tone: 'solid' | 'quiet') => {
        const parts = dateParts(v.date)
        return (
          <div className="flex min-w-0 flex-1 flex-col items-center text-center">
            <p className="mb-2 text-[12px] leading-4 text-[#6B5474]">{label}</p>
            <CalendarLeaf date={v.date} tone={tone} className={tone === 'solid' && from ? 'dac-turn' : undefined} />
            <p className={cn('mt-2 text-[14px] font-semibold leading-5', tone === 'quiet' ? 'text-[#6B5474]' : 'text-[#2B0B35]')}>
              {v.time ? readableTime(v.time) : ''}
            </p>
            <p className="text-[12.5px] leading-4 text-[#4F3A57]">{parts?.weekday ?? v.date}</p>
          </div>
        )
      }
      return (
        <div className="px-3.5 pb-4 pt-3.5">
          <p className="text-[16px] font-semibold leading-[1.3] text-[#2B0B35]">{preview.service}</p>
          {preview.place && <p className="mt-0.5 text-[13.5px] leading-snug text-[#4F3A57]">{preview.place}</p>}
          <div className="mt-4 flex items-center">
            {from && cell(from, state === 'done' ? 'Before' : 'Now', 'quiet')}
            {from && (
              <svg viewBox="0 0 44 12" aria-hidden="true" className="h-3 w-11 shrink-0 text-[#7B2D8E]" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path className="dac-draw" pathLength={1} d="M1 6h41M37 1l5 5-5 5" />
              </svg>
            )}
            {cell(to, state === 'done' ? 'Now' : state === 'failed' ? 'You asked for' : 'New', 'solid')}
          </div>
        </div>
      )
    }
    case 'money':
      return (
        <div className="p-1.5 pt-0">
          <div className="rounded-[14px] bg-[#4A1458] px-4 pb-4 pt-3.5 text-white">
            <p className="text-[13px] leading-5 text-[#EBDCF2]">You add</p>
            <p className="text-[34px] font-semibold leading-[1.15] tracking-tight tabular-nums">{preview.amount}</p>
            {preview.before && preview.after && (
              <div className="mt-3.5 flex items-center gap-3 border-t border-white/20 pt-3 text-[13px] leading-5">
                <span className="text-[#EBDCF2]">
                  Now <span className="font-medium text-white tabular-nums">{preview.before}</span>
                </span>
                <ArrowRight aria-hidden="true" className="h-3.5 w-3.5 shrink-0 text-[#C79BDB]" />
                <span className="text-[#EBDCF2]">
                  After <span className="font-medium text-white tabular-nums">{preview.after}</span>
                </span>
              </div>
            )}
          </div>
        </div>
      )
    case 'letter':
      return (
        <div>
          <dl className="m-0">
            <Row label="To" value={preview.to} />
            {preview.subject && <Row label="Subject" value={preview.subject} strong isRuled />}
          </dl>
          {preview.body && (
            <p tabIndex={0} className="max-h-[188px] overflow-y-auto whitespace-pre-wrap break-words border-t-2 border-white px-3.5 py-3.5 text-[14px] leading-[1.6] text-[#2B0B35]">
              {preview.body}
            </p>
          )}
        </div>
      )
    case 'quote':
      return (
        <blockquote className="px-3.5 py-4 text-[17px] font-medium leading-[1.45] text-[#2B0B35] [overflow-wrap:anywhere]">
          “{preview.text}”
        </blockquote>
      )
  }
}

function Row({ label, value, strong, isRuled }: { label: string; value: string; strong?: boolean; isRuled?: boolean }) {
  return (
    <div className={cn('flex items-baseline gap-3 px-3.5 py-2.5 text-[13.5px] leading-5', isRuled && 'border-t-2 border-white')}>
      <dt className="w-[74px] shrink-0 text-[#6B5474]">{label}</dt>
      <dd className={cn('min-w-0 flex-1 text-[#2B0B35] [overflow-wrap:anywhere]', strong ? 'font-semibold' : 'font-medium')}>
        {value}
      </dd>
    </div>
  )
}

/** The framed part: exactly what will happen, or what just did. */
export function ActionFrame({
  icon: Icon,
  heading,
  status,
  isBusy,
  isFlush,
  children,
}: {
  icon: LucideIcon
  heading: string
  status: string
  isBusy?: boolean
  /** No rule under the heading, for previews that bring their own block of colour. */
  isFlush?: boolean
  children?: ReactNode
}) {
  return (
    <div className="relative overflow-hidden rounded-[18px] bg-[#F6EFF9]">
      <div className="flex min-h-11 items-center gap-2 px-3.5 py-2">
        <Icon aria-hidden="true" className="h-4 w-4 shrink-0 text-[#7B2D8E]" strokeWidth={2} />
        <span className="min-w-0 flex-1 truncate text-[13.5px] font-medium text-[#2B0B35]">{heading}</span>
        <span className="shrink-0 text-[12.5px] text-[#6B5474]">{status}</span>
      </div>
      {isBusy && (
        <span aria-hidden="true" className="absolute inset-x-0 top-11 h-[2px] overflow-hidden bg-[#DCC6E5]">
          <span className="dac-run block h-full w-2/5 bg-[#7B2D8E]" />
        </span>
      )}
      {children && <div className={cn('border-t-2', isBusy || isFlush ? 'border-transparent' : 'border-white')}>{children}</div>}
    </div>
  )
}

const BUTTON =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-4 py-2.5 text-center text-[14px] font-semibold leading-5 transition-[background-color,transform] duration-150 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-55 motion-reduce:transition-none motion-reduce:active:scale-100'
export const ACTION_PRIMARY = cn(BUTTON, 'bg-[#7B2D8E] text-white hover:bg-[#642273]')
export const ACTION_QUIET = cn(BUTTON, 'bg-[#EBDCF2] text-[#4A1458] hover:bg-[#DFC9E9]')

export interface DermaActionCardProps {
  card: ActionCardModel
  /** False once the chat has moved on, or while a reply is on its way. */
  canAct?: boolean
  onConfirm?: (button: CardButton) => void
  onDecline?: () => void
  onPick?: (prompt: string) => void
  onNavigate?: () => void
}

/** One card for everything Derma AI asks the customer to confirm, and for how it went. */
export function DermaActionCard({ card, canAct = true, onConfirm, onDecline, onPick, onNavigate }: DermaActionCardProps) {
  const titleId = useId()
  const { state, primary } = card
  const isBusy = state === 'working'

  // Turned down, answered or left behind: one quiet line is enough.
  if (state === 'cancelled' || state === 'answered' || state === 'expired') {
    return (
      <section
        aria-labelledby={titleId}
        data-action={card.action}
        data-state={state}
        className="dac-card flex max-w-[420px] items-center gap-3 rounded-[24px] border border-[#E4D3EC] bg-white p-3.5"
      >
        <Mark state={state} />
        <div className="min-w-0 flex-1" role={state === 'cancelled' ? 'status' : undefined}>
          <h3 id={titleId} className="text-[14.5px] font-semibold leading-5 text-[#2B0B35]">
            {card.title}
          </h3>
          {card.subtitle && <p className="text-[13px] leading-5 text-[#6B5474]">{card.subtitle}</p>}
        </div>
      </section>
    )
  }

  const renderButton = (button: CardButton, tone: string, isMain: boolean) => {
    const className = cn(tone, 'flex-auto')
    if (button.kind === 'link') {
      return (
        <Link key={button.label} href={button.href} onClick={() => { if (isMain) onConfirm?.(button); onNavigate?.() }} className={className}>
          {button.label}
        </Link>
      )
    }
    if (button.kind === 'external') {
      return (
        <a key={button.label} href={button.href} target="_blank" rel="noopener noreferrer" onClick={() => onConfirm?.(button)} className={className}>
          {button.label}
        </a>
      )
    }
    return (
      <button key={button.label} type="button" disabled={!canAct} onClick={() => onConfirm?.(button)} className={className}>
        {button.label}
      </button>
    )
  }

  const hasBody = Boolean(card.preview) || card.rows.length > 0
  const decline = card.decline && onDecline ? card.decline : null

  return (
    <section
      aria-labelledby={titleId}
      aria-busy={isBusy || undefined}
      data-action={card.action}
      data-state={state}
      className="dac-card max-w-[420px] rounded-[24px] border border-[#E4D3EC] bg-white p-2"
    >
      {/* Keyed by state, so the words settle in again when things move on. */}
      <div key={state} role={state === 'pending' ? undefined : 'status'} className="flex items-start gap-3 px-2.5 pb-3.5 pt-2.5">
        {(state === 'failed' || (state === 'done' && !primary)) && <Mark state={state} />}
        <div className="min-w-0 flex-1">
          <h3 id={titleId} className="text-balance text-[17px] font-semibold leading-[1.3] tracking-[-0.01em] text-[#2B0B35]">
            <Words>{card.title}</Words>
          </h3>
          {card.subtitle && (
            <p className="mt-0.5 text-pretty text-[13.5px] leading-[1.45] text-[#6B5474]">{card.subtitle}</p>
          )}
        </div>
      </div>

      {hasBody && (
        <ActionFrame icon={ICONS[card.action]} heading={card.heading} status={card.status} isBusy={isBusy} isFlush={card.preview?.type === 'money'}>
          {card.preview && <Preview preview={card.preview} state={state} />}
          {card.rows.length > 0 && (
            <dl className="m-0">
              {card.rows.map((row, i) => (
                <Row key={row.label} {...row} isRuled={i > 0 || Boolean(card.preview)} />
              ))}
            </dl>
          )}
        </ActionFrame>
      )}

      {card.note && (
        <p className="flex items-start gap-2 px-2.5 pt-3 text-[12.5px] leading-[1.45] text-[#6B5474]">
          <Clock aria-hidden="true" className="mt-px h-3.5 w-3.5 shrink-0 text-[#7B2D8E]" />
          {card.note}
        </p>
      )}

      {card.choices.length > 0 && onPick && (
        <div className="grid grid-cols-3 gap-2 px-0.5 pt-3">
          {card.choices.map((choice) => (
            <button
              key={choice.label}
              type="button"
              disabled={!canAct}
              onClick={() => onPick(choice.prompt)}
              className={cn(ACTION_QUIET, 'px-1 tabular-nums')}
            >
              {choice.label}
            </button>
          ))}
        </div>
      )}

      {(primary || decline || card.links.length > 0) && !isBusy && (
        <div className="flex flex-wrap gap-2 pt-3 [&>*]:min-w-[128px]">
          {decline && (
            <button type="button" disabled={!canAct} onClick={onDecline} className={cn(ACTION_QUIET, 'flex-auto')}>
              {decline}
            </button>
          )}
          {!decline && primary && card.links.map((l) => renderButton(l, ACTION_QUIET, false))}
          {primary && renderButton(primary, ACTION_PRIMARY, true)}
          {!primary && card.links.map((l) => renderButton(l, ACTION_QUIET, false))}
        </div>
      )}
    </section>
  )
}

/** The same card for the chat's own questions, such as deleting a saved chat. */
export function DermaQuestionCard({
  title,
  subtitle,
  heading,
  status,
  rows,
  yes,
  no,
  onYes,
  onNo,
}: {
  title: string
  subtitle: string
  heading: string
  status: string
  rows: Array<{ label: string; value: string }>
  yes: string
  no: string
  onYes: () => void
  onNo: () => void
}) {
  const titleId = useId()
  return (
    <section role="alertdialog" aria-labelledby={titleId} className="dac-card w-full max-w-[420px] rounded-[24px] border border-[#E4D3EC] bg-white p-2">
      <div className="px-2.5 pb-3.5 pt-2.5">
        <h3 id={titleId} className="text-balance text-[17px] font-semibold leading-[1.3] tracking-[-0.01em] text-[#2B0B35]">
          <Words>{title}</Words>
        </h3>
        <p className="mt-0.5 text-pretty text-[13.5px] leading-[1.45] text-[#6B5474]">{subtitle}</p>
      </div>
      <ActionFrame icon={Trash2} heading={heading} status={status}>
        <dl className="m-0">
          {rows.map((row, i) => (
            <Row key={row.label} {...row} isRuled={i > 0} />
          ))}
        </dl>
      </ActionFrame>
      <div className="flex flex-wrap gap-2 pt-3 [&>*]:min-w-[96px]">
        <button type="button" autoFocus onClick={onNo} className={cn(ACTION_QUIET, 'flex-auto')}>{no}</button>
        <button type="button" onClick={onYes} className={cn(ACTION_PRIMARY, 'flex-auto')}>{yes}</button>
      </div>
    </section>
  )
}
