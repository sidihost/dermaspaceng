'use client'

import { useState } from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, AlertCircle, CheckCircle2, ChevronDown, Loader2, Send, Printer } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { DetailField, DetailPanel, DetailStage, DetailSteps, type DetailStep } from '@/components/shared/detail-page'
import { UserAvatar } from '@/components/shared/user-avatar'
import { GiftCardFlip } from '@/components/gift-cards/gift-card-flip'
import { GiftCardBackPreview, GiftCardPreview } from '@/components/gift-cards/gift-card-preview'
import { GiftCardPrintStudio } from '@/components/gift-cards/gift-card-print-studio'
import { GiftCardVerifyDialog } from '@/components/gift-cards/gift-card-verify-dialog'
import { findGiftCardDesignById, findGiftCardFontById, getGiftCardOccasionMeta } from '@/lib/gift-card-templates'
import { buildGiftCardVerificationUrl, formatGiftCardSerial } from '@/lib/gift-card-code-helpers'
import { GiftCardUseConfirm, describeGiftCardUse, formatGiftCardUseDate, sendGiftCardUseAction } from '@/components/gift-cards/gift-card-use'

interface GiftCardDetail {
  id: number | string
  amount: number
  design: string | null
  design_name: string | null
  font?: string | null
  font_name?: string | null
  occasion: string | null
  recipient_name: string
  recipient_email: string | null
  recipient_phone: string | null
  sender_name: string | null
  sender_email: string | null
  personal_message: string | null
  delivery_method: string | null
  delivery_date: string | null
  recipient_notified_at?: string | null
  payment_status?: string | null
  payment_method?: string | null
  payment_reference?: string | null
  invoice_number?: string | null
  status: string
  created_at: string
  verification_code?: string | null
  assigned_first_name?: string | null
  assigned_last_name?: string | null
  notes?: string | null
  used_at?: string | null
  used_by_name?: string | null
  used_location?: string | null
  sender_avatar_url?: string | null
  sender_role?: string | null
  sender_gender?: string | null
  recipient_avatar_url?: string | null
  recipient_role?: string | null
  recipient_gender?: string | null
  assigned_avatar_url?: string | null
  assigned_role?: string | null
  assigned_gender?: string | null
}

class GiftCardActionError extends Error {
  constructor(message: string, public title: string) { super(message) }
}

const STATUSES = ['pending', 'processing', 'approved', 'rejected', 'completed']
const money = (value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value)
const date = (value?: string | null) => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' }) : 'Not scheduled'
const deliveryDate = (value: string | null) => value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium', timeZone: 'Africa/Lagos' }) : 'Not scheduled'
const fetcher = async (url: string): Promise<{ request: GiftCardDetail }> => {
  const response = await fetch(url, { credentials: 'include', cache: 'no-store' })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Failed to load')
  return data
}

function Person({
  role,
  name,
  lines,
  avatarUrl,
  accountRole,
  gender,
}: {
  role: string
  name: string | null
  lines: (string | null)[]
  avatarUrl?: string | null
  accountRole?: string | null
  gender?: string | null
}) {
  const initials = (name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
  return <div className="flex min-w-0 items-start gap-3">
    <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#F3E8F7] text-xs font-semibold text-[#5A1D6A]">
      <UserAvatar
        avatarUrl={avatarUrl}
        role={accountRole}
        gender={gender}
        sizePx={80}
        fallback={initials || '–'}
        imgClassName="h-full w-full object-cover"
      />
    </span>
    <div className="min-w-0"><p className="text-xs text-gray-500">{role}</p><p className="text-sm font-semibold text-gray-900 [overflow-wrap:anywhere]">{name || '—'}</p>{lines.filter(Boolean).map((line, index) => <p key={index} className="mt-0.5 text-xs sm:text-sm text-gray-600 [overflow-wrap:anywhere]">{line}</p>)}</div>
  </div>
}

function giftJourney(req: GiftCardDetail, role: 'admin' | 'staff' | 'customer'): DetailStep[] {
  const paid = req.payment_status === 'paid'
  const approved = req.status === 'approved' || req.status === 'completed'
  const rejected = req.status === 'rejected'
  const paymentStopped = ['failed', 'cancelled', 'refunded'].includes(req.payment_status || '')
  return [
    { label: 'Submitted', detail: `${date(req.created_at)} WAT`, state: 'done' },
    { label: 'Payment', detail: paid ? 'Paid' : (req.payment_status || 'Not recorded').replaceAll('_', ' '), state: paid ? 'done' : paymentStopped ? 'stopped' : 'waiting' },
    { label: role === 'customer' ? 'In Review' : 'Approval', detail: req.status === 'pending' ? 'Awaiting review' : req.status, state: approved ? 'done' : rejected ? 'stopped' : 'waiting' },
    { label: role === 'staff' ? 'Recipient Email' : 'Sent to recipient', detail: req.recipient_notified_at ? `${role === 'admin' ? 'Sent on' : 'Sent'} ${date(req.recipient_notified_at)} WAT` : req.delivery_date ? `Planned for ${deliveryDate(req.delivery_date)}` : role === 'admin' ? 'Not sent to recipient yet' : 'Not sent yet', state: req.recipient_notified_at ? 'done' : 'waiting' },
    { label: 'Used', detail: req.used_at ? `${formatGiftCardUseDate(req.used_at)} WAT` : 'Not used yet', state: req.used_at ? 'done' : 'waiting' },
  ]
}

export function GiftCardDetailPage({ id, role }: { id: string; role: 'admin' | 'staff' | 'customer' }) {
  const team = role !== 'customer'
  const base = team ? `/${role}/gift-cards` : '/dashboard'
  const url = team ? `/api/admin/gift-cards/${encodeURIComponent(id)}` : `/api/gift-cards/${encodeURIComponent(id)}`
  const { data, error, isLoading, mutate } = useSWR(url, fetcher)
  const req = data?.request
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ error: boolean; text: string; title?: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const [status, setStatus] = useState('')
  const [note, setNote] = useState('')
  const [useStep, setUseStep] = useState<'idle' | 'mark' | 'undo'>('idle')
  const [useError, setUseError] = useState<string | null>(null)

  async function changeUse(action: 'mark_used' | 'undo_used', locationId?: string | null) {
    if (busy) return
    setBusy(true)
    setUseError(null)
    setFeedback(null)
    try {
      const result = await sendGiftCardUseAction(req!.id, action, locationId)
      if (result.request) await mutate({ request: result.request as unknown as GiftCardDetail }, false)
      setFeedback({ error: false, text: action === 'mark_used' ? 'Gift card marked as used.' : 'Use undone. The gift card is valid again.' })
      setUseStep('idle')
    } catch (e) {
      setUseError(e instanceof Error ? e.message : 'Something went wrong. Please retry.')
    } finally {
      await mutate()
      setBusy(false)
    }
  }

  async function update(action: string, extra: Record<string, unknown> = {}) {
    const sending = action === 'send_to_recipient'
    const response = await fetch('/api/admin/gift-cards', {
      method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: req!.id, action, ...extra }),
    }).catch(() => {
      throw new GiftCardActionError(role === 'staff'
        ? sending ? 'Could not deliver the gift card email.' : 'Could not update the request.'
        : sending ? 'Network error while sending email.' : 'Network error while updating status.', 'Network error')
    })
    const result = await response.json().catch(() => ({}))
    if (!response.ok) throw new GiftCardActionError(result.error || (role === 'staff'
      ? `HTTP ${response.status}`
      : sending ? 'Could not send gift card to recipient.' : 'Could not update status.'), sending ? 'Email failed' : 'Update failed')
    return result
  }

  async function act(action: 'send_to_recipient' | 'update_status', value?: string, saveNote = false) {
    if (busy) return
    setBusy(true)
    setFeedback(null)
    try {
      const result = await update(action, value ? { value } : {})
      // Keep the status response even if a separate note update fails.
      if (result.request) await mutate({ request: result.request }, false)
      if (saveNote && note.trim() !== (req?.notes || '').trim()) {
        try {
          await update('add_notes', { notes: note.trim() || null })
        } catch {
          throw new Error('Status saved, but the internal note was not saved. Please retry the note.')
        }
      }
      setFeedback({ error: false, title: role === 'staff' ? action === 'send_to_recipient' ? 'Gift card sent' : 'Updated' : undefined,
        text: action === 'send_to_recipient'
          ? role === 'staff' ? `Delivered to ${req!.recipient_email}.` : `Gift card email delivered to ${req!.recipient_email}.`
          : role === 'staff'
            ? result.recipientEmailSent ? `Marked as ${value} and emailed recipient.` : `Marked as ${value}.`
            : result.recipientEmailSent ? `Status updated to ${value} and gift card sent to ${req!.recipient_email}.` : `Status updated to ${value}.` })
      setEditing(false)
    } catch (e) {
      setFeedback({ error: true, title: role === 'staff' && e instanceof GiftCardActionError ? e.title : undefined,
        text: e instanceof Error ? e.message : role === 'staff'
          ? action === 'send_to_recipient' ? 'Could not deliver the gift card email.' : 'Could not update the request.'
          : action === 'send_to_recipient' ? 'Network error while sending email.' : 'Network error while updating status.' })
    } finally {
      await mutate()
      setBusy(false)
    }
  }

  if (isLoading) return <div role="status" className="flex items-center justify-center gap-2 py-24 text-sm text-gray-500"><Loader2 className="h-5 w-5 animate-spin text-primary" />Loading gift card…</div>
  if (error || !req) return <div className="mx-auto max-w-lg space-y-4 border border-gray-200 bg-white p-8 text-center">
    <AlertCircle className="mx-auto h-6 w-6 text-primary" />
    <h1 className="text-xl font-semibold">Unable to load request</h1>
    <p className="text-sm text-gray-500">{error?.message || 'Not found'}</p>
    <Button variant="outline" className="shadow-none" onClick={() => mutate()}>Try again</Button>
    <Link className="block text-sm font-medium text-primary" href={base}>Back to {team ? 'gift cards' : 'dashboard'}</Link>
  </div>

  const design = findGiftCardDesignById(req.design || req.design_name)
  const font = findGiftCardFontById(req.font)
  const occasion = getGiftCardOccasionMeta(req.occasion)
  const code = team ? req.verification_code || formatGiftCardSerial(req.id) : ''
  const verifyUrl = code ? buildGiftCardVerificationUrl(typeof window !== 'undefined' ? window.location.origin : 'https://dermaspaceng.com', code) : null
  const receipt = req.payment_reference ? `/dashboard/transactions/${encodeURIComponent(req.payment_reference)}` : null

  return <div className="mx-auto max-w-5xl space-y-4 pb-8 text-gray-900 [--primary:var(--derma-purple)]">
    <nav className="flex flex-wrap items-center justify-between gap-3 print:hidden" aria-label="Gift card navigation">
      <Link href={base} className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-primary"><ArrowLeft className="h-4 w-4" />{team ? 'Back to gift cards' : 'Back to dashboard'}</Link>
      {team && <div className="flex flex-wrap items-center gap-3">
        <GiftCardVerifyDialog userRole={role} initialCode={code} buttonLabel="Verify This Card" />
        <Link className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline" href={`${base}/verify?code=${encodeURIComponent(code)}`}>{role === 'admin' ? 'Open Admin Verifier' : 'Reception Verifier'}<ArrowUpRight className="h-3.5 w-3.5" /></Link>
      </div>}
    </nav>

    <article className="space-y-4">
      <DetailStage
        asideClassName="lg:grid-cols-[1fr_290px]"
        aside={
          <div className="mx-auto w-full max-w-[290px]">
            <GiftCardFlip
              front={<GiftCardPreview design={design} amountText={money(req.amount)} recipientName={req.recipient_name} senderName={req.sender_name} occasion={req.occasion} fontClassName={font.className} showStack={false} />}
              back={<GiftCardBackPreview design={design} verificationCode={code || null} verificationUrl={verifyUrl} senderName={req.sender_name} personalMessage={req.personal_message} fontClassName={font.className} />}
            />
          </div>
        }
      >
        <p className="text-xs sm:text-sm text-[#E9D5FF] [overflow-wrap:anywhere]">{team ? `Gift card request #${req.id}` : `Gift Card Request - ₦${req.amount.toLocaleString()}`}</p>
        <h1 className="mt-2 lg:mt-3"><span className="block text-xs text-[#E9D5FF]">Presented To</span>{' '}<span className={`mt-0.5 block text-xl sm:text-2xl font-semibold leading-tight tracking-tight [overflow-wrap:anywhere] ${font.className}`}>{req.recipient_name}</span></h1>
        <p className="mt-2.5 text-sm text-[#E9D5FF] [overflow-wrap:anywhere]"><span className="mr-2">Amount</span><span className="text-base font-semibold tabular-nums text-white">{money(req.amount)}</span>{req.sender_name ? <span className="mt-1 block text-xs sm:text-sm">{role === 'staff' ? 'From (sender)' : 'Sender'}{' '}{req.sender_name}</span> : null}</p>
      </DetailStage>

      <DetailPanel title={team ? 'Status' : 'Progress'} action={team && <Button className="rounded-full px-4 shadow-none" onClick={() => { setStatus(req.status); setNote(req.notes || ''); setEditing(true) }}>Update status</Button>}>
        <DetailSteps label="Gift card progress" steps={giftJourney(req, role)} />
        {team && <div className="mt-4 border-t border-gray-100 pt-4 print:hidden">
          <p className="mb-2.5 text-xs font-medium text-gray-500">Update status</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Update status">{STATUSES.map(s => <Button key={s} variant="outline" disabled={busy || req.status === s || (Boolean(req.used_at) && s !== 'approved' && s !== 'completed')} aria-pressed={req.status === s} className={`rounded-full px-4 capitalize shadow-none ${req.status === s ? 'border-[#F3E8F7] bg-[#F3E8F7] text-[#5A1D6A] disabled:opacity-100' : ''}`} onClick={() => act('update_status', s)}>{s}</Button>)}</div>
        </div>}
        {team && <div className="mt-4 border-t border-gray-100 pt-4 print:hidden" data-testid="gift-card-use">
          <p className="mb-2.5 text-xs font-medium text-gray-500">Gift card use</p>
          {useStep === 'mark' ? <GiftCardUseConfirm amountText={money(req.amount)} recipientName={req.recipient_name} busy={busy} error={useError} onConfirm={locationId => void changeUse('mark_used', locationId)} onCancel={() => { setUseStep('idle'); setUseError(null) }} />
          : useStep === 'undo' ? <div role="group" aria-label="Confirm undo" className="space-y-3 rounded-xl border border-[#7B2D8E]/30 bg-white p-3.5">
            <div><p className="text-sm font-semibold text-gray-900">Undo this use?</p><p className="mt-0.5 text-xs sm:text-sm text-gray-600">The gift card becomes valid again. This is recorded in the activity log.</p></div>
            {useError && <p role="alert" className="text-xs sm:text-sm text-derma-950 font-semibold">{useError}</p>}
            <div className="grid grid-cols-2 gap-2 sm:max-w-xs"><Button variant="outline" className="rounded-full shadow-none" disabled={busy} onClick={() => { setUseStep('idle'); setUseError(null) }}>Cancel</Button><Button className="rounded-full shadow-none" disabled={busy} onClick={() => void changeUse('undo_used')}>{busy ? 'Saving…' : 'Yes, undo'}</Button></div>
          </div>
          : req.used_at ? <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs sm:text-sm font-medium text-gray-900"><span className="mr-2 inline-flex rounded-full bg-[#F3E8F7] px-2.5 py-0.5 text-xs font-semibold text-[#5A1D6A]">Used</span>{describeGiftCardUse({ usedAt: req.used_at, usedByName: req.used_by_name, usedLocation: req.used_location })}</p>
            {role === 'admin' && <Button variant="outline" className="rounded-full px-4 shadow-none" disabled={busy} onClick={() => { setFeedback(null); setUseStep('undo') }}>Undo use</Button>}
          </div>
          : req.payment_status === 'paid' && (req.status === 'approved' || req.status === 'completed') ? <Button className="h-10 w-full gap-2 rounded-full px-5 shadow-none sm:w-auto" disabled={busy} onClick={() => { setFeedback(null); setUseStep('mark') }}><CheckCircle2 className="h-4 w-4" />Mark as used</Button>
          : <p className="text-xs sm:text-sm text-gray-600">Can be marked as used once it is paid and approved.</p>}
        </div>}
        {feedback && <div role={feedback.error ? 'alert' : 'status'} className={`mt-4 flex items-start gap-2 rounded-xl p-3 text-xs sm:text-sm ${feedback.error ? 'bg-derma-200 text-derma-950 font-semibold' : 'bg-[#F3E8F7] text-[#5A1D6A]'}`}>{feedback.error ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}<div>{feedback.title && <p className="font-semibold">{feedback.title}</p>}{feedback.text}</div></div>}
      </DetailPanel>

      <div className={`grid gap-4 ${req.personal_message ? 'lg:grid-cols-[1.35fr_1fr]' : ''}`}>
        {req.personal_message && <section className="flex min-w-0 flex-col justify-between gap-4 rounded-2xl bg-[#F3E8F7] p-4 text-[#3D1048] sm:p-5">
          <div><h2 className="text-xs sm:text-sm font-medium text-[#5A1D6A]">Personal message</h2><p className={`mt-2 whitespace-pre-wrap leading-relaxed [overflow-wrap:anywhere] ${req.personal_message.length > 220 ? 'text-sm' : 'text-base sm:text-[17px]'} ${font.className}`}>{role === 'admin' ? `"${req.personal_message}"` : req.personal_message}</p></div>
          {req.sender_name && <p className="flex items-center gap-2 text-sm font-medium"><span aria-hidden className="inline-flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#E9D5FF] text-[10px] font-semibold text-[#5A1D6A]"><UserAvatar avatarUrl={req.sender_avatar_url} role={req.sender_role} gender={req.sender_gender} sizePx={48} fallback={req.sender_name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase() || '–'} imgClassName="h-full w-full object-cover" /></span><span>{req.sender_name}</span></p>}
        </section>}
        <DetailPanel title="People">
          <div className={`grid gap-4 sm:grid-cols-2 ${req.personal_message ? 'lg:grid-cols-1' : ''}`}>
            <Person
              role="Recipient"
              name={req.recipient_name}
              lines={role === 'admin' ? [req.recipient_email || 'N/A', req.recipient_phone || 'N/A'] : [req.recipient_email, req.recipient_phone]}
              avatarUrl={req.recipient_avatar_url}
              accountRole={req.recipient_role}
              gender={req.recipient_gender}
            />
            <Person
              role={role === 'staff' ? 'From (sender)' : 'Sender'}
              name={req.sender_name}
              lines={[req.sender_email || (role === 'admin' ? 'N/A' : '—')]}
              avatarUrl={req.sender_avatar_url}
              accountRole={req.sender_role}
              gender={req.sender_gender}
            />
          </div>
        </DetailPanel>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <DetailPanel title={role === 'admin' ? 'Delivery & Recipient Email' : 'Delivery'}>
          <dl><DetailField label="Method"><span className="capitalize">{req.delivery_method || 'email'}</span></DetailField><DetailField label="Scheduled for">{deliveryDate(req.delivery_date)}</DetailField><DetailField label="Recipient Email">{req.recipient_notified_at ? `${role === 'admin' ? 'Sent on' : 'Sent'} ${date(req.recipient_notified_at)} WAT` : role === 'admin' ? 'Not sent to recipient yet' : 'Not sent yet'}</DetailField></dl>
          {team && req.recipient_email && !req.used_at && <Button variant="outline" className="mt-4 w-full gap-2 rounded-full border-primary/30 text-primary shadow-none" disabled={busy} onClick={() => act('send_to_recipient')}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{busy ? 'Sending…' : req.recipient_notified_at ? 'Resend to Recipient' : 'Send to Recipient'}</Button>}
        </DetailPanel>
        <DetailPanel title={role === 'admin' ? 'Payment & Invoice' : 'Payment'}>
          <dl><DetailField label="Status"><span className="capitalize">{req.payment_status || 'Not recorded'}</span></DetailField><DetailField label={role === 'admin' ? 'Method:' : 'Method'}><span className="capitalize">{req.payment_method?.replaceAll('_', ' ') || 'Not recorded'}</span></DetailField><DetailField label={role === 'admin' ? 'Invoice:' : role === 'staff' ? 'Invoice / Ref' : 'Invoice'}>{req.invoice_number}</DetailField><DetailField label={role === 'admin' ? 'Reference:' : 'Reference'}>{req.payment_reference}</DetailField></dl>
          {receipt && <Link href={receipt} className="mt-4 inline-flex items-center gap-1 text-xs sm:text-sm font-medium text-primary hover:underline">View receipt<ArrowUpRight className="h-3.5 w-3.5" /></Link>}
        </DetailPanel>
        <DetailPanel title={role === 'admin' ? 'Chosen card style' : role === 'customer' ? 'Card Style' : 'Card design'} className="md:col-span-2 lg:col-span-1">
          <dl><DetailField label={role === 'admin' ? 'Colour & Design' : role === 'customer' ? 'Card Style' : 'Colour'}><span className="inline-flex items-center gap-2"><span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: design.surfaceHex }} />{req.design_name || design.name}</span></DetailField><DetailField label={role === 'admin' ? 'Occasion Theme' : role === 'staff' ? 'Theme' : 'Occasion'}>{role === 'staff' ? occasion.editionLabel : req.occasion || 'Standard'}{team && <span className="mt-0.5 block text-xs text-gray-500">{role === 'staff' ? req.occasion || 'Standard' : occasion.editionLabel}</span>}</DetailField>{!team && <DetailField label="Edition">{occasion.editionLabel}</DetailField>}<DetailField label={role === 'admin' ? 'Font Style' : 'Font'}><span className={font.className}>{req.font_name || font.name}{role === 'admin' && <span className="font-normal text-gray-400"> (Aa)</span>}</span></DetailField>{team && <DetailField label={role === 'admin' ? 'Palette Hex' : 'Palette'}>{design.surfaceHex}</DetailField>}</dl>
        </DetailPanel>
      </div>

      {team && (req.notes || req.assigned_first_name) && <DetailPanel title="Team details"><dl><DetailField label="Assigned to">{req.assigned_first_name ? <span className="inline-flex items-center gap-2"><span aria-hidden className="inline-flex h-6 w-6 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[#F3E8F7] text-[10px] font-semibold text-[#5A1D6A]"><UserAvatar avatarUrl={req.assigned_avatar_url} firstName={req.assigned_first_name} lastName={req.assigned_last_name} role={req.assigned_role} gender={req.assigned_gender} sizePx={48} fallback="–" imgClassName="h-full w-full object-cover" /></span><span>{[req.assigned_first_name, req.assigned_last_name].filter(Boolean).join(' ')}</span></span> : null}</DetailField></dl>{req.notes && <div className="mt-3 border-t border-gray-100 pt-3"><h3 className="text-xs font-medium text-gray-500">Internal notes</h3><p className="mt-1 max-w-[70ch] whitespace-pre-wrap text-xs sm:text-sm font-medium text-gray-900 [overflow-wrap:anywhere]">{req.notes}</p></div>}</DetailPanel>}

      {team && <details className="group rounded-2xl border border-gray-200 bg-white">
        <summary className="flex cursor-pointer list-none items-center gap-3 rounded-2xl px-4 py-3 focus-visible:outline-2 focus-visible:outline-primary sm:px-5 sm:py-3.5 [&::-webkit-details-marker]:hidden"><Printer className="h-4 w-4 shrink-0 text-primary" aria-hidden /><span className="min-w-0 flex-1 text-sm sm:text-base font-semibold tracking-tight">Print studio &amp; verification code</span><ChevronDown className="h-4 w-4 shrink-0 text-gray-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden /></summary>
        <div className="px-3 pb-3 sm:px-5 sm:pb-5"><GiftCardPrintStudio id={req.id} verificationCode={code} amount={req.amount} designId={req.design || design.id} designName={req.design_name || design.name} occasion={req.occasion} fontId={req.font || font.id} fontName={req.font_name || font.name} recipientName={req.recipient_name} senderName={req.sender_name} personalMessage={req.personal_message} issuedAt={req.created_at} verifyBasePath={`${base}/verify`} /></div>
      </details>}
    </article>
    {team && <Dialog open={editing} onOpenChange={open => { if (!busy) setEditing(open) }}>
      <DialogContent className="border-gray-200 bg-white shadow-none [--primary:var(--derma-purple)]">
        <DialogHeader><DialogTitle>Update gift card request</DialogTitle><DialogDescription>Mark as pending, processing, approved, completed or rejected.</DialogDescription></DialogHeader>
        <label className="space-y-2 text-sm font-medium">New status<select className="block h-10 w-full rounded-md border border-gray-200 bg-white px-3 shadow-none" value={status} onChange={e => setStatus(e.target.value)}>{STATUSES.map(s => <option key={s} value={s}>{s[0].toUpperCase() + s.slice(1)}</option>)}</select></label>
        <label className="space-y-2 text-sm font-medium">Internal note (optional)<Textarea placeholder="Notes only visible to staff..." className="mt-2 shadow-none" value={note} onChange={e => setNote(e.target.value)} rows={4} /></label>
        {feedback?.error && <p role="alert" className="text-sm text-derma-950 font-semibold">{feedback.text}</p>}
        <DialogFooter><Button variant="outline" className="shadow-none" disabled={busy} onClick={() => setEditing(false)}>Cancel</Button><Button className="shadow-none" disabled={busy || !status} onClick={() => act('update_status', status, true)}>{busy ? 'Saving…' : 'Update'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>}
  </div>
}
