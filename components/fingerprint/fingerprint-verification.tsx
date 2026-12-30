'use client'

import { useMemo, useState, type ReactNode } from 'react'
import { useVisitorData } from '@fingerprint/react'
import { useConsent } from '@/components/shared/consent-provider'
import { CookieSettingsButton } from '@/components/shared/cookie-banner'
import { FingerprintClientProvider } from '@/components/providers/fingerprint-client-provider'
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  Fingerprint,
  Globe2,
  Loader2,
  RefreshCw,
  ServerCog,
  ShieldCheck,
} from 'lucide-react'

import {
  FINGERPRINT_CONFIG,
  FINGERPRINT_ENDPOINT,
  type FingerprintConfig,
  type FingerprintRegion,
} from '@/lib/fingerprint'
import { cn } from '@/lib/utils'

type CheckState = 'loading' | 'ready' | 'error'

const REGION_LABELS: Record<FingerprintRegion, string> = {
  eu: 'EU (Frankfurt)',
  us: 'US',
  ap: 'Asia Pacific',
}

function StatusPill({ state }: { state: CheckState }) {
  const styles: Record<CheckState, string> = {
    loading: 'border-[#7B2D8E]/20 bg-[#7B2D8E]/10 text-[#7B2D8E]',
    ready: 'border-[#5A1D6A]/25 bg-[#5A1D6A]/10 text-[#5A1D6A]',
    error: 'border-derma-500 bg-derma-200 text-derma-950 font-semibold',
  }
  const labels: Record<CheckState, string> = {
    loading: 'Identifying visitor',
    ready: 'Identification successful',
    error: 'Identification failed',
  }

  return (
    <span
      role="status"
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold',
        styles[state],
      )}
    >
      {state === 'loading' && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
      {state === 'ready' && <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />}
      {state === 'error' && <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />}
      {labels[state]}
    </span>
  )
}

function DetailRow({
  label,
  value,
  mono = false,
  children,
}: {
  label: string
  value?: string
  mono?: boolean
  children?: ReactNode
}) {
  return (
    <div className="border-t border-gray-100 py-3 first:border-t-0 first:pt-0 last:pb-0">
      <dt className="text-[11px] font-semibold uppercase tracking-[0.14em] text-gray-500">{label}</dt>
      <dd className={cn('mt-1 text-sm text-gray-900', mono ? 'break-all font-mono text-[13px]' : 'break-words')}>
        {children ?? value ?? <span className="text-gray-400">Not returned</span>}
      </dd>
    </div>
  )
}

function WiringStep({
  step,
  title,
  children,
}: {
  step: number
  title: string
  children: ReactNode
}) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 inline-flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border border-[#7B2D8E]/20 bg-[#7B2D8E]/10 text-[11px] font-bold text-[#7B2D8E]">
        {step}
      </span>
      <div>
        <p className="text-sm font-semibold text-gray-900">{title}</p>
        <p className="mt-1 text-sm leading-6 text-gray-600">{children}</p>
      </div>
    </li>
  )
}

function MissingConfiguration() {
  return (
    <section className="mx-auto max-w-3xl px-4 py-16 sm:px-6 lg:px-8">
      <span className="inline-flex items-center gap-2 rounded-full border border-[#7B2D8E]/20 bg-[#FBF6FE] px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7B2D8E]">
        <Fingerprint className="h-3.5 w-3.5" aria-hidden="true" />
        Integration check
      </span>
      <h1 className="mt-6 text-3xl font-bold tracking-tight text-gray-900">Fingerprint is not configured</h1>
      <p className="mt-4 text-base leading-7 text-gray-600">
        Set <code className="font-mono text-[13px]">NEXT_PUBLIC_FINGERPRINT_API_KEY</code> and restart the
        app. The endpoint and region fall back to{' '}
        <span className="font-semibold text-gray-900">{FINGERPRINT_ENDPOINT}</span> and EU.
      </p>
      <p className="mt-3 text-sm leading-6 text-gray-500">
        The site continues to render without the provider; only identification is unavailable.
      </p>
    </section>
  )
}

export default function FingerprintVerification() {
  const { consent } = useConsent()
  if (!consent?.device) return (
    <section className="mx-auto max-w-3xl px-6 py-24">
      <h1 className="text-2xl font-semibold text-[#5A1D6A]">Device recognition is off</h1>
      <p className="mt-3 text-sm text-gray-600">This optional check uses Fingerprint to recognise your browser. Enable Device recognition in Cookie settings to run it. Sign-in and bookings work without it.</p>
      <CookieSettingsButton className="mt-5 min-h-11 rounded-full border border-[#7B2D8E] px-5 text-sm text-[#5A1D6A]" />
    </section>
  )
  if (!FINGERPRINT_CONFIG) return <MissingConfiguration />

  return <FingerprintClientProvider><FingerprintVerificationContent config={FINGERPRINT_CONFIG} /></FingerprintClientProvider>
}

function FingerprintVerificationContent({ config }: { config: FingerprintConfig }) {
  const { data, error, isLoading, getData } = useVisitorData({ immediate: true })
  const [copied, setCopied] = useState(false)

  const visitorId = data?.visitor_id
  const state: CheckState = error ? 'error' : data ? 'ready' : 'loading'

  const endpoint = config.endpoints[0]
  const hostname = new URL(endpoint).hostname
  const scriptUrl = `${endpoint}/web/v4/${config.apiKey}`
  const regionLabel = REGION_LABELS[config.region]

  const formattedResult = useMemo(
    () => (data ? JSON.stringify(data, null, 2) : ''),
    [data],
  )

  async function copyVisitorId() {
    if (!visitorId) return
    try {
      await navigator.clipboard.writeText(visitorId)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      // Clipboard access can be denied; the ID stays selectable on screen.
    }
  }

  return (
    <>
      <section className="border-b border-[#7B2D8E]/10 bg-[#FBF6FE]">
        <div className="mx-auto max-w-6xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <span className="inline-flex items-center gap-2 rounded-full border border-[#7B2D8E]/20 bg-white px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#7B2D8E]">
            <Fingerprint className="h-3.5 w-3.5" aria-hidden="true" />
            Integration check
          </span>
          <h1 className="mt-6 max-w-3xl text-3xl font-bold tracking-tight text-gray-900 sm:text-4xl lg:text-5xl">
            Fingerprint device identification
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-gray-600">
            This page runs a live identification request through our custom subdomain. Use it to confirm
            the JS agent loads, the visitor ID is returned, and every Fingerprint request stays on
            <span className="font-semibold text-gray-900"> {hostname}</span>.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        <div className="grid items-start gap-6 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 sm:p-7">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-center gap-3">
                <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#7B2D8E]/15 bg-[#7B2D8E]/10 text-[#7B2D8E]">
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h2 className="text-base font-semibold text-gray-900">Live identification result</h2>
                  <p className="text-sm text-gray-600">Fresh result from the Fingerprint API.</p>
                </div>
              </div>
              <StatusPill state={state} />
            </div>

            {error ? (
              <div className="mt-6 rounded-xl border border-derma-500 bg-derma-200 p-4">
                <p className="flex items-center gap-2 text-sm font-semibold text-derma-950">
                  <AlertCircle className="h-4 w-4" aria-hidden="true" />
                  The agent could not identify this browser
                </p>
                <p className="mt-2 break-words text-sm leading-6 text-derma-950 font-semibold">{error.message}</p>
                <p className="mt-2 text-sm leading-6 text-derma-950 font-semibold">
                  Check that {hostname} is reachable, the public API key is active, and the custom
                  subdomain is configured for the {regionLabel} region.
                </p>
              </div>
            ) : (
              <dl className="mt-6">
                <DetailRow label="Visitor ID" mono>
                  {isLoading ? (
                    <span className="inline-flex items-center gap-2 text-gray-500">
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Waiting for Fingerprint…
                    </span>
                  ) : visitorId ? (
                    <span className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <span className="break-all">{visitorId}</span>
                      <button
                        type="button"
                        onClick={() => void copyVisitorId()}
                        className="inline-flex h-9 flex-shrink-0 items-center justify-center gap-1.5 rounded-full border border-gray-200 px-3 text-xs font-semibold text-gray-800 transition-colors hover:border-[#7B2D8E] hover:text-[#7B2D8E]"
                      >
                        {copied ? (
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        {copied ? 'Copied' : 'Copy'}
                      </button>
                    </span>
                  ) : (
                    <span className="text-gray-400">Not returned</span>
                  )}
                </DetailRow>
                <DetailRow label="Event ID" value={data?.event_id} mono />
                <DetailRow label="Region" value={regionLabel} />
                <DetailRow label="Custom endpoint" mono>
                  <a
                    href={endpoint}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex min-w-0 items-center gap-1.5 text-[#7B2D8E] underline-offset-4 hover:underline"
                  >
                    <Globe2 className="h-3.5 w-3.5 flex-shrink-0" aria-hidden="true" />
                    <span className="break-all">{endpoint}</span>
                  </a>
                </DetailRow>
                <DetailRow label="Agent script" value={scriptUrl} mono />
              </dl>
            )}

            <div className="mt-6 flex flex-col items-start gap-3 border-t border-gray-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-center gap-1.5 text-xs text-gray-500">
                <Clock3 className="h-3.5 w-3.5" aria-hidden="true" />
                A new request runs each time you reload the page or press the button.
              </p>
              <button
                type="button"
                onClick={() => void getData()}
                disabled={isLoading}
                className="inline-flex h-10 flex-shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-full bg-[#7B2D8E] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#6B2278] disabled:cursor-not-allowed disabled:opacity-60"
              >
                <RefreshCw className={cn('h-4 w-4', isLoading && 'animate-spin')} aria-hidden="true" />
                {isLoading ? 'Identifying…' : 'Run check again'}
              </button>
            </div>
          </div>

          <div className="min-w-0 rounded-2xl border border-gray-200 bg-white p-5 sm:p-7">
            <div className="flex items-center gap-3">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#7B2D8E]/15 bg-[#7B2D8E]/10 text-[#7B2D8E]">
                <ServerCog className="h-5 w-5" aria-hidden="true" />
              </span>
              <h2 className="text-base font-semibold text-gray-900">How this page is wired</h2>
            </div>
            <ol className="mt-5 flex flex-col gap-4">
              <WiringStep step={1} title="Provider installed once">
                The root layout wraps the app in <code className="font-mono text-[12px]">FingerprintProvider</code>{' '}
                with the public key, the {regionLabel} region, and our custom endpoint. The agent starts at
                application startup, so individual pages read visitor data without loading it themselves.
              </WiringStep>
              <WiringStep step={2} title="Traffic stays on our subdomain">
                Because <code className="font-mono text-[12px]">endpoints</code> is set to{' '}
                <span className="break-all font-medium text-gray-900">{endpoint}</span>, the agent
                downloads its bundle from{' '}
                <span className="break-all font-medium text-gray-900">/web/v4/{config.apiKey}</span>{' '}
                and sends identification requests to the same origin.
              </WiringStep>
              <WiringStep step={3} title="Visitor data is read with a hook">
                This page calls{' '}
                <code className="font-mono text-[12px]">useVisitorData({'{'} immediate: true {'}'})</code>, which
                performs the request on mount and fills the visitor ID shown on the left.
              </WiringStep>
            </ol>
          </div>
        </div>

        <div className="mt-6 rounded-2xl border border-[#7B2D8E]/15 bg-[#FBF6FE] p-5 sm:p-7">
          <h2 className="text-base font-semibold text-gray-900">Verify it yourself</h2>
          <ul className="mt-4 grid gap-4 sm:grid-cols-3">
            <li className="flex gap-2.5">
              <Check className="mt-1 h-4 w-4 flex-shrink-0 text-[#5A1D6A]" aria-hidden="true" />
              <span className="text-sm leading-6 text-gray-700">
                Open the browser Network tab and filter for{' '}
                <span className="font-medium text-gray-900">{hostname}</span>. The agent script and the
                identification request should both appear there.
              </span>
            </li>
            <li className="flex gap-2.5">
              <Check className="mt-1 h-4 w-4 flex-shrink-0 text-[#5A1D6A]" aria-hidden="true" />
              <span className="text-sm leading-6 text-gray-700">
                Confirm the script request ends in /web/v4/{config.apiKey} and returns 200.
              </span>
            </li>
            <li className="flex gap-2.5">
              <Check className="mt-1 h-4 w-4 flex-shrink-0 text-[#5A1D6A]" aria-hidden="true" />
              <span className="text-sm leading-6 text-gray-700">
                Reload the page: the same browser should keep returning the same visitor ID.
              </span>
            </li>
          </ul>
        </div>

        <div className="mt-6 rounded-2xl border border-gray-200 bg-white p-5 sm:p-7">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="text-base font-semibold text-gray-900">Full response</h2>
            <span className="text-xs text-gray-500">Raw JSON returned by the agent</span>
          </div>
          <pre className="mt-4 max-h-96 overflow-auto rounded-xl border border-gray-200 bg-[#FBF6FE] p-4 text-xs leading-6 text-gray-800">
            {formattedResult || '// Waiting for the first identification result…'}
          </pre>
        </div>
      </section>
    </>
  )
}
