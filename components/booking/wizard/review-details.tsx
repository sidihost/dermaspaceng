'use client'

import { useId, useState, type ReactNode } from 'react'
import { ChevronDown, NotebookPen, Plus, Repeat, UserRound } from 'lucide-react'
import type { BookingRecurrence } from './review-step'

const RECURRENCE_OPTIONS: Array<{ key: BookingRecurrence; label: string }> = [
  { key: 'none', label: 'One-off' },
  { key: 'weekly', label: 'Weekly' },
  { key: 'biweekly', label: 'Bi-weekly' },
  { key: 'monthly', label: 'Monthly' },
  { key: 'custom', label: 'Custom' },
]

const emailLooksRight = (email: string) => /\S+@\S+\.\S+/.test(email)

/** Same rule the booking page uses before it lets the customer pay. */
export const contactIsReady = (name: string, email: string, phone: string) =>
  Boolean(name.trim()) && emailLooksRight(email) && phone.trim().length >= 7

type Field = 'name' | 'email' | 'phone' | 'notes'

interface ReviewDetailsProps {
  name: string
  email: string
  phone: string
  notes: string
  recurrence: BookingRecurrence
  recurrenceCustom: string
  onCustomerChange: (field: Field, value: string) => void
  onRecurrenceChange: (r: BookingRecurrence) => void
  onRecurrenceCustomChange: (value: string) => void
}

// 16px on phones: anything smaller makes iOS zoom the page on focus.
const boxClass =
  'w-full rounded-xl border border-gray-200 bg-white px-3 py-2.5 text-base text-gray-900 placeholder:text-gray-500 focus:border-[#7B2D8E] focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/20 sm:text-sm'

const textButton =
  '-my-1 -mr-2 min-h-11 shrink-0 rounded-lg px-2 text-[13px] font-semibold text-[#7B2D8E] hover:bg-[#7B2D8E]/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E]'

/**
 * Everything about the visit that isn't the visit itself, as three short
 * rows. Contact details open only when something is missing (or on Edit), a
 * note opens on tap, and the repeat choice is one picker.
 */
export function ReviewDetails({
  name,
  email,
  phone,
  notes,
  recurrence,
  recurrenceCustom,
  onCustomerChange,
  onRecurrenceChange,
  onRecurrenceCustomChange,
}: ReviewDetailsProps) {
  const ids = useId()
  const ready = contactIsReady(name, email, phone)
  // Typing sets this, so the form never folds away under the customer's
  // fingers the moment the last field becomes valid.
  const [editing, setEditing] = useState(false)
  const [emailLeft, setEmailLeft] = useState(false)
  const [noteOpen, setNoteOpen] = useState(Boolean(notes.trim()))
  const showForm = editing || !ready
  const emailWrong = emailLeft && Boolean(email.trim()) && !emailLooksRight(email)

  const change = (field: Field, value: string) => {
    setEditing(true)
    onCustomerChange(field, value)
  }

  return (
    <section
      aria-label="Your details"
      className="divide-y divide-[#F1E8F5] rounded-2xl border border-[#E4D3EC] bg-white px-3.5"
    >
      {showForm ? (
        <div className="pb-3 pt-2.5">
          <div className="mb-2 flex min-h-6 items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-gray-900">Who is the appointment for?</h3>
            {ready ? (
              <button type="button" onClick={() => setEditing(false)} className={textButton}>
                Done
              </button>
            ) : null}
          </div>
          <div className="divide-y divide-gray-200 overflow-hidden rounded-xl border border-gray-200 focus-within:border-[#7B2D8E]">
            <ContactField
              id={`${ids}-name`}
              label="Name"
              type="text"
              value={name}
              placeholder="Full name"
              autoComplete="name"
              onChange={(v) => change('name', v)}
            />
            <ContactField
              id={`${ids}-email`}
              label="Email"
              type="email"
              value={email}
              placeholder="you@example.com"
              autoComplete="email"
              invalid={emailWrong}
              describedBy={emailWrong ? `${ids}-email-error` : undefined}
              onBlur={() => setEmailLeft(true)}
              onChange={(v) => change('email', v)}
            />
            <ContactField
              id={`${ids}-phone`}
              label="Phone"
              type="tel"
              value={phone}
              placeholder="Mobile number"
              autoComplete="tel"
              onChange={(v) => change('phone', v)}
            />
          </div>
          {emailWrong ? (
            <p id={`${ids}-email-error`} role="alert" className="mt-1.5 text-[12px] font-semibold text-derma-950">
              Please check the email address.
            </p>
          ) : null}
        </div>
      ) : (
        <Row icon={<UserRound className="h-4 w-4" />}>
          <div className="min-w-0 flex-1 py-2.5">
            <p className="break-words text-sm font-semibold leading-snug text-gray-900">{name.trim()}</p>
            <p className="break-words text-[12px] leading-snug tracking-tight text-gray-600">
              {email.trim()}
              <span className="block">{phone.trim()}</span>
            </p>
          </div>
          <button
            type="button"
            aria-label="Edit contact details"
            onClick={() => setEditing(true)}
            className={textButton}
          >
            Edit
          </button>
        </Row>
      )}

      {noteOpen ? (
        <div className="py-2.5">
          <label htmlFor={`${ids}-notes`} className="mb-1.5 block text-sm font-semibold text-gray-900">
            Anything we should know?
          </label>
          <textarea
            id={`${ids}-notes`}
            value={notes}
            // Opened by a tap on "Add a note", so the keyboard should follow.
            autoFocus={!notes}
            onChange={(e) => onCustomerChange('notes', e.target.value)}
            placeholder="Allergies, preferences…"
            rows={2}
            className={`${boxClass} block resize-none`}
          />
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setNoteOpen(true)}
          className="flex min-h-11 w-full items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7B2D8E]"
        >
          <NotebookPen className="h-4 w-4 shrink-0 text-[#7B2D8E]" aria-hidden="true" />
          <span className="min-w-0 flex-1 text-sm font-medium text-gray-900">
            Add a note or allergy
          </span>
          <Plus className="h-4 w-4 shrink-0 text-[#7B2D8E]" aria-hidden="true" />
        </button>
      )}

      <div>
        <Row icon={<Repeat className="h-4 w-4" />}>
          <label htmlFor={`${ids}-repeat`} className="flex-1 text-sm font-medium text-gray-900">
            Repeat visit
          </label>
          <span className="relative -mr-1.5 flex shrink-0 items-center">
            <select
              id={`${ids}-repeat`}
              value={recurrence}
              onChange={(e) => onRecurrenceChange(e.target.value as BookingRecurrence)}
              className="min-h-11 cursor-pointer appearance-none rounded-lg bg-transparent pl-3 pr-7 text-base font-semibold text-[#7B2D8E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#7B2D8E] sm:text-sm"
              style={{ textAlignLast: 'right' }}
            >
              {RECURRENCE_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  {opt.label}
                </option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-1.5 h-4 w-4 text-[#7B2D8E]"
              aria-hidden="true"
            />
          </span>
        </Row>
        {recurrence === 'custom' ? (
          <input
            type="text"
            aria-label="How often should we repeat it?"
            value={recurrenceCustom}
            onChange={(e) => onRecurrenceCustomChange(e.target.value)}
            placeholder="e.g. Every 3 weeks on Thursday"
            maxLength={120}
            className={`${boxClass} mb-2`}
          />
        ) : null}
        {recurrence !== 'none' ? (
          <p className="pb-3 text-[12px] leading-snug text-gray-600">
            You&apos;ll only be charged for this visit. The team will confirm the rest of the
            schedule with you.
          </p>
        ) : null}
      </div>
    </section>
  )
}

function Row({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="flex min-h-11 items-center gap-2.5">
      <span className="shrink-0 text-[#7B2D8E]" aria-hidden="true">
        {icon}
      </span>
      {children}
    </div>
  )
}

function ContactField({
  id,
  label,
  invalid = false,
  describedBy,
  onChange,
  ...input
}: {
  id: string
  label: string
  type: 'text' | 'email' | 'tel'
  value: string
  placeholder: string
  autoComplete: string
  invalid?: boolean
  describedBy?: string
  onBlur?: () => void
  onChange: (value: string) => void
}) {
  return (
    <div className="flex items-center bg-white focus-within:bg-[#7B2D8E]/5">
      <label htmlFor={id} className="w-16 shrink-0 self-stretch pl-3 text-[13px] font-medium leading-[44px] text-gray-600">
        {label}
      </label>
      <input
        {...input}
        id={id}
        required
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.value)}
        className="h-11 min-w-0 flex-1 bg-transparent pr-3 text-base text-gray-900 placeholder:text-gray-500 focus:outline-none sm:text-sm"
      />
    </div>
  )
}
