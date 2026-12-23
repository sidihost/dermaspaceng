'use client'

import { useState } from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, AlertCircle, Check, CheckCircle2, ChevronDown, Loader2, Send, Printer, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { GiftCardFlip } from '@/components/gift-cards/gift-card-flip'
import { GiftCardBackPreview, GiftCardPreview } from '@/components/gift-cards/gift-card-preview'
import { GiftCardPrintStudio } from '@/components/gift-cards/gift-card-print-studio'
import { GiftCardVerifyDialog } from '@/components/gift-cards/gift-card-verify-dialog'
import { findGiftCardDesignById, findGiftCardFontById, getGiftCardOccasionMeta } from '@/lib/gift-card-templates'
import { buildGiftCardVerificationUrl, formatGiftCardSerial } from '@/lib/gift-card-code-helpers'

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
}

const STATUSES = ['pending', 'processing', 'approved', 'rejected', 'completed']
const money = (value: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(value)
const date = (value?: string | null) => value ? new Date(value).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Lagos' }) : 'Not scheduled'
const deliveryDate = (value: string | null) => value ? new Date(value).toLocaleDateString('en-NG', { dateStyle: 'medium', timeZone: 'Africa/Lagos' }) : 'Not scheduled'
const fetcher = async (url: string): Promise<{ request: GiftCardDetail }> => {
  const response = await fetch(url, { credentials: 'include', cache: 'no-store' })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Could not load gift card.')
  return data
}

function Panel({ title, action, children, className = '' }: { title: string; action?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return <section className={`min-w-0 rounded-3xl border border-gray-200 bg-white p-5 sm:p-8 ${className}`}>
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 sm:mb-6"><h2 className="text-lg font-semibold tracking-tight text-gray-900">{title}</h2>{action}</div>
    {children}
  </section>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="flex min-w-0 items-baseline justify-between gap-6 border-t border-gray-100 py-3 first:border-t-0 first:pt-0 last:pb-0"><dt className="shrink-0 text-sm text-gray-500">{label}</dt><dd className="min-w-0 text-right text-sm font-medium text-gray-900 [overflow-wrap:anywhere]">{children || '—'}</dd></div>
}

function Person({ role, name, lines }: { role: string; name: string | null; lines: (string | null)[] }) {
  const initials = (name || '').trim().split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase()
  return <div className="flex min-w-0 items-start gap-4">
    <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-[#F3E8F7] text-sm font-semibold text-[#5A1D6A]">{initials || '–'}</span>
    <div className="min-w-0"><p className="text-sm text-gray-500">{role}</p><p className="font-semibold text-gray-900 [overflow-wrap:anywhere]">{name || '—'}</p>{lines.filter(Boolean).map(line => <p key={line} className="mt-1 text-sm text-gray-600 [overflow-wrap:anywhere]">{line}</p>)}</div>
  </div>
}

type Step = { label: string; detail: string; state: 'done' | 'waiting' | 'stopped' }

function giftJourney(req: GiftCardDetail): Step[] {
  const paid = req.payment_status === 'paid'
  const approved = req.status === 'approved' || req.status === 'completed'
  const rejected = req.status === 'rejected'
  const paymentStopped = ['failed', 'cancelled', 'refunded'].includes(req.payment_status || '')
  return [
    { label: 'Order placed', detail: `${date(req.created_at)} WAT`, state: 'done' },
    { label: 'Payment', detail: paid ? 'Paid' : (req.payment_status || 'Not recorded').replaceAll('_', ' '), state: paid ? 'done' : paymentStopped ? 'stopped' : 'waiting' },
    { label: 'Approval', detail: req.status === 'pending' ? 'Waiting for review' : req.status, state: approved ? 'done' : rejected ? 'stopped' : 'waiting' },
    { label: 'Sent to recipient', detail: req.recipient_notified_at ? `${date(req.recipient_notified_at)} WAT` : req.delivery_date ? `Planned for ${deliveryDate(req.delivery_date)}` : 'Not sent yet', state: req.recipient_notified_at ? 'done' : 'waiting' },
  ]
}

function Journey({ steps }: { steps: Step[] }) {
  return <ol aria-label="Gift card progress" className="grid lg:grid-cols-4">
    {steps.map((step, i) => {
      const line = step.state === 'done' && steps[i + 1]?.state === 'done' ? 'bg-primary' : 'bg-gray-200'
      return <li key={step.label} className="relative flex gap-4 pb-7 last:pb-0 lg:block lg:pb-0 lg:pr-6">
        {i < steps.length - 1 && <><span aria-hidden className={`absolute bottom-0 left-[17px] top-9 w-0.5 lg:hidden ${line}`} /><span aria-hidden className={`absolute left-9 right-0 top-[17px] hidden h-0.5 lg:block ${line}`} /></>}
        <span aria-hidden className={`relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${step.state === 'done' ? 'bg-primary text-white' : step.state === 'stopped' ? 'bg-red-600 text-white' : 'border-2 border-gray-200 bg-white'}`}>
          {step.state === 'done' ? <Check className="h-4 w-4" strokeWidth={3} /> : step.state === 'stopped' ? <X className="h-4 w-4" strokeWidth={3} /> : <span className="h-2 w-2 rounded-full bg-gray-300" />}
        </span>
        <div className="min-w-0 lg:mt-4"><p className="font-semibold text-gray-900">{step.label}<span className="sr-only">{step.state === 'done' ? ', done' : step.state === 'stopped' ? ', stopped' : ', waiting'}</span></p><p className="mt-0.5 text-sm text-gray-500 first-letter:uppercase">{step.detail}</p></div>
      </li>
    })}
  </ol>
}

export function GiftCardDetailPage({ id, role }: { id: string; role: 'admin' | 'staff' | 'customer' }) {
  const team = role !== 'customer'
  const base = team ? `/${role}/gift-cards` : '/dashboard'
  const url = team ? `/api/admin/gift-cards/${encodeURIComponent(id)}` : `/api/gift-cards/${encodeURIComponent(id)}`
  const { data, error, isLoading, mutate } = useSWR(url, fetcher)
  const req = data?.request
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ error: boolean; text: string } | null>(null)
  const [editing, setEditing] = useState(false)
  const [status, setStatus] = useState('')
  const [note, setNote] = useState('')

  async function update(action: string, extra: Record<string, unknown> = {}) {
    const response = await fetch('/api/admin/gift-cards', {
      method: 'PUT', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ requestId: req!.id, action, ...extra }),
    })
    const result = await response.json()
    if (!response.ok) throw new Error(result.error || 'Could not update gift card.')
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
      setFeedback({ error: false, text: action === 'send_to_recipient'
        ? `Gift card sent to ${req!.recipient_email}.`
        : `Status updated to ${value}.${result.recipientEmailSent ? ' The recipient was emailed.' : ''}` })
      setEditing(false)
    } catch (e) {
      setFeedback({ error: true, text: e instanceof Error ? e.message : 'Something went wrong. Please retry.' })
    } finally {
      await mutate()
      setBusy(false)
    }
  }

  if (isLoading) return <div role="status" className="flex items-center justify-center gap-2 py-24 text-sm text-gray-500"><Loader2 className="h-5 w-5 animate-spin text-primary" />Loading gift card…</div>
  if (error || !req) return <div className="mx-auto max-w-lg space-y-4 border border-gray-200 bg-white p-8 text-center">
    <AlertCircle className="mx-auto h-6 w-6 text-primary" />
    <h1 className="text-xl font-semibold">Gift card unavailable</h1>
    <p className="text-sm text-gray-500">{error?.message || 'Gift card not found.'}</p>
    <Button variant="outline" className="shadow-none" onClick={() => mutate()}>Try again</Button>
    <Link className="block text-sm font-medium text-primary" href={base}>Back to {team ? 'gift cards' : 'dashboard'}</Link>
  </div>

  const design = findGiftCardDesignById(req.design || req.design_name)
  const font = findGiftCardFontById(req.font)
  const occasion = getGiftCardOccasionMeta(req.occasion)
  const code = team ? req.verification_code || formatGiftCardSerial(req.id) : ''
  const verifyUrl = code ? buildGiftCardVerificationUrl(typeof window !== 'undefined' ? window.location.origin : 'https://dermaspaceng.com', code) : null
  const receipt = req.payment_reference ? `/dashboard/transactions/${encodeURIComponent(req.payment_reference)}` : null

  return <div className="mx-auto max-w-6xl space-y-4 pb-10 sm:space-y-5 text-gray-900 [--primary:var(--derma-purple)]">
    <nav className="flex flex-wrap items-center justify-between gap-3 print:hidden" aria-label="Gift card navigation">
      <Link href={base} className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-primary"><ArrowLeft className="h-4 w-4" />{team ? 'Gift cards' : 'Back to dashboard'}</Link>
      {team && <div className="flex flex-wrap items-center gap-3">
        <GiftCardVerifyDialog userRole={role} initialCode={code} buttonLabel="Verify this card" />
        <Link className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline" href={`${base}/verify?code=${encodeURIComponent(code)}`}>{role === 'admin' ? 'Open Admin Verifier' : 'Reception Verifier'}<ArrowUpRight className="h-3.5 w-3.5" /></Link>
      </div>}
    </nav>

    <article className="space-y-4 sm:space-y-5">
      <header className="relative overflow-hidden rounded-3xl bg-[#3D1048] text-white">
        {/* The card's own curve, scaled up to the whole stage */}
        <svg aria-hidden viewBox="0 0 1000 500" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block">
          <path d="M470 0 H1000 V500 H470 C400 390 400 110 470 0Z" fill="#4A1558" />
          <path d="M760 0 H1000 V500 H760 C690 390 690 110 760 0Z" fill="#5A1D6A" />
        </svg>
        <svg aria-hidden viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full lg:hidden">
          <path d="M0 58 C30 46 70 46 100 58 V100 H0Z" fill="#4A1558" />
          <path d="M0 82 C30 70 70 70 100 82 V100 H0Z" fill="#5A1D6A" />
        </svg>
        <div className="relative grid items-center gap-7 px-5 pb-6 pt-7 sm:p-10 lg:grid-cols-[1fr_1.25fr] lg:gap-14 lg:p-14">
          <div className="min-w-0">
            <p className="text-sm text-[#E9D5FF] [overflow-wrap:anywhere]">{team ? 'Gift card request' : 'Your gift card'} #{req.id}</p>
            <h1 className="mt-4 lg:mt-8"><span className="block text-lg text-[#E9D5FF]">A gift for</span>{' '}<span className={`mt-1 block text-[40px] font-semibold leading-[1.08] tracking-tight [overflow-wrap:anywhere] lg:text-[60px] ${font.className}`}>{req.recipient_name}</span></h1>
            <div className="mt-6 flex flex-wrap items-start justify-between gap-x-6 gap-y-4 border-t border-[#E9D5FF]/20 pt-5 lg:mt-10 lg:pt-7">
              <div><p className="text-sm text-[#E9D5FF]">Gift card value</p><p className="mt-1 text-3xl font-semibold leading-9 tracking-tight tabular-nums lg:text-[40px] lg:leading-[50px]">{money(req.amount)}</p></div>
              <div className="min-w-0"><p className="text-sm text-[#E9D5FF]">From</p><p className="mt-1 text-lg font-medium leading-9 lg:text-xl lg:leading-[50px] [overflow-wrap:anywhere]">{req.sender_name || '—'}</p></div>
            </div>
          </div>
          <GiftCardFlip
            front={<GiftCardPreview design={design} amountText={money(req.amount)} recipientName={req.recipient_name} senderName={req.sender_name} occasion={req.occasion} fontClassName={font.className} showStack={false} />}
            back={<GiftCardBackPreview design={design} verificationCode={code || null} verificationUrl={verifyUrl} senderName={req.sender_name} personalMessage={req.personal_message} fontClassName={font.className} />}
          />
        </div>
      </header>

      <Panel title="Request status" action={team && <Button className="rounded-full shadow-none" onClick={() => { setStatus(req.status); setNote(req.notes || ''); setEditing(true) }}>Update request</Button>}>
        <Journey steps={giftJourney(req)} />
        {team && <div className="mt-7 border-t border-gray-100 pt-5 print:hidden">
          <p className="mb-3 text-sm text-gray-500">Set status</p>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Update status">{STATUSES.map(s => <Button key={s} variant="outline" disabled={busy || req.status === s} aria-pressed={req.status === s} className={`rounded-full capitalize shadow-none ${req.status === s ? 'border-[#F3E8F7] bg-[#F3E8F7] text-[#5A1D6A] disabled:opacity-100' : ''}`} onClick={() => act('update_status', s)}>{s}</Button>)}</div>
        </div>}
        {feedback && <div role={feedback.error ? 'alert' : 'status'} className={`mt-5 flex items-start gap-2 rounded-xl p-4 text-sm ${feedback.error ? 'bg-red-50 text-red-700' : 'bg-[#F3E8F7] text-[#5A1D6A]'}`}>{feedback.error ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}{feedback.text}</div>}
      </Panel>

      <div className={`grid gap-4 sm:gap-5 ${req.personal_message ? 'lg:grid-cols-[1.35fr_1fr]' : ''}`}>
        {req.personal_message && <section className="flex min-w-0 flex-col justify-between gap-8 rounded-3xl bg-[#F3E8F7] p-6 text-[#3D1048] sm:p-10">
          <div><h2 className="text-sm text-[#5A1D6A]">Personal message</h2><p className={`mt-4 whitespace-pre-wrap leading-[1.4] [overflow-wrap:anywhere] ${req.personal_message.length > 220 ? 'text-lg' : 'text-2xl lg:text-[32px]'} ${font.className}`}>{req.personal_message}</p></div>
          {req.sender_name && <p className="font-medium">{req.sender_name}</p>}
        </section>}
        <Panel title="People">
          <div className={`grid gap-6 sm:grid-cols-2 ${req.personal_message ? 'lg:grid-cols-1' : ''}`}>
            <Person role="Recipient" name={req.recipient_name} lines={[req.recipient_email, req.recipient_phone]} />
            <Person role="Sender" name={req.sender_name} lines={[req.sender_email]} />
          </div>
        </Panel>
      </div>

      <div className="grid gap-4 sm:gap-5 md:grid-cols-2 lg:grid-cols-3">
        <Panel title="Delivery">
          <dl><Field label="Method"><span className="capitalize">{req.delivery_method || 'email'}</span></Field><Field label="Scheduled for">{deliveryDate(req.delivery_date)}</Field><Field label="Recipient emailed">{req.recipient_notified_at ? `${date(req.recipient_notified_at)} WAT` : 'Not yet'}</Field></dl>
          {team && req.recipient_email && <Button variant="outline" className="mt-5 w-full gap-2 rounded-full border-primary/30 text-primary shadow-none" disabled={busy} onClick={() => act('send_to_recipient')}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{req.recipient_notified_at ? 'Resend to recipient' : 'Send to recipient'}</Button>}
        </Panel>
        <Panel title="Payment">
          <dl><Field label="Status"><span className="capitalize">{req.payment_status || 'Not recorded'}</span></Field><Field label="Method"><span className="capitalize">{req.payment_method?.replaceAll('_', ' ') || 'Not recorded'}</span></Field><Field label="Invoice">{req.invoice_number}</Field><Field label="Reference">{req.payment_reference}</Field></dl>
          {receipt && <Link href={receipt} className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">View payment receipt<ArrowUpRight className="h-4 w-4" /></Link>}
        </Panel>
        <Panel title="Card design" className="md:col-span-2 lg:col-span-1">
          <dl><Field label="Colour"><span className="inline-flex items-center gap-2"><span aria-hidden className="h-3.5 w-3.5 shrink-0 rounded-full" style={{ backgroundColor: design.surfaceHex }} />{req.design_name || design.name}</span></Field><Field label="Occasion">{req.occasion || 'Standard'}</Field><Field label="Edition">{occasion.editionLabel}</Field><Field label="Lettering"><span className={font.className}>{req.font_name || font.name}</span></Field>{team && <Field label="Palette">{design.surfaceHex}</Field>}</dl>
        </Panel>
      </div>

      {team && (req.notes || req.assigned_first_name) && <Panel title="Team details"><dl><Field label="Assigned to">{[req.assigned_first_name, req.assigned_last_name].filter(Boolean).join(' ')}</Field></dl>{req.notes && <div className="mt-3 border-t border-gray-100 pt-3"><h3 className="text-sm text-gray-500">Internal notes</h3><p className="mt-1 max-w-[70ch] whitespace-pre-wrap text-sm font-medium text-gray-900 [overflow-wrap:anywhere]">{req.notes}</p></div>}</Panel>}

      {team && <details className="group rounded-3xl border border-gray-200 bg-white">
        <summary className="flex cursor-pointer list-none items-center gap-4 rounded-3xl p-5 focus-visible:outline-2 focus-visible:outline-primary sm:px-8 sm:py-6 [&::-webkit-details-marker]:hidden"><Printer className="h-5 w-5 shrink-0 text-primary" aria-hidden /><span className="min-w-0 flex-1 text-lg font-semibold tracking-tight">Print studio &amp; verification code</span><ChevronDown className="h-5 w-5 shrink-0 text-gray-500 transition-transform group-open:rotate-180 motion-reduce:transition-none" aria-hidden /></summary>
        <div className="px-3 pb-3 sm:px-8 sm:pb-8"><GiftCardPrintStudio id={req.id} verificationCode={code} amount={req.amount} designId={req.design || design.id} designName={req.design_name || design.name} occasion={req.occasion} fontId={req.font || font.id} fontName={req.font_name || font.name} recipientName={req.recipient_name} senderName={req.sender_name} personalMessage={req.personal_message} issuedAt={req.created_at} verifyBasePath={`${base}/verify`} /></div>
      </details>}
    </article>
    {team && <Dialog open={editing} onOpenChange={open => { if (!busy) setEditing(open) }}>
      <DialogContent className="border-gray-200 bg-white shadow-none [--primary:var(--derma-purple)]">
        <DialogHeader><DialogTitle>Update gift card request</DialogTitle><DialogDescription>Change the status and add a note visible only to the team.</DialogDescription></DialogHeader>
        <label className="space-y-2 text-sm font-medium">New status<select className="block h-10 w-full rounded-md border border-gray-200 bg-white px-3 shadow-none" value={status} onChange={e => setStatus(e.target.value)}>{STATUSES.map(s => <option key={s} value={s}>{s}</option>)}</select></label>
        <label className="space-y-2 text-sm font-medium">Internal note (optional)<Textarea className="mt-2 shadow-none" value={note} onChange={e => setNote(e.target.value)} rows={4} /></label>
        {feedback?.error && <p role="alert" className="text-sm text-red-700">{feedback.text}</p>}
        <DialogFooter><Button variant="outline" className="shadow-none" disabled={busy} onClick={() => setEditing(false)}>Cancel</Button><Button className="shadow-none" disabled={busy || !status} onClick={() => act('update_status', status, true)}>{busy ? 'Saving…' : 'Save changes'}</Button></DialogFooter>
      </DialogContent>
    </Dialog>}
  </div>
}
