import { randomUUID } from 'crypto'
import { query } from './db'
import { CURRENT_LEGAL_VERSION } from './legal'
import type { PolicyDeliveryCounts, PolicyDraftInput, PolicyVersion } from './policy-types'

type Row = {
  id: string; version: string; revision: number; status: 'draft' | 'published'
  documents: PolicyVersion['documents']; summary: string; effective_date: string | Date
  require_acceptance: boolean; created_at: string; published_at: string | null
  publication_number?: string | number | null
}
/** Neon/pg decodes DATE as Date in Node; adapters may return ISO strings. */
function dateOnly(value: string | Date): string {
  // Do not use instanceof: database clients/tests can return Dates from a
  // different JS realm, which would otherwise become the year-less "Fri Jan 15".
  return typeof value === 'string' ? value.slice(0, 10) : value.toISOString().slice(0, 10)
}
function unpack(row: Row): PolicyVersion {
  return {
    id: row.id, version: row.version, revision: row.revision, status: row.status,
    documents: row.documents, summary: row.summary,
    effectiveDate: dateOnly(row.effective_date),
    requireAcceptance: row.require_acceptance,
    createdAt: new Date(row.created_at).toISOString(),
    publishedAt: row.published_at ? new Date(row.published_at).toISOString() : null,
    publicationNumber: row.publication_number == null ? undefined : Number(row.publication_number),
  }
}
function missingTable(error: unknown): boolean {
  return !!error && typeof error === 'object' && (error as { code?: string }).code === '42P01'
}
export async function policiesAvailable(): Promise<boolean> {
  const { rows } = await query<{ ready: boolean }>(`SELECT
    to_regclass('public.policy_versions') IS NOT NULL AND
    to_regclass('public.policy_deliveries') IS NOT NULL AS ready`)
  return rows[0]?.ready === true
}

/** No writes / schema creation on the public path. Missing migration means exact legacy behavior. */
export async function getPublishedPolicy(version?: string): Promise<PolicyVersion | null> {
  if (version === CURRENT_LEGAL_VERSION) return null
  try {
    const { rows } = version
      ? await query<Row>("SELECT *, effective_date::text AS effective_date FROM policy_versions WHERE status = 'published' AND version = $1 LIMIT 1", [version])
      : await query<Row>("SELECT *, effective_date::text AS effective_date FROM policy_versions WHERE status = 'published' ORDER BY publication_number DESC LIMIT 1")
    return rows[0] ? unpack(rows[0]) : null
  } catch (error) {
    if (missingTable(error)) return null
    // Never silently replace a published policy with obsolete hard-coded text on DB outages.
    throw error
  }
}

export async function getCurrentLegalState() {
  const baseline = {
    version: CURRENT_LEGAL_VERSION, acceptanceVersion: CURRENT_LEGAL_VERSION,
    effectiveDate: CURRENT_LEGAL_VERSION, summary: '', requireAcceptance: true,
    acceptanceEffectiveDate: CURRENT_LEGAL_VERSION, acceptanceSummary: '',
  }
  try {
    // A single statement snapshot keeps the displayed and required versions consistent.
    const { rows } = await query<Row>(`SELECT *, effective_date::text AS effective_date FROM policy_versions WHERE status = 'published'
      AND (publication_number = (SELECT MAX(publication_number) FROM policy_versions WHERE status = 'published')
        OR publication_number = (SELECT MAX(publication_number) FROM policy_versions WHERE status = 'published' AND require_acceptance))
      ORDER BY publication_number DESC`)
    if (!rows.length) return baseline
    const latest = unpack(rows[0])
    const required = rows.find(r => r.require_acceptance)
    return {
      version: latest.version, acceptanceVersion: required?.version ?? CURRENT_LEGAL_VERSION,
      effectiveDate: latest.effectiveDate, summary: latest.summary, requireAcceptance: latest.requireAcceptance,
      acceptanceEffectiveDate: required ? dateOnly(required.effective_date) : CURRENT_LEGAL_VERSION,
      acceptanceSummary: required?.summary ?? '',
      acceptanceDocuments: required?.documents.map(document => {
        const body = document.sections[0]?.body ?? ''
        return {
          slug: document.slug, title: document.title,
          excerpt: body.length > 420 ? `${body.slice(0, 420).replace(/\s+\S*$/, '')}…` : body,
        }
      }) ?? [],
    }
  } catch (error) {
    if (missingTable(error)) return baseline
    throw error
  }
}

export async function getPolicyAudienceCount(): Promise<number> {
  const { rows } = await query<{ count: string }>(`SELECT COUNT(*)::text AS count FROM users u
    WHERE policy_user_active(to_jsonb(u)) AND policy_email_eligible(u.email)`)
  return Number(rows[0]?.count ?? 0)
}
export async function getPolicyDeliveryCounts(id: string): Promise<PolicyDeliveryCounts> {
  const { rows } = await query<{ state: keyof PolicyDeliveryCounts; count: string }>(
    'SELECT state, COUNT(*)::text AS count FROM policy_deliveries WHERE policy_id = $1 GROUP BY state', [id])
  const counts: PolicyDeliveryCounts = { pending: 0, sending: 0, sent: 0, failed: 0, skipped: 0 }
  for (const row of rows) counts[row.state] = Number(row.count)
  return counts
}
export async function listPolicyVersions(): Promise<PolicyVersion[]> {
  const { rows } = await query<Row>('SELECT *, effective_date::text AS effective_date FROM policy_versions ORDER BY created_at DESC')
  return Promise.all(rows.map(async row => ({
    ...unpack(row), ...(row.status === 'published' ? { delivery: await getPolicyDeliveryCounts(row.id) } : {}),
  })))
}
export async function getPolicyById(id: string): Promise<PolicyVersion | null> {
  const { rows } = await query<Row>('SELECT *, effective_date::text AS effective_date FROM policy_versions WHERE id = $1', [id])
  return rows[0] ? unpack(rows[0]) : null
}
export async function savePolicyDraft(input: PolicyDraftInput, actor: string): Promise<PolicyVersion> {
  const id = input.id ?? randomUUID()
  const params = [JSON.stringify(input.documents), input.summary, input.effectiveDate, input.requireAcceptance, id]
  const { rows } = input.id
    ? await query<Row>(`UPDATE policy_versions SET documents = $1::jsonb, summary = $2, effective_date = $3::date,
        require_acceptance = $4, revision = revision + 1, updated_at = NOW()
        WHERE id = $5 AND revision = $6 AND status = 'draft' RETURNING *, effective_date::text AS effective_date`, [...params, input.revision])
    : await query<Row>(`INSERT INTO policy_versions (documents, summary, effective_date, require_acceptance, id, version, created_by)
        VALUES ($1::jsonb, $2, $3::date, $4, $5, $6, $7) RETURNING *, effective_date::text AS effective_date`, [...params, `policy-${id}`, actor])
  if (!rows[0]) throw new Error('This draft changed or was published. Reload before saving.')
  return unpack(rows[0])
}
export async function publishPolicy(id: string, revision: number, count: number, actor: string): Promise<PolicyVersion> {
  await query('SELECT publish_policy($1, $2, $3, $4)', [id, revision, count, actor])
  const version = await getPolicyById(id)
  if (!version) throw new Error('Policy not found.')
  return version
}
