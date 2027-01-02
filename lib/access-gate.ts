/**
 * Reads the live block list for the middleware and `/api/geo`. Edge-safe.
 *
 * Refreshed from the database at most every 15 seconds per instance. When the
 * database is slow or down the last good list stays in force. Before
 * scripts/740-access-blocks.sql has run, the original built-in countries apply.
 */
import { neon } from '@neondatabase/serverless'
import { isDatabaseConfigured } from './db'
import { BLOCKED_COUNTRY_CODES } from './geo-blocking'
import type { ActiveBlocks } from './access-blocks'

const CACHE_TTL_MS = 15_000
const QUERY_TIMEOUT_MS = 1_500

export const BUILT_IN_BLOCKS: ActiveBlocks = { countries: [...BLOCKED_COUNTRY_CODES], ips: [] }

let current: ActiveBlocks = BUILT_IN_BLOCKS
let expiresAt = 0
let pending: Promise<void> | null = null

async function refresh(): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const sql = neon(process.env.DATABASE_URL!)
    const rows = (await Promise.race([
      sql`SELECT kind, value FROM access_blocks ORDER BY created_at DESC, id DESC`,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timed out')), QUERY_TIMEOUT_MS)
      }),
    ])) as { kind: string; value: string }[]
    current = {
      countries: rows.filter((row) => row.kind === 'country').map((row) => row.value),
      ips: rows.filter((row) => row.kind === 'ip').map((row) => row.value),
    }
  } catch (err) {
    // 42P01: the table has not been created yet. Expected, so stay quiet.
    if ((err as { code?: string })?.code !== '42P01') {
      console.warn('[access-gate] block list lookup failed:', err)
    }
  } finally {
    clearTimeout(timer)
    expiresAt = Date.now() + CACHE_TTL_MS
    pending = null
  }
}

export async function getActiveBlocks(): Promise<ActiveBlocks> {
  if (!isDatabaseConfigured(process.env.DATABASE_URL)) return BUILT_IN_BLOCKS
  if (expiresAt <= Date.now()) {
    pending ??= refresh()
    await pending
  }
  return current
}
