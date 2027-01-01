import type { NextRequest } from 'next/server'
import { replayHandlers } from '@/lib/session-replay-http'
export const dynamic = 'force-dynamic'
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return replayHandlers.detail(request, (await params).id)
}
export async function DELETE(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return replayHandlers.remove(request, (await params).id)
}
