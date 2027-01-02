'use client'

import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import useSWR from 'swr'
import { AlertTriangle, Ban, CheckCircle2, CircleSlash, Loader2, RefreshCw } from 'lucide-react'
import { countryName, countryOptions } from '@/lib/access-blocks'

interface Block {
  id: string
  kind: 'country' | 'ip'
  value: string
  note: string | null
  createdAt: string | null
  createdBy: string | null
}

interface State {
  ready: boolean
  you: { ip: string | null; country: string | null }
  throughCloudflare: boolean
  blocks: Block[]
  cloudflare: {
    configured: boolean
    inSync: boolean
    syncedAt: string | null
    error: string | null
    omittedIps: number
  } | null
}

const ENDPOINT = '/api/admin/access-blocks'

const fetcher = async (url: string): Promise<State> => {
  const res = await fetch(url, { cache: 'no-store' })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw new Error(data?.error || 'Could not load the list.')
  return data
}

const label = (block: Pick<Block, 'kind' | 'value'>) =>
  block.kind === 'country' ? countryName(block.value) : block.value

const formatDate = (value: string) =>
  new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Africa/Lagos',
  }).format(new Date(value))

const fieldClass =
  'w-full h-11 px-3 text-base sm:text-sm rounded-lg border border-gray-200 bg-white focus:border-[#7B2D8E] focus:ring-1 focus:ring-[#7B2D8E]/20 outline-none disabled:bg-gray-50'
const primaryClass =
  'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg bg-[#7B2D8E] text-white text-sm font-medium hover:bg-[#651F75] transition-colors disabled:opacity-50'
const quietClass =
  'inline-flex items-center justify-center gap-2 h-11 px-4 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:border-[#7B2D8E] hover:text-[#7B2D8E] transition-colors disabled:opacity-50'

export default function BlockingPage() {
  const { data, error, isLoading, mutate } = useSWR(ENDPOINT, fetcher, {
    revalidateOnFocus: false,
  })
  const [country, setCountry] = useState('')
  const [ip, setIp] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)

  const countries = useMemo(
    () =>
      (data?.blocks ?? [])
        .filter((b) => b.kind === 'country')
        .sort((a, b) => label(a).localeCompare(label(b), 'en')),
    [data],
  )
  const addresses = (data?.blocks ?? []).filter((b) => b.kind === 'ip')
  const choices = useMemo(() => {
    const blocked = new Set(countries.map((b) => b.value))
    return countryOptions().filter((option) => !blocked.has(option.code))
  }, [countries])
  const locked = !data?.ready || busy !== null

  const send = async (key: string, url: string, init: RequestInit, done: string) => {
    setBusy(key)
    setMessage(null)
    try {
      const res = await fetch(url, init)
      const body = await res.json().catch(() => null)
      if (res.status === 409 && body?.needsConfirmation) {
        setWarning(body.error)
        return false
      }
      if (!res.ok || !body) {
        setMessage({ ok: false, text: body?.error || 'Something went wrong. Please try again.' })
        return false
      }
      await mutate(body, { revalidate: false })
      setMessage({ ok: true, text: done })
      return true
    } catch {
      setMessage({ ok: false, text: 'You seem to be offline. Please try again.' })
      return false
    } finally {
      setBusy(null)
    }
  }

  const post = (key: string, body: object, done: string) =>
    send(
      key,
      ENDPOINT,
      { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) },
      done,
    )

  const blockCountry = async (confirmed: boolean) => {
    if (!country) return
    const body = { kind: 'country', value: country, confirmed }
    if (await post('country', body, `${countryName(country)} is now blocked.`)) {
      setCountry('')
      setWarning(null)
    }
  }

  const blockIp = async (event: FormEvent) => {
    event.preventDefault()
    if (await post('ip', { kind: 'ip', value: ip, note }, `${ip.trim()} is now blocked.`)) {
      setIp('')
      setNote('')
    }
  }

  const unblock = async (block: Block) => {
    await send(
      block.id,
      `${ENDPOINT}?id=${encodeURIComponent(block.id)}`,
      { method: 'DELETE' },
      `${label(block)} is no longer blocked.`,
    )
    setRemoving(null)
  }

  const row = (block: Block) => (
    <li key={block.id} className="px-4 sm:px-5 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-medium text-gray-900 break-all">{label(block)}</p>
        <p className="text-xs text-gray-500 mt-0.5 break-words">
          {[
            block.note,
            block.createdAt && block.createdBy
              ? `Blocked by ${block.createdBy}, ${formatDate(block.createdAt)}`
              : 'Blocked from the start',
          ]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </div>
      {data?.ready &&
        (removing === block.id ? (
          <div className="flex items-center gap-2" role="group" aria-label={`Unblock ${label(block)}?`}>
            <button type="button" autoFocus disabled={busy !== null} onClick={() => unblock(block)} className={primaryClass}>
              {busy === block.id && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
              Yes, unblock
            </button>
            <button type="button" disabled={busy !== null} onClick={() => setRemoving(null)} className={quietClass}>
              Keep
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={busy !== null}
            onClick={() => setRemoving(block.id)}
            aria-label={`Unblock ${label(block)}`}
            className={quietClass}
          >
            Unblock
          </button>
        ))}
    </li>
  )

  return (
    <div className="max-w-5xl mx-auto">
      <header className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
          <Ban className="w-6 h-6 text-[#7B2D8E]" aria-hidden="true" />
          Blocked visitors
        </h1>
        <p className="text-sm text-gray-500 mt-1 max-w-2xl text-pretty">
          Stop a country or an IP address from opening the site. A change takes up to 15 seconds.
        </p>
      </header>

      <div aria-live="polite">
        {message && (
          <p
            className={`mb-4 px-4 py-3 rounded-lg text-sm border ${
              message.ok
                ? 'bg-[#7B2D8E]/[0.06] border-[#7B2D8E]/20 text-[#5A1D6A]'
                : 'bg-derma-200 border-derma-500 text-derma-950 font-semibold'
            }`}
          >
            {message.text}
          </p>
        )}
      </div>

      {isLoading && (
        <div className="rounded-xl border border-gray-100 bg-white p-10 text-center text-sm text-gray-500">
          <Loader2 className="w-5 h-5 animate-spin mx-auto mb-2 text-[#7B2D8E]" aria-hidden="true" />
          Loading the list…
        </div>
      )}
      {error && !data && (
        <div className="rounded-xl border border-gray-100 bg-white p-6 text-sm text-gray-700">
          <p>{error.message}</p>
          <button type="button" onClick={() => mutate()} className={`${quietClass} mt-4`}>Try again</button>
        </div>
      )}

      {data && (
        <div className="space-y-5">
          {data.ready ? (
            <CloudflareStatus
              state={data}
              busy={busy === 'sync'}
              disabled={busy !== null}
              onSync={() => send('sync', ENDPOINT, { method: 'PUT' }, 'Checked with Cloudflare.')}
            />
          ) : (
            <Notice icon={<AlertTriangle className="w-5 h-5" />} title="One database update is needed first">
              These countries are already blocked. You can change the list once
              scripts/740-access-blocks.sql has been run.
            </Notice>
          )}

          <div className="grid gap-5 lg:grid-cols-2 items-start">
            <Panel title="Countries" count={countries.length}>
              <form
                className="p-4 sm:p-5 border-b border-gray-100"
                onSubmit={(event) => {
                  event.preventDefault()
                  void blockCountry(false)
                }}
              >
                <label htmlFor="block-country" className="block text-sm font-medium text-gray-800 mb-1.5">
                  Block a country
                </label>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    id="block-country"
                    value={country}
                    disabled={locked}
                    onChange={(event) => {
                      setCountry(event.target.value)
                      setWarning(null)
                    }}
                    className={fieldClass}
                  >
                    <option value="">Choose a country</option>
                    {choices.map((option) => (
                      <option key={option.code} value={option.code}>{option.name}</option>
                    ))}
                  </select>
                  {!warning && (
                    <button type="submit" disabled={locked || !country} className={primaryClass}>
                      {busy === 'country' && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                      Block
                    </button>
                  )}
                </div>
                {warning && (
                  <div role="alert" className="mt-3 rounded-lg border border-derma-500 bg-derma-200 p-3 text-sm text-derma-950">
                    <p>{warning}</p>
                    <div className="flex flex-wrap gap-2 mt-3">
                      <button type="button" disabled={busy !== null} onClick={() => blockCountry(true)} className={primaryClass}>
                        Block anyway
                      </button>
                      <button type="button" disabled={busy !== null} onClick={() => setWarning(null)} className={quietClass}>
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </form>
              {countries.length > 0 ? (
                <ul className="divide-y divide-gray-100">{countries.map(row)}</ul>
              ) : (
                <Empty>No country is blocked.</Empty>
              )}
            </Panel>

            <Panel title="IP addresses" count={addresses.length} className="order-first lg:order-none">
              <form className="p-4 sm:p-5 border-b border-gray-100 space-y-3" onSubmit={blockIp}>
                <div>
                  <label htmlFor="block-ip" className="block text-sm font-medium text-gray-800 mb-1.5">
                    Block an IP address
                  </label>
                  <input
                    id="block-ip"
                    value={ip}
                    disabled={locked}
                    onChange={(event) => setIp(event.target.value)}
                    placeholder="203.0.113.7"
                    autoComplete="off"
                    autoCapitalize="none"
                    spellCheck={false}
                    aria-describedby="block-ip-help"
                    className={fieldClass}
                  />
                  <p id="block-ip-help" className="text-xs text-gray-500 mt-1.5">
                    Many phones can share one address, so a block may stop other people too.
                    {data.you.ip && <> Yours is <span className="break-all">{data.you.ip}</span>.</>}
                  </p>
                </div>
                <div>
                  <label htmlFor="block-note" className="block text-sm font-medium text-gray-800 mb-1.5">
                    Reason <span className="font-normal text-gray-500">(optional)</span>
                  </label>
                  <input
                    id="block-note"
                    value={note}
                    disabled={locked}
                    maxLength={200}
                    onChange={(event) => setNote(event.target.value)}
                    className={fieldClass}
                  />
                </div>
                <button type="submit" disabled={locked || !ip.trim()} className={`${primaryClass} w-full sm:w-auto`}>
                  {busy === 'ip' && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
                  Block address
                </button>
              </form>
              {addresses.length > 0 ? (
                <ul className="divide-y divide-gray-100">{addresses.map(row)}</ul>
              ) : (
                <Empty>No IP address is blocked.</Empty>
              )}
            </Panel>
          </div>
        </div>
      )}
    </div>
  )
}

function CloudflareStatus({
  state,
  busy,
  disabled,
  onSync,
}: {
  state: State
  busy: boolean
  disabled: boolean
  onSync: () => void
}) {
  const cloudflare = state.cloudflare
  if (!cloudflare?.configured) {
    return (
      <Notice icon={<CircleSlash className="w-5 h-5" />} title="Cloudflare is not connected">
        Your site is doing the blocking by itself. Once connected, Cloudflare stops these visitors
        before they reach it.
      </Notice>
    )
  }
  const retry = (
    <button type="button" onClick={onSync} disabled={disabled} className={quietClass}>
      {busy ? (
        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
      ) : (
        <RefreshCw className="w-4 h-4" aria-hidden="true" />
      )}
      Send list again
    </button>
  )
  if (!cloudflare.inSync) {
    return (
      <Notice
        icon={<AlertTriangle className="w-5 h-5" />}
        title="Cloudflare does not have the latest list"
        action={retry}
      >
        {cloudflare.error ?? 'The list has not been sent yet.'} Your site is still blocking everyone
        below.
      </Notice>
    )
  }
  if (!state.throughCloudflare) {
    return (
      <Notice
        icon={<AlertTriangle className="w-5 h-5" />}
        title="Cloudflare has the list, but visitors are not passing through it"
        action={retry}
      >
        Turn on the orange cloud for the site in Cloudflare DNS. Until then, your site does the
        blocking by itself.
      </Notice>
    )
  }
  return (
    <Notice icon={<CheckCircle2 className="w-5 h-5" />} title="Cloudflare is blocking this list" action={retry}>
      {cloudflare.omittedIps > 0
        ? `The ${cloudflare.omittedIps} oldest IP addresses did not fit there, so your site blocks those itself.`
        : 'Blocked visitors are stopped before they reach your site.'}
    </Notice>
  )
}

function Notice({
  icon,
  title,
  action,
  children,
}: {
  icon: ReactNode
  title: string
  action?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="rounded-xl border border-gray-100 bg-white p-4 sm:p-5 flex flex-wrap items-center gap-4">
      <div className="flex gap-3 flex-1 basis-64 min-w-0">
        <span className="text-[#7B2D8E] shrink-0" aria-hidden="true">{icon}</span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-gray-900">{title}</h2>
          <p className="text-sm text-gray-500 mt-0.5 text-pretty break-words">{children}</p>
        </div>
      </div>
      {action}
    </section>
  )
}

function Panel({
  title,
  count,
  className = '',
  children,
}: {
  title: string
  count: number
  className?: string
  children: ReactNode
}) {
  return (
    <section className={`${className} rounded-xl border border-gray-100 bg-white overflow-hidden`}>
      <header className="px-4 sm:px-5 py-3 border-b border-gray-100 flex items-center justify-between">
        <h2 className="text-sm font-semibold text-gray-800">{title}</h2>
        <span className="text-xs text-gray-500">{count} blocked</span>
      </header>
      {children}
    </section>
  )
}

function Empty({ children }: { children: ReactNode }) {
  return <p className="px-5 py-8 text-center text-sm text-gray-500">{children}</p>
}
