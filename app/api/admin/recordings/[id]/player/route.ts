import type { NextRequest } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { replayStore, validReplayId } from '@/lib/session-replay-store'
import { replayPlayerDocument } from '@/lib/session-replay-player'
import { replayPrivateHeaders } from '@/lib/session-replay-http'

export const dynamic = 'force-dynamic'
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try { await requireAdmin() }
  catch { return new Response('Admin access required', { status: 401, headers: replayPrivateHeaders }) }
  const { id } = await params
  if (!validReplayId(id)) return new Response('Recording not found', { status: 404, headers: replayPrivateHeaders })
  try {
    if (!await replayStore.detail(id)) return new Response('Recording expired or was deleted', { status: 404, headers: replayPrivateHeaders })
    const events = await replayStore.events(id)
    if (!events.some(e => e.type === 2)) return new Response('Recording incomplete', { status: 422, headers: replayPrivateHeaders })
    const document = replayPlayerDocument(events, request.nextUrl.origin)
    return new Response(document.html, { headers: {
      ...replayPrivateHeaders, 'Content-Type': 'text/html; charset=utf-8',
      'Content-Security-Policy': document.csp, 'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'SAMEORIGIN',
    } })
  } catch { return new Response('Recording unavailable. Go back and try again.', { status: 503, headers: replayPrivateHeaders }) }
}
