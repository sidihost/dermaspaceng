import { NextRequest, NextResponse } from 'next/server'
import { authorizeCronManualGet } from '@/lib/cron-auth'
import { verifyQStash } from '@/lib/qstash'
import { replayStore } from '@/lib/session-replay-store'
export const dynamic = 'force-dynamic'
async function prune() {
  if (!(await replayStore.settings()).available) return NextResponse.json({ skipped: 'Migration 731 not applied' })
  try { return NextResponse.json({ deleted: await replayStore.cleanup(true) }) }
  catch { return NextResponse.json({ error: 'Cleanup failed' }, { status: 503 }) }
}
export async function GET(request: NextRequest) {
  if (!await authorizeCronManualGet(request)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return prune()
}
export async function POST(request: NextRequest) {
  const body = await request.text()
  if (!await verifyQStash(request, body)) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  return prune()
}
