import { sql } from '@/lib/db'
import type { ActiveBlocks } from '@/lib/access-blocks'

export interface AccessBlock {
  id: string
  kind: 'country' | 'ip'
  value: string
  note: string | null
  createdAt: string
  createdBy: string | null
}

export function isMissingTable(err: unknown): boolean {
  return (err as { code?: string })?.code === '42P01'
}

export async function listAccessBlocks(): Promise<AccessBlock[]> {
  const rows = await sql`
    SELECT b.id::text AS id, b.kind, b.value, b.note, b.created_at,
           NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), '') AS created_by_name
    FROM access_blocks b
    LEFT JOIN users u ON u.id = b.created_by
    ORDER BY b.created_at DESC, b.id DESC
  `
  return rows.map((row) => ({
    id: String(row.id),
    kind: row.kind === 'ip' ? 'ip' : 'country',
    value: String(row.value),
    note: (row.note as string | null) ?? null,
    createdAt: new Date(row.created_at as string).toISOString(),
    createdBy: (row.created_by_name as string | null) ?? null,
  }))
}

export function toActiveBlocks(blocks: Pick<AccessBlock, 'kind' | 'value'>[]): ActiveBlocks {
  return {
    countries: blocks.filter((b) => b.kind === 'country').map((b) => b.value),
    ips: blocks.filter((b) => b.kind === 'ip').map((b) => b.value),
  }
}

/** False when it was already blocked. */
export async function addAccessBlock(input: {
  kind: 'country' | 'ip'
  value: string
  note: string | null
  createdBy: string
}): Promise<boolean> {
  const rows = await sql`
    INSERT INTO access_blocks (kind, value, note, created_by)
    VALUES (${input.kind}, ${input.value}, ${input.note}, ${input.createdBy})
    ON CONFLICT (kind, value) DO NOTHING
    RETURNING id
  `
  return rows.length > 0
}

export async function removeAccessBlock(
  id: string,
): Promise<{ kind: 'country' | 'ip'; value: string } | null> {
  const rows = await sql`
    DELETE FROM access_blocks WHERE id = ${id}::bigint RETURNING kind, value
  `
  return (rows[0] as { kind: 'country' | 'ip'; value: string } | undefined) ?? null
}
