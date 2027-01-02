/**
 * Keeps one Cloudflare custom rule equal to the `access_blocks` table.
 *
 * Only the rule carrying RULE_REF is ever created, changed or deleted. Any other
 * rule in the Cloudflare account is left alone.
 * API: https://developers.cloudflare.com/waf/custom-rules/create-api/
 */
import { sql } from '@/lib/db'
import { buildCloudflareExpression } from '@/lib/access-blocks'
import { listAccessBlocks, toActiveBlocks } from '@/lib/access-blocks-store'

const API = 'https://api.cloudflare.com/client/v4'
const PHASE = 'http_request_firewall_custom'
const SETTINGS_KEY = 'cloudflare_access_blocks'
export const RULE_REF = 'dermaspace_access_blocks'

interface SavedSync {
  expression: string | null
  syncedAt: string | null
  error: string | null
}

export interface CloudflareState {
  configured: boolean
  inSync: boolean
  syncedAt: string | null
  error: string | null
  omittedIps: number
}

interface Rule {
  id: string
  ref?: string
}

class CloudflareError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

function credentials() {
  const zone = process.env.CLOUDFLARE_ZONE_ID?.trim()
  const token = process.env.CLOUDFLARE_FIREWALL_TOKEN?.trim()
  return zone && token ? { zone, token } : null
}

async function call<T>(
  auth: { zone: string; token: string },
  method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
  path: string,
  body?: unknown,
): Promise<T> {
  let res: Response
  try {
    res = await fetch(`${API}/zones/${encodeURIComponent(auth.zone)}/rulesets${path}`, {
      method,
      headers: { Authorization: `Bearer ${auth.token}`, 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      signal: AbortSignal.timeout(8_000),
    })
  } catch {
    throw new CloudflareError('Cloudflare did not answer. Try again in a minute.', 0)
  }
  const data = (await res.json().catch(() => null)) as
    | { success?: boolean; result?: T; errors?: { message?: string }[] }
    | null
  if (!res.ok || data?.success === false) {
    if (res.status === 401 || res.status === 403) {
      throw new CloudflareError(
        'Cloudflare refused the token. It needs the "Zone WAF: Edit" permission for this domain.',
        res.status,
      )
    }
    const reason = data?.errors?.map((e) => e.message).filter(Boolean).join(' ').slice(0, 300)
    throw new CloudflareError(reason || `Cloudflare returned an error (${res.status}).`, res.status)
  }
  return data?.result as T
}

async function push(auth: { zone: string; token: string }, expression: string | null) {
  let ruleset: { id: string; rules?: Rule[] } | null = null
  try {
    ruleset = await call(auth, 'GET', `/phases/${PHASE}/entrypoint`)
  } catch (err) {
    // A domain with no custom rules yet has no ruleset.
    if (!(err instanceof CloudflareError) || err.status !== 404) throw err
  }
  const existing = ruleset?.rules?.find((rule) => rule.ref === RULE_REF)

  if (!expression) {
    if (ruleset && existing) await call(auth, 'DELETE', `/${ruleset.id}/rules/${existing.id}`)
    return
  }
  const rule = {
    ref: RULE_REF,
    description: 'Blocked visitors (managed in Dermaspace admin)',
    expression,
    action: 'block',
    enabled: true,
  }
  if (!ruleset) {
    await call(auth, 'POST', '', { name: 'default', kind: 'zone', phase: PHASE, rules: [rule] })
  } else if (existing) {
    await call(auth, 'PATCH', `/${ruleset.id}/rules/${existing.id}`, rule)
  } else {
    await call(auth, 'POST', `/${ruleset.id}/rules`, rule)
  }
}

async function readSaved(): Promise<SavedSync | null> {
  const rows = await sql`SELECT value FROM app_settings WHERE key = ${SETTINGS_KEY} LIMIT 1`
  return (rows[0]?.value as SavedSync | undefined) ?? null
}

async function save(value: SavedSync, adminId: string) {
  await sql`
    INSERT INTO app_settings (key, value, updated_by, updated_at)
    VALUES (${SETTINGS_KEY}, ${JSON.stringify(value)}::jsonb, ${adminId}, NOW())
    ON CONFLICT (key) DO UPDATE
      SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = NOW()
  `
}

const wanted = async () => buildCloudflareExpression(toActiveBlocks(await listAccessBlocks()))

export async function getCloudflareState(): Promise<CloudflareState> {
  const configured = credentials() !== null
  const [saved, target] = await Promise.all([readSaved(), wanted()])
  return {
    configured,
    inSync:
      configured && !!saved?.syncedAt && !saved.error && saved.expression === target.expression,
    syncedAt: saved?.syncedAt ?? null,
    error: configured ? (saved?.error ?? null) : null,
    omittedIps: target.omittedIps,
  }
}

/**
 * Never throws: the block is already saved and enforced by the site, so a
 * Cloudflare problem is reported on the page instead of failing the request.
 */
export async function syncCloudflare(adminId: string): Promise<void> {
  const auth = credentials()
  if (!auth) return
  try {
    let previous: SavedSync | null = null
    try {
      previous = await readSaved()
      // Read the list again after each push, in case another admin changed it meanwhile.
      for (let attempt = 0; attempt < 3; attempt++) {
        const { expression } = await wanted()
        await push(auth, expression)
        await save({ expression, syncedAt: new Date().toISOString(), error: null }, adminId)
        if ((await wanted()).expression === expression) return
      }
    } catch (err) {
      const message =
        err instanceof CloudflareError ? err.message : 'The list could not be sent to Cloudflare.'
      if (!(err instanceof CloudflareError)) console.error('[cloudflare-firewall] sync failed:', err)
      await save(
        {
          expression: previous?.expression ?? null,
          syncedAt: previous?.syncedAt ?? null,
          error: message,
        },
        adminId,
      )
    }
  } catch (err) {
    console.error('[cloudflare-firewall] could not record the sync result:', err)
  }
}
