import { getEmailTemplate } from './email'
import { renderEmailButton } from './email-banner'
import { resolveEmailSender } from './email-senders'
import { sendTransactionalEmail } from './email-transport'
import { resolveEmailOrigin } from './email-url'

export interface PolicyUpdateEmailInput {
  firstName: string
  version: string
  effectiveDate: string
  summary: string
  requireAcceptance: boolean
  isTest?: boolean
}

function escapeHtml(value: string): string {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!)
}

/** Pure rendering: policy content is plain text, never trusted template HTML. */
export function renderPolicyUpdateEmail(
  input: PolicyUpdateEmailInput,
  options: { previewOrigin?: string } = {},
): string {
  const origin = resolveEmailOrigin()
  const url = (slug: string) =>
    escapeHtml(`${origin}/${slug}?version=${encodeURIComponent(input.version)}`)
  const effectiveDate = /^\d{4}-\d{2}-\d{2}$/.test(input.effectiveDate)
    && !Number.isNaN(Date.parse(`${input.effectiveDate}T00:00:00Z`))
    ? new Date(`${input.effectiveDate}T00:00:00Z`).toLocaleDateString('en-GB', {
        day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
      })
    : input.effectiveDate
  const action = input.requireAcceptance
    ? 'Please review the updated policies and accept them when prompted in your Dermaspace account.'
    : 'No action is required. You can review the updated policies at any time.'
  const reviewUrl = input.requireAcceptance ? escapeHtml(`${origin}/dashboard`) : url('terms')
  const content = `
    ${input.isTest ? '<p style="margin:0 0 16px;font-size:13px;line-height:1.6;color:#595959;"><strong>Draft test</strong> — policy links become available after publication.</p>' : ''}
    <h1 style="margin:0 0 20px;font-size:24px;line-height:1.25;color:#1c1e21;">Our policies are being updated</h1>
    <p style="margin:0 0 16px;font-size:15px;line-height:1.6;">Hi ${escapeHtml(input.firstName.trim() || 'there')},</p>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6;">We have updated the policies for using Dermaspace and Derma AI.</p>
    <h2 style="margin:0 0 8px;font-size:18px;line-height:1.4;color:#1c1e21;">What changed</h2>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6;overflow-wrap:anywhere;">${escapeHtml(input.summary).replace(/\r?\n/g, '<br />')}</p>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6;"><strong>Effective date:</strong> ${escapeHtml(effectiveDate)}</p>
    <p style="margin:0 0 20px;font-size:15px;line-height:1.6;">${action}</p>
    ${renderEmailButton(reviewUrl, input.requireAcceptance ? 'Review &amp; accept policies' : 'Review updated policies', origin)}
    <h2 style="margin:0 0 12px;font-size:18px;line-height:1.4;color:#1c1e21;">Read the full policies</h2>
    <p style="margin:0 0 12px;font-size:15px;line-height:1.6;"><a href="${url('terms')}" style="color:#7B2D8E;text-decoration:underline;">Terms of Service</a></p>
    <p style="margin:0 0 12px;font-size:15px;line-height:1.6;"><a href="${url('privacy')}" style="color:#7B2D8E;text-decoration:underline;">Privacy Policy</a></p>
    <p style="margin:0 0 24px;font-size:15px;line-height:1.6;"><a href="${url('derma-ai-terms')}" style="color:#7B2D8E;text-decoration:underline;">Derma AI Terms</a></p>
    <p style="margin:0;font-size:13px;line-height:1.6;color:#595959;">This is a service notice about your Dermaspace account, not a marketing email. You are receiving it regardless of your marketing preferences.</p>`

  const html = getEmailTemplate(content, {
    banner: 'policy',
    emailTitle: 'Dermaspace policy update',
    preheader: `Our policies take effect on ${effectiveDate}. ${input.requireAcceptance ? 'Please review and accept.' : 'No action required.'}`,
    sender: 'general',
  })
  // Preview the artwork from THIS deployment, not whatever happens to be
  // live on the canonical domain. Sent mail always keeps canonical URLs.
  return options.previewOrigin
    ? html.replaceAll(`src="${origin}/`, `src="${escapeHtml(options.previewOrigin)}/`)
    : html
}

export async function sendPolicyUpdateEmail(
  input: PolicyUpdateEmailInput & { email: string; deliveryKey?: string },
): Promise<boolean> {
  return sendTransactionalEmail({
    from: resolveEmailSender('general').from,
    to: input.email,
    subject: `${input.isTest ? '[Test] ' : ''}Dermaspace policy update`,
    html: renderPolicyUpdateEmail(input),
    ...(input.deliveryKey ? { idempotencyKey: input.deliveryKey } : {}),
  })
}
