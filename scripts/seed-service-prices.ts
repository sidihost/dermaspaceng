/**
 * One-time, non-destructive load of the shared price list into Neon.
 *
 * Preview (no DB needed):
 *   npx tsx scripts/seed-service-prices.ts --out /tmp/service-prices.sql
 * After approval, with psql installed and DATABASE_URL set securely:
 *   npx tsx scripts/seed-service-prices.ts --apply --confirm-service-prices
 *
 * Requires migrations 470 and 471. Existing admin rows, including inactive
 * rows, are deliberately never overwritten. Repeat runs are safe.
 */
import { writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { SERVICES_CATALOG } from '../lib/services-catalog'
import { durationMinutes } from '../lib/services-catalog-merge'

const quote = (value: string) => "'" + value.replaceAll("'", "''") + "'"

export function buildPriceSeedSql(): string {
  const seen = new Set<string>()
  const rows = SERVICES_CATALOG.flatMap((category) => category.treatments.map((t, index) => {
    const key = `${category.slug}::${t.id}`
    if (seen.has(key) || !Number.isSafeInteger(t.priceFrom) || t.priceFrom < 0) {
      throw new Error(`Invalid shared price entry ${key}. Fix its ID/whole-Naira price before loading.`)
    }
    seen.add(key)
    return `(${quote(category.slug)}, ${quote(t.id)}, ${quote(t.name)}, ${durationMinutes(t.duration)}, ${t.priceFrom}, ${quote(t.description)}, ${Boolean(t.popular)}, ${quote(JSON.stringify(t.concerns ?? []))}::jsonb, TRUE, ${index}, ${quote(t.id)}, ${t.availableLocations?.length ? `ARRAY[${t.availableLocations.map(quote).join(',')}]::text[]` : 'NULL'})`
  }))
  if (rows.length !== 114) throw new Error(`Expected the approved 114 entries, found ${rows.length}. Review the price list before loading.`)
  return `-- Generated from lib/services-catalog.ts; never edits an existing admin row.
-- Requires migrations 470 and 471. Take a database snapshot before the approved live run.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '30s';
LOCK TABLE service_treatments_ext IN SHARE ROW EXCLUSIVE MODE;
INSERT INTO service_treatments_ext
  (category_slug, slug, name, duration_minutes, price_naira, description, popular,
   concerns, is_active, display_order, override_for_slug, available_locations)
VALUES
${rows.join(',\n')}
ON CONFLICT (category_slug, slug) DO NOTHING;
SELECT COUNT(*) AS shared_price_rows FROM service_treatments_ext
WHERE (category_slug, slug) IN (${SERVICES_CATALOG.flatMap((c) => c.treatments.map((t) => `(${quote(c.slug)}, ${quote(t.id)})`)).join(', ')});
COMMIT;
`
}

export function main(args = process.argv.slice(2)): void {
  const allowed = new Set(['--out', '--apply', '--confirm-service-prices'])
  for (let i = 0; i < args.length; i++) {
    if (!allowed.has(args[i])) throw new Error(`Unknown argument ${args[i]}. Use --out <path> to preview, or --apply --confirm-service-prices after approval.`)
    if (args[i] === '--out' && !args[++i]) throw new Error('Provide a filename after --out.')
  }
  const sql = buildPriceSeedSql()
  const out = args.indexOf('--out')
  if (out >= 0) {
    writeFileSync(args[out + 1], sql, { mode: 0o600 })
    console.log(`Dry run: wrote 114 shared prices to ${args[out + 1]}; no database connection made.`)
  }
  if (!args.includes('--apply')) {
    if (out < 0) console.log('Dry run: validated all 114 shared prices; nothing written. Use --out <path> to inspect the SQL.')
    return
  }
  if (!args.includes('--confirm-service-prices')) throw new Error('No write made. Get approval first, then add --confirm-service-prices.')
  const url = process.env.DATABASE_URL
  if (!url || !/^postgres(ql)?:\/\//.test(url)) throw new Error('No write made. Set DATABASE_URL securely to the approved Postgres database.')
  // libpq does not expand URIs supplied via PGDATABASE. Split it into
  // environment variables, keeping credentials out of shell arguments/logs.
  const parsed = new URL(url)
  const pgEnv = {
    ...process.env,
    PGDATABASE: decodeURIComponent(parsed.pathname.slice(1)),
    PGUSER: decodeURIComponent(parsed.username) || process.env.USER,
    ...(parsed.hostname ? { PGHOST: parsed.hostname } : {}),
    ...(parsed.port ? { PGPORT: parsed.port } : {}),
    ...(parsed.password ? { PGPASSWORD: decodeURIComponent(parsed.password) } : {}),
    ...(parsed.searchParams.has('sslmode') ? { PGSSLMODE: parsed.searchParams.get('sslmode')! } : {}),
    ...(parsed.searchParams.has('channel_binding') ? { PGCHANNELBINDING: parsed.searchParams.get('channel_binding')! } : {}),
    PGCONNECT_TIMEOUT: '15',
  }
  const result = spawnSync('psql', ['--no-psqlrc', '--set', 'ON_ERROR_STOP=1'], {
    input: sql, encoding: 'utf8', env: pgEnv,
  })
  if (result.error) throw new Error('No load completed. Install PostgreSQL psql and retry the approved command.')
  if (result.status !== 0) throw new Error('Load failed and the transaction was rolled back. Check migrations 470/471, database access and lock availability; retry after fixing them.')
  console.log(result.stdout)
  console.log('Load committed. Verify shared_price_rows = 114 above; existing admin edits were preserved.')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try { main() } catch (error) {
    console.error(error instanceof Error ? error.message : 'Price load failed; inspect configuration before retrying.')
    process.exitCode = 1
  }
}
