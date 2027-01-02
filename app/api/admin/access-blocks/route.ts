// /api/admin/access-blocks: admin only
//   GET     the block list and whether Cloudflare has it
//   POST    { kind, value, note?, confirmed? } block a country or IP address
//   PUT     send the saved list to Cloudflare again
//   DELETE  ?id= unblock

import { NextResponse, type NextRequest } from 'next/server'
import { requireAdmin } from '@/lib/auth'
import { parseJsonBody, requireSameOrigin } from '@/lib/api-guard'
import { logStaffActivity } from '@/lib/activity-log'
import { SUPPORTED_COUNTRY_CODES } from '@/lib/geo-blocking'
import {
  HOME_COUNTRY,
  countryName,
  ipInRanges,
  parseCountry,
  parseIpBlock,
  resolveVisitor,
} from '@/lib/access-blocks'
import { BUILT_IN_BLOCKS } from '@/lib/access-gate'
import {
  addAccessBlock,
  isMissingTable,
  listAccessBlocks,
  removeAccessBlock,
} from '@/lib/access-blocks-store'
import { getCloudflareState, syncCloudflare } from '@/lib/cloudflare-firewall'

export const dynamic = 'force-dynamic'

const fail = (error: string, status: number, extra: Record<string, unknown> = {}) =>
  NextResponse.json({ error, ...extra }, { status })

const SETUP_NEEDED = 'The database update for blocking has not been run yet.'

async function guard(request: NextRequest, change: boolean) {
  if (change) {
    const crossSite = requireSameOrigin(request)
    if (crossSite) return { response: crossSite }
  }
  try {
    return { admin: await requireAdmin() }
  } catch {
    return { response: fail('Forbidden', 403) }
  }
}

async function currentState(request: NextRequest, status = 200) {
  const you = resolveVisitor(request.headers)
  // The middleware has already rewritten the address headers, so Cloudflare's
  // own request id is what shows that this visit came through it.
  const base = {
    you: { ip: you.ip, country: you.country },
    throughCloudflare: request.headers.has('cf-ray'),
  }
  try {
    const [blocks, cloudflare] = await Promise.all([listAccessBlocks(), getCloudflareState()])
    return NextResponse.json({ ...base, ready: true, blocks, cloudflare }, { status })
  } catch (err) {
    if (!isMissingTable(err)) throw err
    return NextResponse.json({
      ...base,
      ready: false,
      blocks: BUILT_IN_BLOCKS.countries.map((value) => ({
        id: value,
        kind: 'country',
        value,
        note: null,
        createdAt: null,
        createdBy: null,
      })),
      cloudflare: null,
    })
  }
}

async function run(action: () => Promise<Response>): Promise<Response> {
  try {
    return await action()
  } catch (err) {
    if (isMissingTable(err)) return fail(SETUP_NEEDED, 503)
    console.error('[access-blocks] request failed:', err)
    return fail('Something went wrong. Please try again.', 500)
  }
}

export async function GET(request: NextRequest) {
  const { response } = await guard(request, false)
  if (response) return response
  return run(() => currentState(request))
}

export async function POST(request: NextRequest) {
  const { admin, response } = await guard(request, true)
  if (response) return response
  const parsed = await parseJsonBody<Record<string, unknown>>(request, 4096)
  if (parsed.ok === false) return parsed.response
  const body = parsed.data ?? {}
  const you = resolveVisitor(request.headers)
  const note =
    typeof body.note === 'string' && body.note.trim() ? body.note.trim().slice(0, 200) : null

  let kind: 'country' | 'ip'
  let value: string
  if (body.kind === 'country') {
    const code = parseCountry(body.value)
    if (!code) return fail('Choose a country from the list.', 400)
    if (code === HOME_COUNTRY) return fail('Nigeria is your home market, so it can’t be blocked.', 400)
    if (code === you.country) {
      return fail(`You are in ${countryName(code)} now. Blocking it would lock you out.`, 400)
    }
    if ((SUPPORTED_COUNTRY_CODES as readonly string[]).includes(code) && body.confirmed !== true) {
      return fail(
        code === 'US'
          ? 'Customers book from the United States, and Google visits your site from there. Blocking it can remove you from search results.'
          : `Customers book from ${countryName(code)}. They will lose access to the site.`,
        409,
        { needsConfirmation: true },
      )
    }
    kind = 'country'
    value = code
  } else if (body.kind === 'ip') {
    const ip = parseIpBlock(body.value)
    if (ip.ok === false) return fail(ip.error, 400)
    if (ipInRanges(you.ip, [ip.value])) {
      return fail('That is your own address. Blocking it would lock you out.', 400)
    }
    kind = 'ip'
    value = ip.value
  } else {
    return fail('Choose a country or an IP address.', 400)
  }

  return run(async () => {
    const added = await addAccessBlock({ kind, value, note, createdBy: admin!.id })
    if (!added) return fail('That is already blocked.', 409)
    await logStaffActivity({
      staffId: admin!.id,
      actionType: 'access_blocked',
      entityType: 'access_block',
      entityId: value,
      description: `Blocked ${kind === 'country' ? countryName(value) : value}`,
    })
    await syncCloudflare(admin!.id)
    return currentState(request, 201)
  })
}

export async function PUT(request: NextRequest) {
  const { admin, response } = await guard(request, true)
  if (response) return response
  return run(async () => {
    await syncCloudflare(admin!.id)
    return currentState(request)
  })
}

export async function DELETE(request: NextRequest) {
  const { admin, response } = await guard(request, true)
  if (response) return response
  const id = new URL(request.url).searchParams.get('id') ?? ''
  if (!/^\d{1,18}$/.test(id)) return fail('Not found', 404)
  return run(async () => {
    const removed = await removeAccessBlock(id)
    if (removed) {
      await logStaffActivity({
        staffId: admin!.id,
        actionType: 'access_unblocked',
        entityType: 'access_block',
        entityId: removed.value,
        description: `Unblocked ${removed.kind === 'country' ? countryName(removed.value) : removed.value}`,
      })
      await syncCloudflare(admin!.id)
    }
    return currentState(request)
  })
}
