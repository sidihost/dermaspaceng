'use client'

import Link from 'next/link'
import { ArrowLeft, AlertCircle, Loader2, ShieldCheck } from 'lucide-react'
import type { ReactNode } from 'react'

export async function replayFetcher(url: string) {
  const response = await fetch(url, { cache: 'no-store' })
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || 'Could not load recordings')
  return body
}
export const replayButton = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-derma-600 disabled:opacity-50 disabled:cursor-not-allowed'
export const replayPrimary = `${replayButton} bg-derma-600 text-white hover:bg-derma-800`
export const replaySecondary = `${replayButton} bg-derma-50 text-derma-800 hover:bg-derma-100`
export function LagosTime({ at }: { at: string }) {
  return <time dateTime={at}>{new Date(at).toLocaleString('en-NG', { timeZone: 'Africa/Lagos', dateStyle: 'medium', timeStyle: 'short' })}</time>
}
export function ReplayHeading({ title, description, back, children }: { title: string; description: string; back?: boolean; children?: ReactNode }) {
  return <header className="rounded-2xl bg-white p-5 sm:p-8">
    {back && <Link href="/admin/recordings" className="mb-5 inline-flex min-h-11 items-center gap-2 text-sm text-gray-600 hover:text-derma-800"><ArrowLeft className="h-4 w-4" /> All recordings</Link>}
    <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0"><p className="flex items-center gap-2 text-sm font-medium text-derma-800"><ShieldCheck className="h-4 w-4" /> Customer experience</p><h1 className="mt-3 text-2xl font-semibold tracking-tight text-gray-900 sm:text-3xl">{title}</h1><p className="mt-3 max-w-2xl text-sm leading-6 text-gray-600">{description}</p></div>
      {children && <div className="flex shrink-0 flex-wrap gap-2">{children}</div>}
    </div>
  </header>
}
export function ReplayLoading() {
  return <p role="status" className="flex items-center gap-2 p-6 text-sm text-gray-600"><Loader2 className="h-4 w-4 animate-spin" /> Loading recordings…</p>
}
export function ReplayError({ message, retry }: { message: string; retry?: () => void }) {
  return <div role="alert" className="rounded-xl bg-derma-50 p-5 text-sm text-derma-900"><p className="flex items-center gap-2 leading-6"><AlertCircle className="h-4 w-4 shrink-0" />{message}</p>{retry && <button onClick={retry} className={`${replaySecondary} mt-3`}>Try again</button>}</div>
}
export function ReplayPrivacy() {
  return <p className="flex items-start gap-2 text-xs leading-5 text-gray-500"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-derma-600" /><span>Analytics consent required. Text and inputs are hidden. Account, health, chat and payment pages are excluded. Remote images are omitted. Recordings stay in your Neon database; only admins can watch.</span></p>
}
