'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Check, ChevronRight, Clock, Loader2, Plus, X } from 'lucide-react'
import { AiTextToolbar } from '@/components/admin/ai-text-toolbar'
import { AuthButton } from '@/components/auth/auth-shell'
import { UserAvatar } from '@/components/shared/user-avatar'

export interface AppealItem {
  id: string
  user_id: string
  user_email: string
  user_name: string | null
  user_role: 'user' | 'staff' | 'admin'
  suspension_reason: string | null
  appeal_message: string
  contact_email: string | null
  status: 'pending' | 'approved' | 'rejected'
  reviewed_by: string | null
  review_note: string | null
  reviewed_at: string | null
  created_at: string
  first_name: string | null
  last_name: string | null
  avatar_url: string | null
  user_is_active: boolean
  current_user_role: string | null
  reviewer_name: string | null
}

export type AppealDecision = 'approved' | 'rejected'

const NOTE_MAX = 500
/** Longer appeals start folded so the list stays easy to scan. */
const LONG_MESSAGE = 180

const STATUS = {
  pending: { label: 'Waiting', Icon: Clock, look: 'bg-[#7B2D8E] text-white' },
  approved: { label: 'Approved', Icon: Check, look: 'bg-[#F0E4F4] text-[#7B2D8E]' },
  rejected: { label: 'Declined', Icon: X, look: 'bg-gray-100 text-gray-600' },
} as const

function initialsFrom(name: string, email: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length > 1) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
  return (parts[0] || email || '?').slice(0, 2).toUpperCase()
}

function formatDateTime(iso: string | null): string {
  const d = iso ? new Date(iso) : null
  if (!d || Number.isNaN(d.getTime())) return '—'
  return d.toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function AppealCard({
  appeal,
  acting,
  onDecide,
}: {
  appeal: AppealItem
  /** The decision being saved for this appeal, if any. */
  acting: AppealDecision | null
  onDecide: (decision: AppealDecision, note: string) => void
}) {
  const [note, setNote] = useState('')
  const [noteOpen, setNoteOpen] = useState(false)
  const [expanded, setExpanded] = useState(false)

  const name =
    [appeal.first_name, appeal.last_name].filter(Boolean).join(' ').trim() || appeal.user_name || appeal.user_email
  const role = appeal.current_user_role || appeal.user_role
  const isTeam = role === 'staff' || role === 'admin'
  const profileHref = `/admin/${isTeam ? 'staff' : 'users'}/${encodeURIComponent(appeal.user_id)}`
  const isPending = appeal.status === 'pending'
  const { label, Icon, look } = STATUS[appeal.status] ?? STATUS.pending
  const isLong = appeal.appeal_message.length > LONG_MESSAGE || appeal.appeal_message.split('\n').length > 4

  return (
    <article className="rounded-2xl border border-[#7B2D8E]/15 bg-white p-3.5 sm:p-4">
      <div className="flex items-start gap-3">
        <Link
          href={profileHref}
          className="group flex min-w-0 flex-1 items-center gap-3 rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2"
        >
          <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#F0E4F4] text-xs font-bold text-[#7B2D8E]">
            <UserAvatar
              avatarUrl={appeal.avatar_url}
              firstName={appeal.first_name}
              lastName={appeal.last_name}
              role={role}
              sizePx={88}
              fallback={initialsFrom(name, appeal.user_email)}
            />
          </span>
          <span className="min-w-0">
            <span className="block break-words text-[15px] font-semibold leading-snug text-gray-900 group-hover:text-[#7B2D8E]">
              {name}
              <ChevronRight className="inline h-4 w-4 align-[-3px] text-[#7B2D8E]" aria-hidden />
              <span className="sr-only">View profile</span>
            </span>
            <span className="block text-[13px] leading-snug text-gray-500 [overflow-wrap:anywhere]">
              {appeal.user_email}
            </span>
          </span>
        </Link>
        <span
          className={`mt-0.5 inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold ${look}`}
        >
          <Icon className="h-3 w-3" strokeWidth={2.75} aria-hidden />
          {label}
        </span>
      </div>

      <div className="mt-3 rounded-xl bg-[#F9F5FB] px-3.5 py-3">
        {appeal.suspension_reason && (
          <p className="mb-1.5 break-words text-[13px] leading-snug text-gray-600">
            <span className="font-semibold text-[#7B2D8E]">Suspended for: </span>
            {appeal.suspension_reason}
          </p>
        )}
        <p
          className={`whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-900 ${isLong && !expanded ? 'line-clamp-3' : ''}`}
        >
          {appeal.appeal_message}
        </p>
        {isLong && (
          <button
            type="button"
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
            className="-mb-2 min-h-[36px] text-[13px] font-semibold text-[#7B2D8E] hover:underline"
          >
            {expanded ? 'Show less' : 'Read it all'}
          </button>
        )}
      </div>

      <div className="mt-2.5 space-y-0.5 text-xs leading-relaxed text-gray-500">
        <p>
          <span className="font-medium tabular-nums text-gray-700">{appeal.id}</span> ·{' '}
          {isTeam && <span className="font-medium capitalize text-[#7B2D8E]">{role} · </span>}
          Sent{' '}
          {formatDateTime(appeal.created_at)}
        </p>
        {appeal.contact_email && appeal.contact_email !== appeal.user_email && (
          <p className="break-all">Also reach them on {appeal.contact_email}</p>
        )}
        {!isPending && (
          <p>
            {label} {formatDateTime(appeal.reviewed_at)}
            {appeal.reviewer_name?.trim() ? ` by ${appeal.reviewer_name.trim()}` : ''}
          </p>
        )}
        {!isPending && appeal.review_note && (
          <p className="whitespace-pre-wrap break-words text-gray-700">
            <span className="font-semibold">Note sent: </span>
            {appeal.review_note}
          </p>
        )}
      </div>

      {isPending && (
        <div className="mt-2">
          {noteOpen ? (
            <div className="mb-3 mt-3">
              <div className="mb-1.5 flex items-baseline justify-between gap-2 text-xs">
                <label htmlFor={`appeal-note-${appeal.id}`} className="font-medium text-gray-700">
                  Note in the decision email
                </label>
                <span className="tabular-nums text-gray-500">
                  {note.length}/{NOTE_MAX}
                </span>
              </div>
              <div className="overflow-hidden rounded-xl border border-gray-200 transition-colors focus-within:border-[#7B2D8E]">
                <textarea
                  id={`appeal-note-${appeal.id}`}
                  rows={2}
                  autoFocus
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Optional"
                  maxLength={NOTE_MAX}
                  className="block min-h-[64px] w-full resize-y bg-white px-3.5 py-2.5 text-base leading-relaxed text-gray-900 placeholder:text-gray-400 focus:outline-none sm:text-sm"
                />
                <AiTextToolbar
                  value={note}
                  onChange={setNote}
                  context={`Appeal review decision note for ${isTeam ? 'staff member' : 'client'} ${name}`}
                  maxLength={NOTE_MAX}
                  disabled={acting !== null}
                  compact
                />
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setNoteOpen(true)}
              className="mb-1 flex min-h-[44px] items-center gap-1.5 text-[13px] font-semibold text-[#7B2D8E] hover:underline"
            >
              <Plus className="h-4 w-4" aria-hidden />
              Add a note to the email
            </button>
          )}
          <div className="grid grid-cols-[2fr_3fr] items-start gap-2.5">
            <button
              type="button"
              disabled={acting !== null}
              aria-busy={acting === 'rejected'}
              onClick={() => onDecide('rejected', note)}
              className="ds-btn-plain !min-h-[48px] !gap-2 text-sm font-semibold text-gray-700"
            >
              {acting === 'rejected' && <Loader2 className="h-4 w-4 animate-spin" />}
              Decline
            </button>
            <AuthButton
              type="button"
              disabled={acting !== null}
              busy={acting === 'approved'}
              onClick={() => onDecide('approved', note)}
            >
              Approve
            </AuthButton>
          </div>
        </div>
      )}
    </article>
  )
}
