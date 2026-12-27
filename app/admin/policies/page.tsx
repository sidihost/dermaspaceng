'use client'

import { useEffect, useState } from 'react'
import useSWR from 'swr'
import { BookOpen, Check, Loader2, Mail, Plus, Save, Send, Trash2 } from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { Switch } from '@/components/ui/switch'
import type { PolicyDocument, PolicyVersion } from '@/lib/policy-types'
import { formatPolicyDate, policyVersionLabels, policyDeliveryHints } from '@/lib/policy-display'

type PolicyIndex = {
  available: boolean
  initialDocuments: PolicyDocument[]
  versions: PolicyVersion[]
  audienceCount: number
}
type Delivery = NonNullable<PolicyVersion['delivery']>

const field = 'w-full min-w-0 rounded-lg border border-border bg-background px-3 py-2.5 text-base sm:text-sm focus:outline-none focus:ring-2 focus:ring-[#7B2D8E]/30 disabled:opacity-60'
const primary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#7B2D8E] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#7B2D8E]/90 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#7B2D8E]'
const secondary = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-muted px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted/70 disabled:opacity-50 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#7B2D8E]'

async function request<T>(action?: string, payload?: object): Promise<T> {
  const response = await fetch('/api/admin/policies', action ? {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...payload }),
  } : { cache: 'no-store' })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Unable to load policies. Please try again.')
  return data as T
}

function DeliveryCounts({ delivery }: { delivery?: Delivery }) {
  if (!delivery) return <p className="text-sm text-muted-foreground">No delivery report yet.</p>
  return (
    <div className="space-y-4">
    <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
      {(['pending', 'sending', 'sent', 'failed', 'skipped'] as const).map((key) => (
        <div key={key}>
          <dt className="text-sm text-muted-foreground">{{ pending: 'Waiting to send', sending: 'Not confirmed', sent: 'Sent', failed: 'Needs review', skipped: 'Not emailed' }[key]}</dt>
          <dd className="mt-1 text-lg font-semibold tabular-nums">{delivery[key].toLocaleString()}</dd>
        </div>
      ))}
    </dl>
    <ul className="space-y-2 text-sm leading-6 text-muted-foreground">
      {policyDeliveryHints(delivery).map(hint => <li key={hint}>{hint}</li>)}
    </ul>
    </div>
  )
}

export default function PoliciesPage() {
  const { user, isLoading: authLoading } = useAuth()
  const allowed = user?.role === 'admin' && user.isSuperAdmin === true
  const { data, error, isLoading, mutate } = useSWR<PolicyIndex>(
    allowed ? '/api/admin/policies' : null,
    () => request<PolicyIndex>(),
    { refreshInterval: (index) => index?.versions.some((v) => (v.delivery?.sending ?? 0) > 0) ? 10000 : 0 },
  )
  const [selection, setSelection] = useState<PolicyVersion | null>(null)
  const [editorKey, setEditorKey] = useState(0)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  function select(version: PolicyVersion | null) {
    if (busy) return
    if (dirty && !window.confirm('Discard your unsaved policy changes?')) return
    setSelection(version)
    setEditorKey((value) => value + 1)
    setDirty(false)
  }

  if (authLoading || (allowed && isLoading)) return (
    <div role="status" className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
      <Loader2 className="h-4 w-4 animate-spin" /> Loading policies…
    </div>
  )
  if (!allowed) return <p className="p-6 text-sm">Only super admins can manage policy publishing.</p>
  if (!data) return (
    <div className="space-y-4 p-6">
      <p role="alert">{error?.message || 'Unable to load policies.'}</p>
      <button className={secondary} onClick={() => void mutate()}>Try again</button>
    </div>
  )

  const currentDocuments = [...data.versions]
    .filter((version) => version.status === 'published')
    .sort((a, b) => (b.publishedAt ?? b.createdAt).localeCompare(a.publishedAt ?? a.createdAt))[0]?.documents ?? data.initialDocuments
  const versionLabels = policyVersionLabels(data.versions)

  return (
    <div className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-semibold tracking-tight">Policies</h1>
        <p className="max-w-2xl text-sm leading-6 text-muted-foreground">Edit the full policy wording, review the notice, then publish a version to your users.</p>
      </header>
      {!data.available && (
        <div role="alert" className="space-y-2 border-l-4 border-derma-4000 bg-derma-100 p-4 text-sm text-derma-900 font-semibold">
          <p className="font-semibold">Policy publishing needs a database migration.</p>
          <p>Have your database administrator apply <code className="break-all">scripts/730-policy-publishing.sql</code> to the intended environment, then refresh this page. Editing and sending are disabled until it is available.</p>
          <button className={secondary} onClick={() => void mutate()}>Check again</button>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-derma-950 font-semibold">Could not refresh the latest status. {error.message}</p>}
      <div className="grid min-w-0 gap-6 lg:grid-cols-[240px_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold">Version history</h2>
            <button className="min-h-11 text-sm font-medium text-[#7B2D8E] disabled:opacity-50" disabled={!data.available || busy} onClick={() => select(null)}>New draft</button>
          </div>
          <p className="text-sm text-muted-foreground">Published versions stay read-only.</p>
          {data.versions.length === 0 && <p className="text-sm text-muted-foreground">No saved versions yet. Start with the current full policies.</p>}
          <ul className="max-h-72 space-y-1 overflow-auto lg:max-h-[640px]">
            {data.versions.map((version) => (
              <li key={version.id}>
                <button disabled={busy} onClick={() => select(version)} aria-current={selection?.id === version.id ? 'true' : undefined} className={`w-full rounded-lg p-3 text-left text-sm hover:bg-muted ${selection?.id === version.id ? 'bg-[#7B2D8E]/10' : ''}`}>
                  <span className="block font-medium">{versionLabels[version.id] ?? 'Draft'}</span>
                  <span className="mt-1 block text-muted-foreground">{version.publishedAt ? `Published ${formatPolicyDate(version.publishedAt)}` : `Created ${formatPolicyDate(version.createdAt)}`}</span>
                  <span className="mt-1 block text-muted-foreground">Effective {formatPolicyDate(version.effectiveDate)}</span>
                </button>
              </li>
            ))}
          </ul>
        </aside>
        <PolicyEditor key={editorKey} initial={selection} initialDocuments={currentDocuments} available={data.available} audienceCount={data.audienceCount} email={user.email} onDirty={setDirty} onBusy={setBusy} refresh={() => mutate()} latestVersion={selection ? data.versions.find((v) => v.id === selection.id) : undefined} versionLabels={versionLabels} />
      </div>
    </div>
  )
}

function PolicyEditor({ initial, initialDocuments, available, audienceCount, email, onDirty, onBusy, refresh, latestVersion, versionLabels }: {
  initial: PolicyVersion | null
  initialDocuments: PolicyDocument[]
  available: boolean
  audienceCount: number
  email: string
  onDirty: (dirty: boolean) => void
  onBusy: (busy: boolean) => void
  refresh: () => Promise<unknown>
  latestVersion?: PolicyVersion
  versionLabels: Record<string, string>
}) {
  const [saved, setSaved] = useState(initial)
  const [documents, setDocuments] = useState<PolicyDocument[]>(() => structuredClone(initial?.documents ?? initialDocuments))
  const [summary, setSummary] = useState(initial?.summary ?? '')
  const [effectiveDate, setEffectiveDate] = useState(initial?.effectiveDate ?? '')
  const [requireAcceptance, setRequireAcceptance] = useState(initial?.requireAcceptance ?? false)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const [preview, setPreview] = useState<'page' | 'email'>('page')
  const [html, setHtml] = useState('')
  const [confirmation, setConfirmation] = useState<number | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const readOnly = saved?.status === 'published'
  const disabled = !available || !!busy
  const payload = { documents, summary, effectiveDate, requireAcceptance }
  const delivery = latestVersion?.delivery ?? saved?.delivery
  const valid = documents.length === 3 && documents.every((document) => document.title.trim() && document.sections.length > 0 && document.sections.every((section) => section.heading.trim() && section.body.trim())) && !!summary.trim() && !!effectiveDate

  function changed() {
    setDirty(true)
    onDirty(true)
    setHtml('')
    setNotice('')
    setError('')
    setConfirmation(null)
    setConfirmed(false)
  }

  async function run(action: string, operation: () => Promise<void>) {
    setBusy(action)
    onBusy(true)
    setError('')
    setNotice('')
    try { await operation() } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong. Please try again.')
    } finally { setBusy(''); onBusy(false) }
  }

  async function save() {
    const result = await request<{ draft: PolicyVersion }>('save', { ...payload, ...(saved ? { id: saved.id, revision: saved.revision } : {}) })
    setSaved(result.draft)
    setDirty(false)
    onDirty(false)
    setNotice('Draft saved. You can preview it and send a test before publishing.')
    await refresh()
  }

  async function drainPending(id: string, delivery: Delivery) {
    // Publish explicitly authorizes the complete audience. Continue in bounded
    // HTTP batches while this editor stays open; interruption leaves a durable
    // outbox for the explicit Resume control, never an automatic SMTP resend.
    let current = delivery
    while (current.pending > 0) {
      const result = await request<{ delivery: Delivery }>('resume', { id })
      setSaved((version) => version ? { ...version, delivery: result.delivery } : version)
      if (result.delivery.pending >= current.pending) break
      current = result.delivery
    }
  }

  return (
    <div className="min-w-0 space-y-8">
      <section className="space-y-5">
        <div className="space-y-1 border-b border-border pb-4">
          <h2 className="text-lg font-semibold">{readOnly ? (versionLabels[saved.id] ?? 'Published policy version') : 'Policy draft'}</h2>
          <p className="text-sm text-muted-foreground">{saved ? (saved.publishedAt ? `Published ${formatPolicyDate(saved.publishedAt)}` : `Draft created ${formatPolicyDate(saved.createdAt)}`) : 'Prefilled with the current full legal wording. Nothing is sent until you publish.'}</p>
          {readOnly && <p className="text-sm text-muted-foreground">To make changes, choose New draft. This archived wording cannot be edited.</p>}
        </div>
        <fieldset disabled={disabled || readOnly} className="min-w-0 space-y-6">
          <legend className="sr-only">Policy wording and publication details</legend>
          {documents.map((document, documentIndex) => (
            <details key={document.slug} open={documentIndex === 0} className="min-w-0 border-b border-border pb-5">
              <summary className="cursor-pointer py-2 text-base font-semibold">{document.title} <span className="ml-1 text-sm font-normal text-muted-foreground">({document.sections.length} sections)</span></summary>
              <div className="min-w-0 space-y-5 pt-4">
                <label className="block space-y-2 text-sm font-medium">
                  <span>Policy title</span>
                  <input className={field} value={document.title} onChange={(event) => { changed(); setDocuments((current) => current.map((item, index) => index === documentIndex ? { ...item, title: event.target.value } : item)) }} />
                </label>
                {document.sections.map((section, sectionIndex) => (
                  <div key={sectionIndex} className="space-y-3">
                    {document.sections.length > 1 && (
                      <button type="button" className="inline-flex min-h-11 items-center gap-2 text-sm text-muted-foreground hover:text-derma-950 font-semibold" aria-label={`Remove section ${sectionIndex + 1} from ${document.title}`} onClick={() => {
                        changed()
                        setDocuments((current) => current.map((item, index) => index === documentIndex ? { ...item, sections: item.sections.filter((_, position) => position !== sectionIndex) } : item))
                      }}><Trash2 className="h-4 w-4" />Remove section {sectionIndex + 1}</button>
                    )}
                    <label className="block space-y-2 text-sm font-medium">
                      <span>Section {sectionIndex + 1} heading</span>
                      <input className={field} value={section.heading} onChange={(event) => {
                        changed()
                        setDocuments((current) => current.map((item, index) => index === documentIndex ? { ...item, sections: item.sections.map((part, position) => position === sectionIndex ? { ...part, heading: event.target.value } : part) } : item))
                      }} />
                    </label>
                    <label className="block space-y-2 text-sm font-medium">
                      <span>Section {sectionIndex + 1} wording</span>
                      <textarea rows={7} className={`${field} resize-y leading-6`} value={section.body} onChange={(event) => {
                        changed()
                        setDocuments((current) => current.map((item, index) => index === documentIndex ? { ...item, sections: item.sections.map((part, position) => position === sectionIndex ? { ...part, body: event.target.value } : part) } : item))
                      }} />
                    </label>
                  </div>
                ))}
                <button type="button" className={secondary} disabled={document.sections.length >= 120} onClick={() => {
                  changed()
                  setDocuments((current) => current.map((item, index) => index === documentIndex ? { ...item, sections: [...item.sections, { heading: '', body: '' }] } : item))
                }}><Plus className="h-4 w-4" />Add section to {document.title}</button>
              </div>
            </details>
          ))}
          <p className="text-sm text-muted-foreground">Plain text only.</p>
          <label className="block space-y-2 text-sm font-medium">
            <span>What changed?</span>
            <textarea className={`${field} resize-y leading-6`} rows={4} placeholder="Summarise the changes for the service notice." value={summary} onChange={(event) => { changed(); setSummary(event.target.value) }} />
            <span className="block text-sm font-normal text-muted-foreground">This summary appears in the email sent to users.</span>
          </label>
          <label className="block max-w-xs space-y-2 text-sm font-medium">
            <span>Effective date</span>
            <input type="date" className={field} value={effectiveDate} onChange={(event) => { changed(); setEffectiveDate(event.target.value) }} />
          </label>
          <div className="flex items-start justify-between gap-5 bg-muted/50 p-4">
            <div>
              <label htmlFor="require-acceptance" className="cursor-pointer text-sm font-medium">Require users to accept this version</label>
              <p className="mt-1 text-sm leading-6 text-muted-foreground">When enabled, users will be asked to review and accept the updated policies. Otherwise, the email is a notice only.</p>
            </div>
            <Switch id="require-acceptance" checked={requireAcceptance} onCheckedChange={(checked) => { changed(); setRequireAcceptance(checked) }} className="mt-1 shrink-0 data-[state=checked]:bg-[#7B2D8E]" />
          </div>
        </fieldset>
        {!readOnly && <button disabled={disabled || !valid} className={`${primary} w-full sm:w-auto`} onClick={() => void run('save', save)}>{busy === 'save' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}Save draft</button>}
        {!readOnly && !valid && <p className="text-sm text-muted-foreground">Complete all policy sections, the change summary and effective date to save.</p>}
        {dirty && <p className="text-sm text-derma-900 font-semibold">You have unsaved changes. Save before sending a test or publishing.</p>}
      </section>

      <section className="min-w-0 space-y-4 border-t border-border pt-6">
        <div>
          <h2 className="text-lg font-semibold">Preview</h2>
          <p className="mt-1 text-sm text-muted-foreground">Check the full wording and the service notice before publishing.</p>
        </div>
        <div className="flex flex-wrap gap-2" aria-label="Preview format">
          <button aria-pressed={preview === 'page'} className={preview === 'page' ? primary : secondary} onClick={() => setPreview('page')}><BookOpen className="h-4 w-4" />Policy pages</button>
          <button disabled={disabled || !valid} aria-pressed={preview === 'email'} className={preview === 'email' ? primary : secondary} onClick={() => {
            setPreview('email')
            if (!html) void run('preview', async () => { const result = await request<{ html: string }>('preview', payload); setHtml(result.html) })
          }}><Mail className="h-4 w-4" />{busy === 'preview' ? 'Loading email…' : 'Email notice'}</button>
        </div>
        {preview === 'page' ? (
          <div className="max-h-[560px] space-y-8 overflow-auto bg-muted/30 p-4 sm:p-6">
            <p className="text-sm text-muted-foreground">Effective {formatPolicyDate(effectiveDate)} · {requireAcceptance ? 'Acceptance required' : 'Notice only'}</p>
            {documents.map((document) => (
              <article key={document.slug} className="min-w-0 space-y-5 [overflow-wrap:anywhere]">
                <h3 className="text-xl font-semibold">{document.title}</h3>
                {document.sections.map((section, index) => (
                  <section key={index} className="space-y-2">
                    <h4 className="text-base font-semibold">{section.heading}</h4>
                    <p className="whitespace-pre-wrap text-sm leading-7">{section.body}</p>
                  </section>
                ))}
              </article>
            ))}
          </div>
        ) : html ? <iframe title="Policy update email preview" sandbox="allow-same-origin" srcDoc={html} className="h-[640px] w-full min-w-0 border-0 bg-white" /> : <p className="text-sm text-muted-foreground">Choose Email notice to generate the preview. Complete the draft details first.</p>}
        {!readOnly && (
          <div className="space-y-2">
            <button className={`${secondary} w-full sm:w-auto`} disabled={disabled || !saved || dirty} onClick={() => void run('test', async () => {
              const result = await request<{ message: string }>('test', { id: saved!.id })
              setNotice(result.message)
            })}><Send className="h-4 w-4" />{busy === 'test' ? 'Sending test…' : 'Send test to me'}</button>
            <p className="text-sm text-muted-foreground">Test recipient: <span className="break-all">{email}</span>. Tests use the saved draft, not unsaved edits.</p>
          </div>
        )}
      </section>

      {readOnly ? (
        <section className="space-y-4 border-t border-border pt-6">
          <h2 className="text-lg font-semibold">Email delivery</h2>
          <DeliveryCounts delivery={delivery} />
          <button className={secondary} disabled={disabled} onClick={() => void run('refresh', async () => { await refresh(); setNotice('Delivery status refreshed.') })}>Refresh status</button>
          {delivery && delivery.pending > 0 && <button className={`${primary} w-full sm:ml-2 sm:w-auto`} disabled={disabled} onClick={() => void run('resume', async () => {
            const result = await request<{ delivery: Delivery }>('resume', { id: saved!.id })
            setSaved((current) => current ? { ...current, delivery: result.delivery } : current)
            await drainPending(saved!.id, result.delivery)
            setNotice('Email sending resumed. See the latest status below.')
            await refresh()
          })}>{busy === 'resume' ? 'Sending…' : 'Continue sending'}</button>}
        </section>
      ) : (
        <section className="space-y-4 border-t border-border pt-6">
          <h2 className="text-lg font-semibold">Publish policy update</h2>
          <p className="text-sm leading-6 text-muted-foreground">Publishing makes this wording live and sends a service notice to <strong className="text-foreground">{audienceCount.toLocaleString()} users</strong>. A published version cannot be edited.</p>
          <p className="text-sm leading-6 text-muted-foreground">All active accounts also receive an in-app notice. Emails run in batches while this page is open. If delivery is interrupted, reopen the published version and resume its pending notices.</p>
          {confirmation === null ? (
            <button className={`${primary} w-full sm:w-auto`} disabled={disabled || !saved || dirty || !valid} onClick={() => { setConfirmation(audienceCount); setConfirmed(false) }}>Review publication</button>
          ) : (
            <div className="space-y-4 border-l-4 border-[#7B2D8E] bg-[#7B2D8E]/5 p-4">
              <h3 className="font-semibold">Confirm publication to {confirmation.toLocaleString()} users</h3>
              <p className="text-sm leading-6">Effective {formatPolicyDate(effectiveDate)}. {requireAcceptance ? 'Users must accept this version.' : 'No acceptance is required.'} This action publishes the saved draft and starts email delivery.</p>
              <label className="flex cursor-pointer items-start gap-3 text-sm leading-6">
                <input type="checkbox" checked={confirmed} disabled={disabled} onChange={(event) => setConfirmed(event.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[#7B2D8E]" />
                <span>I have reviewed the policies and email, and confirm sending this service notice to {confirmation.toLocaleString()} users.</span>
              </label>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button className={primary} disabled={disabled || !confirmed || dirty || !saved} onClick={() => void run('publish', async () => {
                  const result = await request<{ version: PolicyVersion; delivery: Delivery }>('publish', { id: saved!.id, revision: saved!.revision, confirmAudienceCount: confirmation, confirm: true })
                  setSaved({ ...result.version, delivery: result.delivery })
                  setConfirmation(null)
                  await drainPending(result.version.id, result.delivery)
                  setNotice('Policy version published. See email delivery below.')
                  await refresh()
                })}>{busy === 'publish' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}Publish and notify {confirmation.toLocaleString()} users</button>
                <button className={secondary} disabled={disabled} onClick={() => setConfirmation(null)}>Cancel</button>
              </div>
            </div>
          )}
        </section>
      )}
      {busy && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />{busy === 'publish' ? 'Publishing and starting delivery. Please keep this page open.' : 'Working…'}</p>}
      {notice && <p role="status" className="border-l-4 border-gray-600 bg-gray-50 p-4 text-sm text-gray-950">{notice}</p>}
      {error && <p role="alert" className="border-l-4 border-derma-600 bg-derma-200 p-4 text-sm text-derma-950 font-semibold">{error}</p>}
    </div>
  )
}
