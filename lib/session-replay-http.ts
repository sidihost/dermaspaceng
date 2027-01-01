import { NextRequest, NextResponse } from 'next/server'
import { consentFromCookie } from './cookie-consent'
import { replayPath, REPLAY_LIMITS } from './session-replay'
import { replayStore, validReplayId } from './session-replay-store'
import { getCurrentUser, requireAdmin } from './auth'

export const replayPrivateHeaders = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
export function sameReplayOrigin(request: Request): boolean {
  return request.headers.get('origin') === new URL(request.url).origin && request.headers.get('sec-fetch-site') !== 'cross-site'
}
async function boundedBody(request: Request, max: number): Promise<Uint8Array> {
  if (Number(request.headers.get('content-length')) > max) throw new Error('Body too large')
  const reader = request.body?.getReader()
  if (!reader) return new Uint8Array()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.byteLength
      if (total > max) throw new Error('Body too large')
      chunks.push(value)
    }
  } finally { await reader.cancel().catch(() => {}) }
  const result = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) { result.set(chunk, offset); offset += chunk.byteLength }
  return result
}
const json = (data: unknown, status = 200) => NextResponse.json(data, { status, headers: replayPrivateHeaders })
const optedIn = (request: Request) => consentFromCookie(request.headers.get('cookie') || '')?.analytics === true

/** Dependencies keep the real HTTP guards covered without live database access. */
export function createReplayHandlers(deps = { store: replayStore, admin: requireAdmin, currentUser: getCurrentUser }) {
  const { store } = deps
  async function admin() { try { return await deps.admin() } catch { return null } }
  async function config(request: NextRequest) {
    if (!optedIn(request)) return json({ enabled: false })
    const settings = await store.settings()
    return json({ enabled: settings.available && settings.enabled })
  }
  async function start(request: NextRequest) {
    if (!sameReplayOrigin(request)) return json({ error: 'Same-origin request required' }, 403)
    if (!optedIn(request)) return new NextResponse(null, { status: 204, headers: replayPrivateHeaders })
    try {
      const body = JSON.parse(new TextDecoder().decode(await boundedBody(request, 2048)))
      const path = replayPath(body.path)
      if (!path || !Number.isInteger(body.width) || !Number.isInteger(body.height) || body.width < 1 || body.width > 4096 || body.height < 1 || body.height > 4096) return json({ error: 'Invalid recording' }, 400)
      if (!(await store.settings()).enabled) return json({ enabled: false })
      const user = await deps.currentUser()
      if (user?.role === 'admin' || user?.role === 'staff') return json({ enabled: false })
      await store.cleanup()
      const session = await store.start({ userId: user?.id || null, path, width: body.width, height: body.height })
      return session ? json(session, 201) : json({ enabled: false }, 429)
    } catch { return json({ error: 'Recording unavailable' }, 503) }
  }
  async function ingest(request: NextRequest) {
    if (!sameReplayOrigin(request)) return json({ error: 'Same-origin request required' }, 403)
    if (!optedIn(request)) return new NextResponse(null, { status: 204, headers: replayPrivateHeaders })
    const id = request.headers.get('x-replay-id') || ''
    const token = request.headers.get('authorization')?.replace(/^Bearer /, '') || ''
    const seqText = request.headers.get('x-replay-seq') || ''
    if (!validReplayId(id) || !/^[a-f0-9]{64}$/.test(token) || !/^(0|[1-9]\d{0,2})$/.test(seqText) || Number(seqText) >= 500) return json({ error: 'Invalid recording batch' }, 400)
    try {
      const body = await boundedBody(request, REPLAY_LIMITS.batchGzip)
      const result = await store.append(id, token, Number(seqText), body)
      return json({ accepted: result === 'accepted' }, result === 'accepted' ? 200 : 409)
    } catch { return json({ error: 'Recording batch rejected' }, 400) }
  }
  async function collection(request: NextRequest) {
    if (!await admin()) return json({ error: 'Admin access required' }, 401)
    const settings = await store.settings()
    if (!settings.available) return json({ settings, recordings: [], nextCursor: null })
    const userId = request.nextUrl.searchParams.get('userId')
    const device = request.nextUrl.searchParams.get('device')
    if ((userId && !/^[a-zA-Z0-9-]{1,36}$/.test(userId)) || (device && !['phone', 'desktop'].includes(device))) return json({ error: 'Invalid filter' }, 400)
    let before = null
    const cursor = request.nextUrl.searchParams.get('cursor')
    try {
      if (cursor) {
        if (cursor.length > 256 || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw new Error()
        before = JSON.parse(Buffer.from(cursor, 'base64url').toString())
        if (!before || !validReplayId(before.id) || typeof before.at !== 'string' ||
          !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{6}Z$/.test(before.at) || !Number.isFinite(Date.parse(before.at))) throw new Error()
      }
    } catch { return json({ error: 'Invalid cursor' }, 400) }
    try {
      await store.cleanup()
      const rows = await store.list({ userId, device, before })
      const recordings = rows.slice(0, 30), last = recordings[recordings.length - 1]
      return json({ settings, recordings, nextCursor: rows.length > 30 && last ? Buffer.from(JSON.stringify({ at: last.started_at, id: last.id })).toString('base64url') : null })
    } catch { return json({ error: 'Could not load recordings. Try again.' }, 503) }
  }
  async function configure(request: NextRequest) {
    const user = await admin()
    if (!user) return json({ error: 'Admin access required' }, 401)
    if (!sameReplayOrigin(request)) return json({ error: 'Same-origin request required' }, 403)
    try {
      const body = JSON.parse(new TextDecoder().decode(await boundedBody(request, 2048)))
      if (typeof body.enabled !== 'boolean' || !Number.isInteger(body.retentionDays) || body.retentionDays < 1 || body.retentionDays > 30 ||
        !Number.isInteger(body.dailyLimitMb) || body.dailyLimitMb < 10 || body.dailyLimitMb > 1024) return json({ error: 'Choose 1–30 days and a daily cap of 10–1024 MB.' }, 400)
      if (!(await store.settings()).available) return json({ error: 'Apply migration 731 first. Recording is still off.' }, 409)
      return json({ settings: await store.configure(body, user.id) })
    } catch { return json({ error: 'Settings were not saved. Try again.' }, 503) }
  }
  async function detail(_request: NextRequest, id: string) {
    if (!await admin()) return json({ error: 'Admin access required' }, 401)
    if (!validReplayId(id)) return json({ error: 'Recording not found' }, 404)
    try {
      const recording = await store.detail(id)
      return recording ? json({ recording }) : json({ error: 'Recording expired or was deleted' }, 404)
    } catch { return json({ error: 'Could not load recording' }, 503) }
  }
  async function remove(request: NextRequest, id: string) {
    if (!await admin()) return json({ error: 'Admin access required' }, 401)
    if (!sameReplayOrigin(request)) return json({ error: 'Same-origin request required' }, 403)
    if (!validReplayId(id)) return json({ error: 'Recording not found' }, 404)
    try { await store.remove(id); return json({ ok: true }) }
    catch { return json({ error: 'Recording was not deleted. Try again.' }, 503) }
  }
  return { config, start, ingest, collection, configure, detail, remove }
}
export const replayHandlers = createReplayHandlers()
