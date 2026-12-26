import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { getAdminPermissions } from '@/lib/admin-permissions'
import { INITIAL_POLICY_DOCUMENTS } from '@/lib/policy-initial'
import { validatePolicyDraft } from '@/lib/policy-types'
import {
  policiesAvailable, getPolicyAudienceCount, listPolicyVersions, savePolicyDraft,
  getPolicyById, publishPolicy,
} from '@/lib/policy-store'
import { renderPolicyUpdateEmail, sendPolicyUpdateEmail } from '@/lib/policy-email'
import { deliverPolicyBatch } from '@/lib/policy-delivery'

export const dynamic = 'force-dynamic'
export const maxDuration = 300
const response = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

async function operator() {
  const user = await getCurrentUser()
  return user && getAdminPermissions(user).isSuperAdmin ? user : null
}
export async function GET() {
  const user = await operator()
  if (!user) return response({ error: 'Super admin access required.' }, 403)
  try {
    const available = await policiesAvailable()
    const [versions, audienceCount] = available
      ? await Promise.all([listPolicyVersions(), getPolicyAudienceCount()])
      : [[], 0]
    return response({ available, initialDocuments: INITIAL_POLICY_DOCUMENTS, versions, audienceCount })
  } catch {
    return response({ error: 'Could not load policies. Check database availability.' }, 503)
  }
}
export async function POST(request: NextRequest) {
  const user = await operator()
  if (!user) return response({ error: 'Super admin access required.' }, 403)
  // Authenticated service-email actions must originate from this admin app.
  // Next can normalize nextUrl to the bind host (0.0.0.0) behind a proxy.
  // Browser Host is the actual destination and cannot be changed by a
  // cross-origin form/fetch. Do not trust an arbitrary forwarded-host header.
  let sameOrigin = false
  try {
    const origin = new URL(request.headers.get('origin') ?? '')
    sameOrigin = ['http:', 'https:'].includes(origin.protocol) &&
      origin.host === request.headers.get('host')
  } catch { /* Missing / malformed origin is not an editor action. */ }
  if (!sameOrigin) {
    return response({ error: 'Please use the policy editor on this site.' }, 403)
  }
  try {
    if (!(await policiesAvailable())) return response({ error: 'Run scripts/730-policy-publishing.sql before editing policies.' }, 503)
    if (Number(request.headers.get('content-length') ?? 0) > 1_000_000) return response({ error: 'Policy text is too long.' }, 413)
    const raw = await request.text()
    if (raw.length > 1_000_000) return response({ error: 'Policy text is too long.' }, 413)
    let data: Record<string, unknown>
    try { data = JSON.parse(raw) } catch { return response({ error: 'Invalid JSON.' }, 400) }
    if (!data || typeof data !== 'object') return response({ error: 'Invalid action.' }, 400)
    if (data.action === 'save') {
      const input = validatePolicyDraft(data)
      return response({ draft: await savePolicyDraft(input, user.id) })
    }
    if (data.action === 'preview') {
      const input = validatePolicyDraft(data)
      return response({ html: renderPolicyUpdateEmail({
        firstName: user.first_name, version: 'preview', effectiveDate: input.effectiveDate,
        summary: input.summary, requireAcceptance: input.requireAcceptance,
      }, { previewOrigin: request.headers.get('origin')! }) })
    }
    if (typeof data.id !== 'string' || !/^[a-f0-9-]{36}$/.test(data.id)) return response({ error: 'Choose a saved draft or version.' }, 400)
    const policy = await getPolicyById(data.id)
    if (!policy) return response({ error: 'Policy not found.' }, 404)
    if (data.action === 'test') {
      if (!/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(user.email) || /\.(local|invalid|test)$/.test(user.email)) {
        return response({ error: 'Add a real address to your admin account before sending a test.' }, 400)
      }
      const ok = await sendPolicyUpdateEmail({
        email: user.email, firstName: user.first_name, version: policy.version,
        effectiveDate: policy.effectiveDate, summary: policy.summary, requireAcceptance: policy.requireAcceptance,
        isTest: true,
      })
      return ok ? response({ message: 'Test sent to your admin email address.' })
        : response({ error: 'Test was not confirmed. Check your email transport settings.' }, 502)
    }
    if (data.action === 'publish') {
      if (data.confirm !== true || !Number.isSafeInteger(data.revision) || !Number.isSafeInteger(data.confirmAudienceCount) ||
          Number(data.confirmAudienceCount) < 0) return response({ error: 'Review and confirm the audience before publishing.' }, 400)
      const version = await publishPolicy(data.id, Number(data.revision), Number(data.confirmAudienceCount), user.id)
      const delivery = await deliverPolicyBatch(data.id)
      return response({ version, delivery })
    }
    if (data.action === 'resume') return response({ delivery: await deliverPolicyBatch(data.id) })
    return response({ error: 'Unknown policy action.' }, 400)
  } catch (error) {
    const message = error instanceof Error ? error.message : ''
    const known = /required|Choose|Include|Each policy|Invalid|Reload|draft|audience changed|must be|too long|between|section|Super admin|Publish this/i.test(message)
    if (known) return response({ error: message }, /changed|Reload/.test(message) ? 409 : 400)
    console.error('[admin/policies] action failed', error)
    return response({ error: 'Action could not be confirmed. Reload to check publication and delivery status before trying again.' }, 500)
  }
}
