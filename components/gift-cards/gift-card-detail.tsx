'use client'

import { useState } from 'react'
import useSWR from 'swr'
import Link from 'next/link'
import { ArrowLeft, ArrowUpRight, AlertCircle, CheckCircle2, Loader2, Send, Printer, Gift, Mail, User, Clock, CreditCard } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog'
import { Textarea } from '@/components/ui/textarea'
import { GiftCardPreview } from '@/components/gift-cards/gift-card-preview'
import { GiftCardPrintStudio } from '@/components/gift-cards/gift-card-print-studio'
import { GiftCardVerifyDialog } from '@/components/gift-cards/gift-card-verify-dialog'
import { findGiftCardDesignById, findGiftCardFontById, getGiftCardOccasionMeta } from '@/lib/gift-card-templates'
import { formatGiftCardSerial } from '@/lib/gift-card-code-helpers'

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

function Section({ title, icon: Icon, children }: { title: string; icon: typeof Gift; children: React.ReactNode }) {
  return <section className="min-w-0 space-y-5 border-t border-gray-200 py-6">
    <h2 className="flex items-center gap-2 text-base font-semibold text-gray-900"><Icon className="h-4 w-4 text-primary" aria-hidden />{title}</h2>
    {children}
  </section>
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <div className="min-w-0 space-y-1"><dt className="text-xs text-gray-500">{label}</dt><dd className="break-words text-sm text-gray-900 [overflow-wrap:anywhere]">{children || '—'}</dd></div>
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
  const receipt = req.payment_reference ? `/dashboard/transactions/${encodeURIComponent(req.payment_reference)}` : null

  return <div className="mx-auto max-w-6xl space-y-6 pb-10 text-gray-900 [--primary:var(--derma-purple)]">
    <nav className="flex flex-wrap items-center justify-between gap-3 print:hidden" aria-label="Gift card navigation">
      <Link href={base} className="inline-flex items-center gap-2 text-sm text-gray-500 hover:text-primary"><ArrowLeft className="h-4 w-4" />{team ? 'Gift cards' : 'Back to dashboard'}</Link>
      {team && <div className="flex flex-wrap items-center gap-3">
        <GiftCardVerifyDialog userRole={role} initialCode={code} buttonLabel="Verify this card" />
        <Link className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline" href={`${base}/verify?code=${encodeURIComponent(code)}`}>{role === 'admin' ? 'Open Admin Verifier' : 'Reception Verifier'}<ArrowUpRight className="h-3.5 w-3.5" /></Link>
      </div>}
    </nav>

    <article className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-none">
      <header className="flex flex-wrap items-start justify-between gap-3 border-b border-gray-100 px-5 py-5 sm:px-8">
        <div><p className="mb-1 text-xs text-gray-500">{team ? 'Gift card request' : 'Your gift card'}</p><h1 className="text-2xl font-semibold tracking-tight">A gift for {req.recipient_name}</h1></div>
        <span className="max-w-full break-all rounded-lg bg-gray-50 px-3 py-2 font-mono text-xs text-gray-500">#{req.id}</span>
      </header>

      <div className="grid items-center gap-8 bg-gray-50/60 px-5 py-8 sm:px-8 lg:grid-cols-[1.4fr_1fr] lg:gap-12 lg:py-10">
        <div className="mx-auto w-full max-w-xl">
          <GiftCardPreview design={design} amountText={money(req.amount)} recipientName={req.recipient_name} senderName={req.sender_name} occasion={req.occasion} fontClassName={font.className} showStack={false} />
        </div>
        <div className="space-y-5">
          <div><p className="text-sm text-gray-500">Gift card value</p><p className="mt-1 text-4xl font-semibold tracking-tight text-primary tabular-nums">{money(req.amount)}</p></div>
          <p className="text-sm leading-relaxed text-gray-600">From <span className="font-medium text-gray-900">{req.sender_name || '—'}</span> to <span className="font-medium text-gray-900">{req.recipient_name}</span></p>
          <dl className="grid grid-cols-2 gap-4 border-t border-gray-200 pt-4">
            <Field label="Chosen design"><span className="inline-flex items-center gap-2"><span className="h-3 w-3 shrink-0 rounded-full border border-black/10" style={{ backgroundColor: design.surfaceHex }} />{req.design_name || design.name}</span></Field>
            <Field label="Occasion">{req.occasion || 'Standard'} · {occasion.editionLabel}</Field>
            <Field label="Typography"><span className={font.className}>{req.font_name || font.name}</span></Field>
            <Field label="Palette"><span className="font-mono text-xs">{design.surfaceHex}</span></Field>
          </dl>
        </div>
      </div>

      {team && <details className="group border-t border-gray-200 px-5 py-4 sm:px-8">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-medium text-primary"><span className="inline-flex items-center gap-2"><Printer className="h-4 w-4" />Print studio &amp; verification code</span><span className="text-xs group-open:hidden">Open studio +</span><span className="hidden text-xs group-open:inline">Close −</span></summary>
        <div className="pt-5"><GiftCardPrintStudio id={req.id} verificationCode={code} amount={req.amount} designId={req.design || design.id} designName={req.design_name || design.name} occasion={req.occasion} fontId={req.font || font.id} fontName={req.font_name || font.name} recipientName={req.recipient_name} senderName={req.sender_name} personalMessage={req.personal_message} issuedAt={req.created_at} verifyBasePath={`${base}/verify`} /></div>
      </details>}

      <div className="px-5 sm:px-8">
        <Section title="Request status" icon={Clock}>
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3"><span className="h-2 w-2 rounded-full bg-primary" /><p className="font-medium capitalize text-primary">{req.status}</p><span className="text-xs text-gray-500">Submitted {date(req.created_at)} WAT</span></div>
            {team && <Button className="shadow-none" onClick={() => { setStatus(req.status); setNote(req.notes || ''); setEditing(true) }}>Update request</Button>}
          </div>
          {team && <div className="flex flex-wrap gap-2 print:hidden" aria-label="Update status">{STATUSES.map(s => <Button key={s} variant="outline" size="sm" disabled={busy || req.status === s} aria-pressed={req.status === s} className={`capitalize shadow-none ${req.status === s ? 'border-primary bg-primary/5 text-primary' : ''}`} onClick={() => act('update_status', s)}>{s}</Button>)}</div>}
          {feedback && <div role={feedback.error ? 'alert' : 'status'} className={`flex items-start gap-2 rounded-lg border p-3 text-sm ${feedback.error ? 'border-red-200 bg-red-50 text-red-700' : 'border-primary/20 bg-primary/5 text-primary'}`}>{feedback.error ? <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> : <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />}{feedback.text}</div>}
        </Section>
        <Section title="People & personal message" icon={User}>
          <div className="grid gap-6 sm:grid-cols-2">
            <dl className="space-y-3"><Field label="Recipient"><span className="font-medium">{req.recipient_name}</span></Field><Field label="Email">{req.recipient_email}</Field><Field label="Phone">{req.recipient_phone}</Field></dl>
            <dl className="space-y-3"><Field label="Sender"><span className="font-medium">{req.sender_name}</span></Field><Field label="Email">{req.sender_email}</Field></dl>
          </div>
          {req.personal_message && <div className="border-l-2 border-primary/30 bg-gray-50 px-5 py-4"><h3 className="mb-2 text-xs text-gray-500">Personal message</h3><p className="whitespace-pre-wrap break-words text-sm leading-relaxed">{req.personal_message}</p></div>}
        </Section>
        <div className="grid gap-x-10 lg:grid-cols-2">
          <Section title="Delivery" icon={Mail}>
            <p className="flex items-center gap-2 text-sm font-medium text-primary">{req.recipient_notified_at ? <CheckCircle2 className="h-4 w-4" /> : <Clock className="h-4 w-4" />}{req.recipient_notified_at ? 'Sent to recipient' : 'Not sent to recipient yet'}</p>
            <dl className="grid grid-cols-2 gap-4"><Field label="Delivery method"><span className="capitalize">{req.delivery_method || 'email'}</span></Field><Field label="Scheduled for">{deliveryDate(req.delivery_date)}</Field><Field label="Recipient emailed">{req.recipient_notified_at ? `${date(req.recipient_notified_at)} WAT` : 'Not yet'}</Field></dl>
            {team && req.recipient_email && <Button variant="outline" className="gap-2 border-primary/30 text-primary shadow-none" disabled={busy} onClick={() => act('send_to_recipient')}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}{req.recipient_notified_at ? 'Resend to recipient' : 'Send to recipient'}</Button>}
          </Section>
          <Section title="Payment & invoice" icon={CreditCard}>
            <dl className="grid grid-cols-2 gap-4"><Field label="Payment status"><span className="capitalize">{req.payment_status || 'Not recorded'}</span></Field><Field label="Method"><span className="capitalize">{req.payment_method?.replaceAll('_', ' ') || 'Not recorded'}</span></Field><Field label="Invoice">{req.invoice_number}</Field><Field label="Reference"><span className="font-mono text-xs">{req.payment_reference}</span></Field></dl>
            {receipt && <Link href={receipt} className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">View payment receipt<ArrowUpRight className="h-4 w-4" /></Link>}
          </Section>
        </div>
        {team && (req.notes || req.assigned_first_name) && <Section title="Team details" icon={User}><dl className="grid gap-4 sm:grid-cols-2"><Field label="Assigned to">{[req.assigned_first_name, req.assigned_last_name].filter(Boolean).join(' ')}</Field><Field label="Internal notes"><span className="whitespace-pre-wrap">{req.notes}</span></Field></dl></Section>}
      </div>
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
