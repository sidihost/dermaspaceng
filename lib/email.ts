import QRCode from 'qrcode'
import { sendTransactionalEmail, type EmailAttachment } from './email-transport'
import { buildGiftCardVerificationUrl } from './gift-card-code-helpers'
import {
  findGiftCardDesignById,
  getGiftCardOccasionMeta,
} from './gift-card-templates'
import {
  resolveEmailSender,
  type EmailSenderCategory,
} from './email-senders'

interface EmailOptions {
  to: string
  subject: string
  html: string
  sender?: EmailSenderCategory
  /** Inline images referenced from the HTML as cid:… */
  attachments?: EmailAttachment[]
}

// Brand color — exported below so individual templates can reference
// it without re-declaring the hex everywhere.
const BRAND_COLOR = '#7B2D8E'
// Public origin for absolute image URLs inside transactional emails.
//
// We INTENTIONALLY do NOT fall back to `NEXT_PUBLIC_APP_URL` here.
// That variable is whatever the current deployment is running on —
// on preview deployments it's the preview hostname, on local dev
// it's `http://localhost:3000`. Both leaked into outgoing emails and
// broke the header logo + footer link (the logo image 404s outside
// the dev machine; the preview hostnames eventually rotate away).
//
// Emails always render in the recipient's inbox days or weeks after
// they're sent, so every asset URL has to point at the canonical
// production origin. The optional `EMAIL_PUBLIC_URL` override stays
// available for staging environments that genuinely want a different
// origin, but the default is the live marketing domain.
import { resolveEmailOrigin } from './email-url'
import {
  GIFT_CARD_EMAIL_PHONE_CSS,
  formatGiftCardEmailAmount,
  renderGiftCardEmailCard,
} from './gift-card-email'

const PUBLIC_ORIGIN = resolveEmailOrigin()

/**
 * Resolve an avatar / portrait reference to an absolute URL suitable
 * for an email `<img>` tag.
 *
 * - Already-absolute URLs (http://, https://) are returned as-is.
 * - Root-relative paths (e.g. `/avatars/m1.jpg`) get the production
 *   origin prepended so the asset loads from the live site.
 * - Blob storage URLs and similar absolute references are passed
 *   through untouched.
 * - Falsy / empty inputs return `null` so the caller can decide
 *   whether to fall back to an initial-disc treatment.
 */
function absolutizeAssetUrl(src: string | null | undefined): string | null {
  if (!src) return null
  const trimmed = String(src).trim()
  if (!trimmed) return null
  if (/^https?:\/\//i.test(trimmed)) return trimmed
  if (trimmed.startsWith('//')) return `https:${trimmed}`
  if (trimmed.startsWith('/')) return `${PUBLIC_ORIGIN}${trimmed}`
  // Anything else (e.g. `avatars/m1.jpg` without leading slash) is
  // still treated as site-relative for safety.
  return `${PUBLIC_ORIGIN}/${trimmed}`
}

interface EmailTemplateOptions {
  /** Hidden Gmail / Apple Mail preview line (~90 chars shown next
   *  to the subject in inbox lists). Massively improves preview
   *  quality when set per-template. Omitted when undefined. */
  preheader?: string
  /** Tiny uppercase chip rendered above the hero ("APPOINTMENT
   *  CONFIRMED", "WELCOME ABOARD", etc.) — sets context the moment
   *  the email opens. */
  eyebrow?: string
  /** Optional illustrated hero image. MUST be an absolute URL
   *  (email clients block relative paths). Pair with `heroAlt`
   *  for screen readers and image-blocking clients. */
  heroImage?: string
  /** Alt text for the hero. Required when `heroImage` is set. */
  heroAlt?: string
  /** Background color behind the hero image — matches the
   *  illustration's negative space so transparent-PNG hero art
   *  blends seamlessly. Defaults to a soft brand-purple wash. */
  heroBg?: string
  /** Context-specific HTML <title> (e.g. "Dermaspace Support",
   *  "Dermaspace Security"). Defaults from `sender` when provided. */
  emailTitle?: string
  /** Optional sender category used to derive the default HTML <title>. */
  sender?: EmailSenderCategory
}

/**
 * Base email template — table-based, inline-styled, email-client
 * safe. Width pinned at 560px — slightly narrower than the
 * historical 600px so the body reads compactly on phones (the
 * Cloudflare / Linear / Stripe transactional shells all sit in
 * the 560–600 band; we picked the tighter end). Mirrors what
 * big tech transactional emails ship:
 *
 *   1. Thin brand accent strip at the very top — identifies the
 *      sender even when the recipient client hides external imagery.
 *   2. Header bar with the Dermaspace LOGO ONLY (no wordmark text)
 *      and a subtle "ESTHETIC & WELLNESS" caption on the right,
 *      hairline divider underneath. The logo file already contains
 *      the Dermaspace mark visually — adding a separate "Dermaspace"
 *      text next to it created the doubled-up brand we used to ship.
 *   3. Optional eyebrow chip + hero illustration — used for
 *      milestone emails (welcome, booking confirmed, receipt,
 *      ticket created / resolved).
 *   4. Content block (passed in by the caller, rendered as-is).
 *   5. Footer with a contact icon row, address block, and legal.
 *      Footer chrome is unified across every transactional email
 *      so the brand reads consistently.
 *
 * The signature stays backward-compatible with the previous
 * single-string call (`getEmailTemplate(content)`) — the new
 * `options` arg is optional, so existing templates keep working.
 */
function getEmailTemplate(
  content: string,
  options: EmailTemplateOptions = {},
) {
  const {
    preheader,
    eyebrow,
    emailTitle,
    sender,
    // `heroImage`, `heroAlt`, and `heroBg` are accepted for
    // backward compatibility with the existing call sites
    // (verify, booking, gift-card, welcome, ticket, ticket-reply,
    // ticket-transcript, ticket-resolved) but are intentionally
    // unused. The admin asked for a Cloudflare / Zoom / Upstash
    // style — those references *do not use illustrations*. Their
    // playbook is: thin brand accent bar at the top, small
    // wordmark, bold headline, optional small tinted info block,
    // a single solid CTA, signed footer. Generated chat-bubble /
    // envelope / key / wallet illustrations always looked like
    // stock filler in our brand context, so we stopped rendering
    // them rather than trying to keep redesigning them. The
    // params stay on the type so callers don't break and we can
    // re-enable selective illustrations later if needed.
  } = options
  const resolvedTitle = emailTitle?.trim() || resolveEmailSender(sender).title

  // Hidden preheader span — Gmail / Apple Mail surface it next to
  // the subject line in inbox lists. Padded with non-breaking
  // spaces so longer inbox previews don't leak the email's first
  // real sentence.
  const preheaderHtml = preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all;font-size:1px;line-height:1px;color:#ffffff;opacity:0;">${escapeHtml(preheader)}${'&nbsp;&zwnj;'.repeat(80)}</div>`
    : ''

  // Eyebrow chip — small, uppercase, purple-on-purple-wash. Sits
  // centred above the hero (or above the content when there's no
  // hero). Renders only when the caller asks for one.
  const eyebrowHtml = eyebrow
    ? `
      <tr>
        <td align="center" style="padding: 28px 24px 0;">
          <span style="display:inline-block;padding:6px 12px;background-color:${BRAND_COLOR}1A;color:${BRAND_COLOR};font-size:11px;font-weight:700;letter-spacing:1.4px;text-transform:uppercase;border-radius:999px;">
            ${escapeHtml(eyebrow)}
          </span>
        </td>
      </tr>
    `
    : ''

  // Hero illustration block — intentionally always empty now.
  // See the comment on the destructured `heroImage` / `heroAlt` /
  // `heroBg` options above for the rationale. Leaving the named
  // constant in place (rather than inlining `''` into the shell
  // template below) keeps the structural symmetry with `eyebrowHtml`
  // and makes it a one-line revert if we ever decide to selectively
  // bring back a *custom-designed* illustration for a single
  // template (e.g. a hand-illustrated holiday card).
  const heroHtml = ''

  // ─────────────────────────────────────────────────────────────
  // Email shell — flat / full-bleed redesign (May 2026)
  // ─────────────────────────────────────────────────────────────
  // The previous layout was a 560px white "card" centred on a grey
  // (#f6f4f8) page background. The admin reported it as:
  //
  //   "our email isn't wide enough, the card should be full page, no
  //    need of adding like card again should be plain, they look so
  //    big not looking good at all, kt responsive too"
  //
  // So the chrome is now:
  //   • white body (no surrounding grey frame, no card-in-card)
  //   • a single full-width column with a max width of 640px so the
  //     message gets more room to breathe but text still wraps at a
  //     comfortable measure on a desktop client
  //   • the rounded corner + 1px card border are gone — the email
  //     reads as a plain document, not a popup card
  //   • header / content / footer are tighter (less vertical padding)
  //     so the message no longer feels oversized in Gmail's reading
  //     pane
  //   • on phones the column fills the viewport and the side padding
  //     drops to 16px so the inbox doesn't waste 40% of the screen on
  //     blank gutters
  return `
<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml">
<head>
  <meta charset="utf-8" />
  <meta http-equiv="X-UA-Compatible" content="IE=edge" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta name="color-scheme" content="light" />
  <meta name="supported-color-schemes" content="light" />
  <title>${escapeHtml(resolvedTitle)}</title>
  <!--[if mso]>
  <style type="text/css">
    table { border-collapse: collapse; }
  </style>
  <![endif]-->
  <style>
    a:not([style*="background"]) { color: ${BRAND_COLOR}; text-decoration: none; }
    a:not([style*="background"]):visited { color: ${BRAND_COLOR}; }
    a:not([style*="background"]):hover { text-decoration: underline; }
    /* Phone breakpoint — the column collapses to full width and the
       horizontal padding drops to 16px so the message text uses every
       pixel of a narrow viewport. */
    @media only screen and (max-width: 640px) {
      .ds-shell   { width: 100% !important; max-width: 100% !important; }
      .ds-content { padding: 20px 16px !important; }
      .ds-header  { padding: 16px 16px !important; }
      .ds-footer  { padding: 18px 16px !important; }
      .ds-footer-cell { display: block !important; width: 100% !important; padding: 0 0 8px !important; }
      .ds-h1 { font-size: 18px !important; line-height: 1.3 !important; }
      .ds-body { font-size: 15px !important; line-height: 1.6 !important; }
      ${GIFT_CARD_EMAIL_PHONE_CSS}
    }
  </style>
</head>
<body style="margin: 0; padding: 0; background-color: #ffffff; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif; color: #1c1e21; -webkit-font-smoothing: antialiased;">
  ${preheaderHtml}

  <!-- Brand accent strip — a 5px brand-purple bar at the very top of
       the email, exactly the Cloudflare / Stripe / Linear move. This
       is the single most identifiable piece of chrome when images
       are blocked: even in plain-text inbox previews the customer
       still gets a flash of Dermaspace purple before they read the
       subject. Slightly thicker than the 3px we shipped originally so
       it actually registers on a 600px-wide Gmail preview pane
       without feeling decorative. -->
  <div style="height: 5px; background-color: ${BRAND_COLOR}; line-height: 5px; font-size: 0;">&nbsp;</div>

  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #ffffff;">
    <tr>
      <td align="center" style="padding: 0;">
        <!-- Single column shell. No background card, no rounded
             corners, no border — the email lives directly on the
             white body so it reads as a plain branded document. -->
        <table role="presentation" width="640" cellspacing="0" cellpadding="0" class="ds-shell" style="max-width: 640px; width: 100%; background-color: #ffffff;">

          <!-- Header: a single centered logo, full stop.
               Previous revisions tried to pair the wordmark with an
               "ESTHETIC & WELLNESS" caption on the right (admin
               feedback: "looks like Google / Vercel / Facebook
               wouldn't design like this"). The complaint was right —
               our PNG already includes "Esthetic And Wellness Centre"
               underneath the butterfly mark, so a separate caption is
               redundant *and* visually unbalanced because the logo
               sits left while a small all-caps label floats far right
               with a lot of dead air between them. Replacing that
               two-column layout with a single centered wordmark keeps
               the email reading like a polished transactional
               document. A hairline underneath still separates header
               from body so the structure doesn't collapse. -->
          <tr>
            <td class="ds-header" align="center" style="padding: 18px 24px; border-bottom: 1px solid #efeaf2; text-align: center;">
              <a href="${PUBLIC_ORIGIN}" style="text-decoration: none; display: inline-block;">
                <img src="${PUBLIC_ORIGIN}/images/dermaspace-logo.png" alt="Dermaspace Esthetic &amp; Wellness Centre" width="138" height="28" style="display: block; width: 138px; max-width: 138px; height: 28px; border: 0; outline: none; margin: 0 auto;" />
              </a>
            </td>
          </tr>

          ${eyebrowHtml}
          ${heroHtml}

          <!-- Content -->
          <tr>
            <!--
              Content cell. Top padding shrinks to 8px when there's
              an eyebrow chip above (the chip already provides the
              breathing room); otherwise we use the full 28px so the
              headline doesn't hug the header divider.
            -->
            <td class="ds-content" style="padding: ${eyebrow ? '8px 32px 28px' : '28px 32px'};">
              ${content}
            </td>
          </tr>

          <!-- Footer: hairline divider, contact row, address, legal.
               No grey background block any more — the footer sits on
               the same white page as the rest of the email so the
               document feels like one continuous letter. -->
          <tr>
            <td class="ds-footer" style="padding: 20px 28px 28px; border-top: 1px solid #efeaf2;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 12px;">
                <tr>
                  <td class="ds-footer-cell" valign="top" style="padding-right: 12px; vertical-align: top; font-size: 12px; color: #5b5d63; line-height: 1.55;">
                    ${footerIcon('mail')}<a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a>
                  </td>
                  <td class="ds-footer-cell" valign="top" style="padding-right: 12px; vertical-align: top; font-size: 12px; color: #5b5d63; line-height: 1.55;">
                    ${footerIcon('phone')}<a href="tel:+2349013134945" style="color:${BRAND_COLOR};font-weight:600;">09013134945 / 09061836625</a>
                  </td>
                  <td class="ds-footer-cell" valign="top" style="vertical-align: top; font-size: 12px; color: #5b5d63; line-height: 1.55;">
                    ${footerIcon('globe')}<a href="${PUBLIC_ORIGIN}" style="color:${BRAND_COLOR};font-weight:600;">dermaspaceng.com</a>
                  </td>
                </tr>
              </table>

              <p style="margin: 0 0 8px; font-size: 12px; color: #6b7280; line-height: 1.6;">
                <strong style="color:#1c1e21;font-weight:600;">Victoria Island</strong> &nbsp;·&nbsp; 237b Muri Okunola St, Lagos<br>
                <strong style="color:#1c1e21;font-weight:600;">Ikoyi</strong> &nbsp;·&nbsp; 9 Agbeke Rotinwa Cl, Dolphin Ext. Estate, Lagos
              </p>

              <p style="margin: 12px 0 0; font-size: 11px; color: #8a8b91; line-height: 1.55;">
                This is an automated email &mdash; please do not reply directly to this message. For assistance, visit your Dermaspace account or email <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a>.<br>
                &copy; ${new Date().getFullYear()} Dermaspace Esthetic &amp; Wellness Centre. All rights reserved.
              </p>
            </td>
          </tr>

        </table>
      </td>
    </tr>
  </table>
</body>
</html>
`
}

/**
 * Tiny escape helper for any user-controllable string we drop into
 * the template. We don't escape the `content` block because callers
 * are trusted internal templates that intentionally include HTML.
 */
function escapeHtml(input: string): string {
  return String(input)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

/**
 * Inline SVG icons used in the email footer. Tiny (14×14),
 * stroke-only, brand purple — render crisp in light/dark previews
 * and don't depend on a hosted image asset.
 */
function footerIcon(kind: 'mail' | 'phone' | 'globe'): string {
  const common = `width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="${BRAND_COLOR}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="vertical-align:-2px;margin-right:6px;"`
  if (kind === 'mail') {
    return `<svg ${common}><rect x="2" y="4" width="20" height="16" rx="3"></rect><path d="m22 7-10 6L2 7"></path></svg>`
  }
  if (kind === 'phone') {
    return `<svg ${common}><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.13.96.37 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.33 1.85.57 2.81.7A2 2 0 0 1 22 16.92Z"></path></svg>`
  }
  return `<svg ${common}><circle cx="12" cy="12" r="10"></circle><path d="M2 12h20"></path><path d="M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z"></path></svg>`
}

// Brand color is re-exported for individual templates and tests
// that need to reference it without re-declaring the hex.
export { BRAND_COLOR }

/**
 * Flyers belong to the marketing messages, never the shared shell.
 * Essential copy and actions are repeated as live text below each flyer.
 * Use a normal fluid JPEG: no CSS background, flex/grid, or remote font is
 * required by Gmail or Outlook. Existing admin-authored images take priority.
 */
function renderNewsletterFlyer(kind: 'newsletter' | 'welcome' | 'christmas' | 'new-year-2027'): string {
  const { file, alt } = {
    newsletter: { file: 'newsletter-photo-flyer.jpg', alt: 'The Dermaspace newsletter. Your glow, one tap away.' },
    welcome: { file: 'welcome-photo-flyer.jpg', alt: 'Welcome to Dermaspace. Good skin starts here.' },
    christmas: { file: 'christmas-gift-flyer.jpg', alt: 'Unwrap a little calm. Merry Christmas from Dermaspace.' },
    'new-year-2027': { file: 'new-year-2027-flyer.jpg', alt: 'New year. New glow. Happy New Year from Dermaspace.' },
  }[kind]
  return `<p style="margin:0 0 28px;"><img src="${PUBLIC_ORIGIN}/images/${file}" alt="${alt}" width="576" style="display:block;width:100%;max-width:576px;height:auto;border:0;color:${BRAND_COLOR};font-size:16px;line-height:1.5;" /></p>`
}

/**
 * Send a single piece of a newsletter campaign.
 *
 * Used by both the "Send to test address" and "Send to full list"
 * admin actions — they pass the same shape, only the `to` address
 * and the unsubscribe URL change. We keep the body assembly here
 * (rather than in the route handler) so the campaign always
 * inherits the unified Dermaspace email shell — header, eyebrow,
 * footer, etc. The route only owns the *content*.
 *
 * Inputs are deliberately permissive (`null` allowed for every
 * optional field) because the admin form lets editors leave the
 * eyebrow / headline / CTA blank for plain-text-style updates.
 *
 * `bodyHtml` is the WYSIWYG payload from the campaign editor and is
 * rendered verbatim — the editor sanitizes its own output, and
 * we trust it the same way the rest of the templates trust their
 * `content` arg.
 */
export function renderNewsletterCampaignEmail(input: {
  to: string
  subject: string
  preheader?: string | null
  eyebrow?: string | null
  headline?: string | null
  bodyHtml: string
  ctaLabel?: string | null
  ctaUrl?: string | null
  /** Per-recipient unsubscribe link. Always rendered even on test
   *  sends so admins can verify the link works. */
  unsubscribeUrl: string
}): string {
  const headlineHtml = input.headline
    ? `<h1 style="margin:0 0 16px;font-size:28px;line-height:1.25;font-weight:700;color:#1c1e21;">${escapeHtml(
        input.headline,
      )}</h1>`
    : ''

  const ctaHtml =
    input.ctaLabel && input.ctaUrl
      ? `
        <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 8px;">
          <tr>
            <td bgcolor="${BRAND_COLOR}" style="border-radius:10px;background-color:${BRAND_COLOR};mso-padding-alt:12px 22px;">
              <a href="${escapeHtml(input.ctaUrl)}" target="_blank" rel="noopener" style="display:inline-block;padding:12px 22px;font-size:14px;font-weight:600;color:#ffffff;text-decoration:none;border-radius:10px;background-color:${BRAND_COLOR};">
                ${escapeHtml(input.ctaLabel)}
              </a>
            </td>
          </tr>
        </table>
      `
      : ''

  // Per-recipient footer line. Lives *inside* the content block (not
  // the shared chrome footer) because it has to differ per email —
  // each subscriber gets their own unsubscribe URL.
  const unsubscribeLine = `
    <p style="margin:28px 0 0;padding-top:16px;border-top:1px solid #ececf2;font-size:11.5px;line-height:1.6;color:#5b5d63;">
      You&apos;re receiving this because you signed up for Dermaspace updates.
      <a href="${escapeHtml(input.unsubscribeUrl)}" style="color:${BRAND_COLOR};font-weight:600;">Unsubscribe</a>.
    </p>
  `

  const content = `
    ${/<img\b/i.test(input.bodyHtml) ? '' : renderNewsletterFlyer('newsletter')}
    ${headlineHtml}
    <div style="font-size:15px;line-height:1.6;color:#1c1e21;">
      ${input.bodyHtml}
    </div>
    ${ctaHtml}
    ${unsubscribeLine}
  `

  const html = getEmailTemplate(content, {
    preheader: input.preheader || undefined,
    eyebrow: input.eyebrow || undefined,
  })

  return html
}

export async function sendNewsletterCampaign(
  input: Parameters<typeof renderNewsletterCampaignEmail>[0],
): Promise<boolean> {
  return sendEmail({
    to: input.to,
    subject: input.subject,
    html: renderNewsletterCampaignEmail(input),
  })
}

// Send email via configured provider (Zepto Mail by default, with optional Resend or Auto failover)
async function sendEmail({ to, subject, html, sender = 'general', attachments }: EmailOptions): Promise<boolean> {
  const safeSubject = String(subject ?? '')
    .replace(/[\r\n\0\u2028\u2029]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300)
  const resolved = resolveEmailSender(sender)
  return sendTransactionalEmail({
    from: resolved.from,
    to,
    subject: safeSubject,
    html,
    ...(attachments?.length ? { attachments } : {}),
  })
}

// Email verification - Clean design like Facebook
export async function sendVerificationEmail(email: string, firstName: string, token: string): Promise<boolean> {
  const verifyUrl = `${PUBLIC_ORIGIN}/verify-email?token=${token}`
  
  const content = `
    <h1 style="margin: 0 0 24px; font-size: 24px; font-weight: 400; color: #1c1e21; line-height: 1.2;">One more step to sign up</h1>
    
    <p style="margin: 0 0 24px; font-size: 16px; color: #1c1e21; line-height: 1.5;">
      Hi ${firstName},
    </p>
    
    <p style="margin: 0 0 24px; font-size: 16px; color: #1c1e21; line-height: 1.5;">
      We got your request to create an account. Click the button below to verify your email:
    </p>
    
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;" width="100%">
      <tr>
        <td>
          <a href="${verifyUrl}" style="display: inline-block; padding: 12px 24px; font-size: 16px; font-weight: 600; color: #ffffff; text-decoration: none; background-color: ${BRAND_COLOR}; border-radius: 6px;">
            Verify Email
          </a>
        </td>
      </tr>
    </table>
    
    <p style="margin: 0 0 8px; font-size: 14px; color: #65676b; line-height: 1.5;">
      This link will expire in 24 hours.
    </p>
    
    <p style="margin: 0; font-size: 14px; color: #65676b; line-height: 1.5;">
      If you didn&apos;t request this, you can safely ignore this email.
    </p>
    
    <p style="margin: 24px 0 0; font-size: 14px; color: #1c1e21; line-height: 1.5;">
      Thanks,<br>
      Dermaspace Team
    </p>
  `
  
  return sendEmail({
    to: email,
    subject: 'Verify Your Email - Dermaspace',
    sender: 'security',
    html: getEmailTemplate(content, {
      preheader: `Confirm your email to finish creating your Dermaspace account. Link expires in 24 hours.`,
      eyebrow: 'Verify your email',
      sender: 'security',
      heroImage: `${PUBLIC_ORIGIN}/emails/hero-verify.jpg`,
      heroAlt: 'Sealed envelope with a verification check-mark',
    }),
  })
}

// ── Signup verification CODE (OTP) ────────────────────────────────
// The signup flow no longer ships a click-through verification *link*
// — it sends a short 6-digit code the user types back into the wizard,
// which then verifies their email and logs them straight in. This
// template mirrors the rest of the transactional family (flat, full-
// bleed shell, brand-purple accents, signed footer) but swaps the CTA
// button for a large, letter-spaced code block — the single most
// important thing in the email, so it gets the visual weight.
export async function sendSignupOtpEmail(
  email: string,
  firstName: string,
  code: string,
): Promise<boolean> {
  // Render the 6 digits with generous tracking so the code is easy to
  // read and copy on any device. We DON'T split it into separate cells
  // (email clients butcher flexbox/grid) — a single letter-spaced
  // string in a tinted rounded block reads cleanly everywhere.
  const content = `
    <h1 style="margin: 0 0 24px; font-size: 24px; font-weight: 400; color: #1c1e21; line-height: 1.2;">Confirm your email</h1>

    <p style="margin: 0 0 24px; font-size: 16px; color: #1c1e21; line-height: 1.5;">
      Hi ${firstName},
    </p>

    <p style="margin: 0 0 24px; font-size: 16px; color: #1c1e21; line-height: 1.5;">
      Welcome to Dermaspace! Enter the verification code below to confirm
      your email and finish setting up your account:
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" width="100%" style="margin: 0 0 24px;">
      <tr>
        <td align="center">
          <div style="display: inline-block; padding: 18px 32px; background-color: ${BRAND_COLOR}0D; border: 1px solid ${BRAND_COLOR}33; border-radius: 12px;">
            <span style="font-family: 'Courier New', Courier, monospace; font-size: 36px; font-weight: 700; letter-spacing: 10px; color: ${BRAND_COLOR};">
              ${escapeHtml(code)}
            </span>
          </div>
        </td>
      </tr>
    </table>

    <!-- Button to the standalone verification page with the email
         prefilled, so recipients who don't still have the signup tab open
         (admin resends, returning users) have somewhere to enter the code. -->
    <table role="presentation" cellspacing="0" cellpadding="0" width="100%" style="margin: 0 0 24px;">
      <tr>
        <td align="center">
          <a href="${PUBLIC_ORIGIN}/verify-email?email=${encodeURIComponent(email)}"
             style="display: inline-block; padding: 13px 30px; background-color: ${BRAND_COLOR}; color: #ffffff; font-size: 15px; font-weight: 600; text-decoration: none; border-radius: 10px;">
            Enter my code
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 8px; font-size: 14px; color: #65676b; line-height: 1.5;">
      This code will expire in 10 minutes.
    </p>

    <p style="margin: 0; font-size: 14px; color: #65676b; line-height: 1.5;">
      If you didn&apos;t request this, you can safely ignore this email — no
      account will be created without this code.
    </p>

    <p style="margin: 24px 0 0; font-size: 14px; color: #1c1e21; line-height: 1.5;">
      Thanks,<br>
      Dermaspace Team
    </p>
  `

  return sendEmail({
    to: email,
    subject: `${code} is your Dermaspace verification code`,
    sender: 'security',
    html: getEmailTemplate(content, {
      preheader: `Your Dermaspace verification code is ${code}. It expires in 10 minutes.`,
      eyebrow: 'Complete your verification',
      sender: 'security',
    }),
  })
}

// ---------------------------------------------------------------------------
// Onboarding "pick up where you left off" reminder
// ---------------------------------------------------------------------------
// Sent by /api/cron/onboarding-reminders to users who signed up but never
// verified their email OR never finished the /complete-profile wizard.
//
// Two flavours, driven by `stage`:
//   • 'verify'   — they never confirmed their email. CTA → /verify-email
//                  (with their email prefilled) so they can request a fresh
//                  code and finish.
//   • 'profile'  — verified, but stopped partway through onboarding. CTA →
//                  /complete-profile to wrap it up.
// A single, focused CTA in each — anything else hurts the "come back and
// finish" conversion we're after.
export async function sendOnboardingReminderEmail(data: {
  email: string
  firstName: string
  stage: 'verify' | 'profile'
  // Optional copy overrides so other flows (e.g. the admin "resend
  // verification" nudge) can reuse this link-only template — which points at
  // the verify page with ?send=1 so a fresh code is auto-issued on arrival —
  // while showing their own wording. Defaults keep the reminder unchanged.
  overrides?: {
    headline?: string
    eyebrow?: string
    body?: string
    ctaLabel?: string
    subject?: string
    preheader?: string
  }
}): Promise<boolean> {
  const isVerify = data.stage === 'verify'
  const ctaUrl = isVerify
    // send=1 asks the verify page to auto-issue a fresh code on landing —
    // the reminder goes out days after signup, so any earlier code has
    // long expired and we don't want the user to hit a dead code.
    ? `${PUBLIC_ORIGIN}/verify-email?email=${encodeURIComponent(data.email)}&send=1`
    : `${PUBLIC_ORIGIN}/complete-profile`
  const ctaLabel = data.overrides?.ctaLabel ?? (isVerify ? 'Verify my email' : 'Finish my profile')
  const headline = data.overrides?.headline ?? (isVerify
    ? 'Confirm your email to get started'
    : "You're almost there")
  const body = data.overrides?.body ?? (isVerify
    ? `You started creating your Dermaspace account but never confirmed your
       email, so it isn't active yet. Pick up right where you left off — tap
       the button below to verify your email and unlock your account.`
    : `You created your Dermaspace account but didn't finish setting up your
       profile. It only takes a minute — tap the button below to complete it
       and start booking treatments, earning glow points, and more.`)

  const content = `
    <h1 style="margin: 0 0 24px; font-size: 24px; font-weight: 400; color: #1c1e21; line-height: 1.2;">${headline}</h1>

    <p style="margin: 0 0 24px; font-size: 16px; color: #1c1e21; line-height: 1.5;">
      Hi ${escapeHtml(data.firstName)},
    </p>

    <p style="margin: 0 0 28px; font-size: 16px; color: #1c1e21; line-height: 1.5;">
      ${body}
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" width="100%" style="margin: 0 0 28px;">
      <tr>
        <td align="center">
          <a href="${ctaUrl}"
             style="display: inline-block; padding: 14px 32px; background-color: ${BRAND_COLOR}; color: #ffffff; font-size: 16px; font-weight: 600; text-decoration: none; border-radius: 10px;">
            ${ctaLabel}
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 14px; color: #65676b; line-height: 1.5;">
      If you didn&apos;t sign up for Dermaspace, you can safely ignore this email.
    </p>

    <p style="margin: 24px 0 0; font-size: 14px; color: #1c1e21; line-height: 1.5;">
      Thanks,<br>
      Dermaspace Team
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: data.overrides?.subject ?? (isVerify
      ? 'Finish creating your Dermaspace account'
      : 'Your Dermaspace profile is almost ready'),
    html: getEmailTemplate(content, {
      preheader: data.overrides?.preheader ?? (isVerify
        ? 'You started signing up but never confirmed your email. Pick up where you left off.'
        : 'You started setting up your profile but never finished. It only takes a minute.'),
      eyebrow: data.overrides?.eyebrow ?? (isVerify ? 'Verify your email' : 'Finish onboarding'),
    }),
  })
}

// Consultation confirmation
export async function sendConsultationConfirmation(data: {
  email: string
  firstName: string
  location: string
  date: string
  time: string
  trackUrl?: string
  dashboardUrl?: string
}): Promise<boolean> {
  const ctaBlock = data.dashboardUrl
    ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="text-align: center;">
          <a href="${data.dashboardUrl}" style="display: inline-block; padding: 12px 28px; background-color: #7B2D8E; color: #ffffff; font-size: 14px; font-weight: 600; text-decoration: none; border-radius: 10px;">View in Dashboard</a>
          <p style="margin: 12px 0 0; font-size: 12px; color: #888;">Your consultation and personalised AI skin analysis are saved in your dashboard.</p>
        </td>
      </tr>
    </table>
    `
    : data.trackUrl
    ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="text-align: center;">
          <a href="${data.trackUrl}" style="display: inline-block; padding: 12px 28px; background-color: #7B2D8E; color: #ffffff; font-size: 14px; font-weight: 600; text-decoration: none; border-radius: 10px;">Track your consultation</a>
          <p style="margin: 12px 0 0; font-size: 12px; color: #888;">Your personalised AI skin analysis is ready on this private link.</p>
        </td>
      </tr>
    </table>
    `
    : ''

  const content = `
    <h2 class="ds-h1" style="margin: 0 0 14px; font-size: 19px; line-height: 1.3; font-weight: 600; letter-spacing: -0.01em; color: #1a1a1a;">Consultation Requested</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${data.firstName},<br><br>
      Thank you for requesting a consultation with Dermaspace. Our team will review your request and confirm your appointment within 24 hours.
    </p>
    ${ctaBlock}
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
      <tr>
        <td style="padding: 18px 20px;">
          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #7B2D8E; text-transform: uppercase; letter-spacing: 1px;">Appointment Details</h3>
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666; width: 100px;">Location:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.location}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Date:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.date}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Time:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.time}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    
    <p style="margin: 0; font-size: 13px; color: #888;">
      If you need to reschedule or cancel, please contact us at info@dermaspaceng.com or call 09013134945 / 09061836625.
    </p>
  `
  
  return sendEmail({
    to: data.email,
    subject: 'Consultation Request Received - Dermaspace Bookings',
    sender: 'bookings',
    html: getEmailTemplate(content, { sender: 'bookings' }),
  })
}

export async function sendConsultationStatusEmail(data: {
  email: string
  firstName: string
  status: 'pending' | 'confirmed' | 'completed' | 'cancelled'
  location?: string | null
  date?: string | null
  time?: string | null
  ctaUrl?: string | null
  ctaLabel?: string | null
}): Promise<boolean> {
  if (!data.email) return false

  const headingMap: Record<string, string> = {
    confirmed: 'Your consultation is confirmed',
    completed: 'Thank you for your consultation',
    cancelled: 'Your consultation was cancelled',
    pending: 'Consultation status updated',
  }
  const subjectMap: Record<string, string> = {
    confirmed: 'Consultation Confirmed - Dermaspace',
    completed: 'Thank You for Visiting Dermaspace',
    cancelled: 'Consultation Cancelled - Dermaspace',
    pending: 'Consultation Update - Dermaspace',
  }
  const copyMap: Record<string, string> = {
    confirmed:
      'Great news — our team has confirmed your consultation slot. We look forward to welcoming you.',
    completed:
      'Your consultation is now marked completed. Thank you for trusting Dermaspace with your skin journey.',
    cancelled:
      'Your consultation has been cancelled. Whenever you are ready, you can book another slot in a couple of taps.',
    pending: 'Your consultation request has been moved back to pending review.',
  }
  const badgeBg = data.status === 'cancelled' ? '#fee2e2' : '#f3e8f7'
  const badgeColor = data.status === 'cancelled' ? '#991b1b' : '#7B2D8E'

  const resolvedCtaLabel = data.ctaLabel || (data.ctaUrl ? 'View Consultation' : null)
  const ctaHtml =
    data.ctaUrl && resolvedCtaLabel
      ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="text-align: center;">
          <a href="${data.ctaUrl}" style="display: inline-block; padding: 12px 28px; background-color: #7B2D8E; color: #ffffff; font-size: 14px; font-weight: 600; text-decoration: none; border-radius: 10px;">${escapeHtml(resolvedCtaLabel)}</a>
        </td>
      </tr>
    </table>`
      : ''

  const detailsRows = [
    data.location
      ? `<tr><td style="padding: 6px 0; font-size: 14px; color: #666; width: 100px;">Location:</td><td style="padding: 6px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${escapeHtml(data.location)}</td></tr>`
      : '',
    data.date
      ? `<tr><td style="padding: 6px 0; font-size: 14px; color: #666;">Date:</td><td style="padding: 6px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${escapeHtml(data.date)}</td></tr>`
      : '',
    data.time
      ? `<tr><td style="padding: 6px 0; font-size: 14px; color: #666;">Time:</td><td style="padding: 6px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${escapeHtml(data.time)}</td></tr>`
      : '',
  ]
    .filter(Boolean)
    .join('')

  const content = `
    <div style="margin: 0 0 14px;">
      <span style="display: inline-block; padding: 4px 12px; border-radius: 999px; background-color: ${badgeBg}; color: ${badgeColor}; font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.6px;">${escapeHtml(data.status)}</span>
    </div>
    <h2 class="ds-h1" style="margin: 0 0 14px; font-size: 19px; line-height: 1.3; font-weight: 600; letter-spacing: -0.01em; color: #1a1a1a;">${headingMap[data.status] || 'Consultation Update'}</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${escapeHtml(data.firstName || 'there')},<br><br>
      ${copyMap[data.status] || 'Your consultation details have been updated.'}
    </p>
    ${
      detailsRows
        ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
            <tr><td style="padding: 18px 20px;"><table role="presentation" cellspacing="0" cellpadding="0">${detailsRows}</table></td></tr>
          </table>`
        : ''
    }
    ${ctaHtml}
    <p style="margin: 0; font-size: 13px; color: #888;">
      Need assistance? Email us at <a href="mailto:info@dermaspaceng.com" style="color: ${BRAND_COLOR}; font-weight: 600;">info@dermaspaceng.com</a> or call 09013134945 / 09061836625.
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: subjectMap[data.status] || 'Consultation Update - Dermaspace Bookings',
    sender: 'bookings',
    html: getEmailTemplate(content, { sender: 'bookings' }),
  })
}

// New device login alert
export async function sendNewDeviceAlert(data: {
  email: string
  firstName: string
  deviceInfo: string
  ipAddress: string
  location: string
}): Promise<boolean> {
  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">New Login Detected</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${data.firstName},<br><br>
      We detected a new login to your Dermaspace account from a device we don't recognize.
    </p>
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #fff8e6; border-radius: 12px; border: 1px solid #f0d78c;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #856404;">Login Details</h3>
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              <td style="padding: 6px 0; font-size: 14px; color: #666; width: 100px;">Device:</td>
              <td style="padding: 6px 0; font-size: 14px; color: #1a1a1a;">${data.deviceInfo}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; font-size: 14px; color: #666;">IP Address:</td>
              <td style="padding: 6px 0; font-size: 14px; color: #1a1a1a;">${data.ipAddress}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; font-size: 14px; color: #666;">Location:</td>
              <td style="padding: 6px 0; font-size: 14px; color: #1a1a1a;">${data.location}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    
    <p style="margin: 0; font-size: 13px; color: #888;">
      If this was you, you can ignore this email. If you didn't log in, please change your password immediately and contact us.
    </p>
  `
  
  return sendEmail({
    to: data.email,
    subject: 'New Login to Your Account - Dermaspace Security',
    sender: 'security',
    html: getEmailTemplate(content, { sender: 'security' }),
  })
}

// Passkey added confirmation — a security notification sent the moment a
// new passkey is registered, mirroring how big platforms confirm every
// new sign-in method. Gives the member a clear "was this you?" trail so
// an unexpected passkey can be spotted and removed immediately.
export async function sendPasskeyAddedEmail(data: {
  email: string
  firstName: string
  passkeyName: string
  createdAt?: Date
}): Promise<boolean> {
  const securityUrl = `${PUBLIC_ORIGIN}/dashboard/settings?section=security`
  const when = (data.createdAt || new Date()).toLocaleString('en-GB', {
    dateStyle: 'medium',
    timeStyle: 'short',
  })

  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">New Passkey Added</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${escapeHtml(data.firstName)},<br><br>
      A new passkey was just added to your Dermaspace account. You can now use it to sign in quickly and securely with your device.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #faf5fc; border-radius: 12px; border: 1px solid #e9d5f0;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: ${BRAND_COLOR};">Passkey Details</h3>
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              <td style="padding: 6px 0; font-size: 14px; color: #666; width: 100px;">Name:</td>
              <td style="padding: 6px 0; font-size: 14px; color: #1a1a1a;">${escapeHtml(data.passkeyName)}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; font-size: 14px; color: #666;">Added:</td>
              <td style="padding: 6px 0; font-size: 14px; color: #1a1a1a;">${when}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="border-radius: 10px; background-color: ${BRAND_COLOR};">
          <a href="${securityUrl}" target="_blank" rel="noopener" style="display: inline-block; padding: 12px 22px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; border-radius: 10px; background-color: ${BRAND_COLOR};">
            Review security settings
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 13px; color: #888;">
      If you added this passkey, no action is needed. If you don&apos;t recognise it, please remove it from your security settings and change your password right away.
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: 'New passkey added to your account - Dermaspace Security',
    sender: 'security',
    html: getEmailTemplate(content, { sender: 'security' }),
  })
}

// Booking confirmation
export async function sendBookingConfirmation(data: {
  email: string
  firstName: string
  service: string
  location: string
  date: string
  time: string
  amount: string
}): Promise<boolean> {
  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">Booking Confirmed!</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${data.firstName},<br><br>
      Your appointment has been confirmed. We look forward to seeing you!
    </p>
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #faf6fc; border-radius: 12px; border: 1px solid #e8d8ee;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #7B2D8E; text-transform: uppercase; letter-spacing: 1px;">Booking Details</h3>
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666; width: 100px;">Service:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.service}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Location:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.location}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Date:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.date}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Time:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.time}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Amount:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #7B2D8E; font-weight: 600;">${data.amount}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    
    <p style="margin: 0; font-size: 13px; color: #888;">
      Please arrive 10 minutes before your appointment. For cancellations or rescheduling, contact us at least 24 hours in advance.
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: 'Appointment Confirmed - Dermaspace Bookings',
    sender: 'bookings',
    html: getEmailTemplate(content, {
      preheader: `Your ${data.service} on ${data.date} at ${data.time} is locked in. We can't wait to see you.`,
      eyebrow: 'Appointment confirmed',
      sender: 'bookings',
      heroImage: `${PUBLIC_ORIGIN}/emails/hero-booking.jpg`,
      heroAlt: 'Calendar with a marked appointment day',
    }),
  })
}

// ---------------------------------------------------------------------------
// Booking payment-failed recovery email
// ---------------------------------------------------------------------------
// Sent by `notifyBookingPaymentFailed` (webhook) and the admin "Send
// recovery link" button. The recovery URL is a one-time token that
// drops the customer straight back into Paystack with the same line
// items — no need to re-pick services or re-enter card details.
//
// Design choices that came from product feedback:
//   * Header band uses the brand purple #7B2D8E so it matches the
//     confirmation email visually — the customer should feel like
//     these belong to the same conversation, not a generic alert.
//   * The reason from the gateway is shown verbatim inside a soft
//     red card so the customer knows what to fix (insufficient
//     funds vs. card declined vs. timed out, …).
//   * Single, primary CTA. No secondary links — anything that
//     distracts from "tap here to finish your booking" hurts
//     conversion.
function fmtNairaForEmail(kobo: number) {
  return `\u20A6${(kobo / 100).toLocaleString('en-NG', { maximumFractionDigits: 0 })}`
}

export async function sendBookingPaymentFailedEmail(data: {
  to: string
  customerName: string
  bookingReference: string
  appointmentDate: string
  appointmentTime: string
  totalKobo: number
  locationName: string
  reason: string
  recoveryUrl: string
}): Promise<boolean> {
  const firstName = (data.customerName || '').split(' ')[0] || 'there'
  const dateLabel = new Date(`${data.appointmentDate}T00:00:00.000Z`)
    .toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
  const content = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #7B2D8E; border-radius: 14px;">
      <tr>
        <td style="padding: 28px 24px; text-align: center;">
          <div style="display:inline-block; width:48px; height:48px; border-radius:50%; background:rgba(255,255,255,0.18); line-height:48px; text-align:center; margin-bottom:14px;">
            <span style="font-size:22px; color:#ffffff;">!</span>
          </div>
          <h2 style="margin: 0; font-size: 22px; font-weight: 700; color: #ffffff;">Your payment didn\u2019t go through</h2>
          <p style="margin: 8px 0 0; font-size: 14px; color: rgba(255,255,255,0.86);">We\u2019re still holding your slot \u2014 finish in one tap.</p>
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 20px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${firstName},<br><br>
      We noticed your payment for booking <strong style="color:#7B2D8E; font-family:'SF Mono',monospace;">${data.bookingReference}</strong> didn\u2019t complete. The good news: your appointment slot is still reserved for you, so you don\u2019t need to start over.
    </p>

    ${data.reason ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #fef2f2; border-radius: 12px; border: 1px solid #fecaca;">
      <tr>
        <td style="padding: 16px 18px;">
          <p style="margin: 0 0 4px; font-size: 11px; font-weight: 700; color: #991b1b; text-transform: uppercase; letter-spacing: 0.6px;">Reason from your bank</p>
          <p style="margin: 0; font-size: 14px; color: #7f1d1d; line-height: 1.5;">${data.reason}</p>
        </td>
      </tr>
    </table>` : ''}

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px; border: 1px solid #e9d5ff;">
      <tr>
        <td style="padding: 18px 20px;">
          <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
            <tr>
              <td style="padding: 6px 0; font-size: 13px; color: #6b7280; width: 110px;">Appointment</td>
              <td style="padding: 6px 0; font-size: 14px; color: #111827; font-weight: 600;">${dateLabel} \u00b7 ${data.appointmentTime}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; font-size: 13px; color: #6b7280;">Location</td>
              <td style="padding: 6px 0; font-size: 14px; color: #111827; font-weight: 600;">${data.locationName}</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; font-size: 13px; color: #6b7280;">Amount due</td>
              <td style="padding: 6px 0; font-size: 14px; color: #7B2D8E; font-weight: 700;">${fmtNairaForEmail(data.totalKobo)}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td align="center">
          <a href="${data.recoveryUrl}" style="display:inline-block; padding: 14px 32px; background-color: #7B2D8E; color: #ffffff; text-decoration: none; border-radius: 999px; font-size: 15px; font-weight: 700;">Finish my booking \u2192</a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 12px; color: #888; text-align: center; line-height: 1.6;">
      This recovery link is unique to you and expires in 7 days.<br>
      If you didn\u2019t try to book, you can safely ignore this email \u2014 nothing was charged.
    </p>
  `
  return sendEmail({
    to: data.to,
    subject: `Finish your Dermaspace booking ${data.bookingReference}`,
    sender: 'bookings',
    html: getEmailTemplate(content, { sender: 'bookings' }),
  })
}

// ---------------------------------------------------------------------------
// "Ready to rebook?" reminder for cancelled bookings
// ---------------------------------------------------------------------------
// Triggered manually by an admin from the cancelled-booking detail page.
// The CTA deep-links into the booking wizard with `?rebookFrom=…` so
// the wizard can pre-populate the same services / location and shave
// the rebook flow down to a couple of taps.
export async function sendBookingRebookReminderEmail(data: {
  to: string
  customerName: string
  bookingReference: string
  appointmentDate: string
  locationName: string
  message: string
  rebookUrl: string
}): Promise<boolean> {
  const firstName = (data.customerName || '').split(' ')[0] || 'there'
  const dateLabel = new Date(`${data.appointmentDate}T00:00:00.000Z`)
    .toLocaleDateString('en-NG', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  const content = `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #7B2D8E; border-radius: 14px;">
      <tr>
        <td style="padding: 28px 24px; text-align: center;">
          <h2 style="margin: 0; font-size: 22px; font-weight: 700; color: #ffffff;">Ready when you are</h2>
          <p style="margin: 8px 0 0; font-size: 14px; color: rgba(255,255,255,0.86);">Pick up where you left off \u2014 in just a few taps.</p>
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 20px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${firstName},<br><br>
      ${data.message}
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px; border: 1px solid #e9d5ff;">
      <tr>
        <td style="padding: 18px 20px;">
          <p style="margin: 0 0 4px; font-size: 11px; font-weight: 700; color: #7B2D8E; text-transform: uppercase; letter-spacing: 0.6px;">Original booking</p>
          <p style="margin: 0; font-size: 14px; color: #111827;">
            <strong>${data.bookingReference}</strong> \u00b7 ${dateLabel} \u00b7 ${data.locationName}
          </p>
        </td>
      </tr>
    </table>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td align="center">
          <a href="${data.rebookUrl}" style="display:inline-block; padding: 14px 32px; background-color: #7B2D8E; color: #ffffff; text-decoration: none; border-radius: 999px; font-size: 15px; font-weight: 700;">Rebook now \u2192</a>
        </td>
      </tr>
    </table>
  `
  return sendEmail({
    to: data.to,
    subject: `Rebook your Dermaspace appointment`,
    sender: 'bookings',
    html: getEmailTemplate(content, { sender: 'bookings' }),
  })
}

// ---------------------------------------------------------------------------
// Per-event reminder emails (sent by /api/internal/reminders/dispatch)
// ---------------------------------------------------------------------------
// All three share the same visual treatment as sendBookingConfirmation —
// brand purple #7B2D8E header band on a soft #f8f5fa info card. We
// deliberately keep the copy short: a reminder is a nudge, not an
// onboarding email.

// Booking — fired ~24h before the appointment
export async function sendBookingReminder(data: {
  email: string
  firstName: string
  service: string
  location: string
  date: string
  time: string
  bookingReference: string
}): Promise<boolean> {
  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">See you tomorrow</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${data.firstName},<br><br>
      Just a friendly reminder that your appointment with Dermaspace is coming up tomorrow. Here are the details:
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #7B2D8E; text-transform: uppercase; letter-spacing: 1px;">Appointment</h3>
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr><td style="padding: 8px 0; font-size: 14px; color: #666; width: 100px;">Service:</td><td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.service}</td></tr>
            <tr><td style="padding: 8px 0; font-size: 14px; color: #666;">Location:</td><td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.location}</td></tr>
            <tr><td style="padding: 8px 0; font-size: 14px; color: #666;">Date:</td><td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.date}</td></tr>
            <tr><td style="padding: 8px 0; font-size: 14px; color: #666;">Time:</td><td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.time}</td></tr>
            <tr><td style="padding: 8px 0; font-size: 14px; color: #666;">Reference:</td><td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.bookingReference}</td></tr>
          </table>
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 16px; font-size: 14px; color: #4a4a4a; line-height: 1.6;">
      Please arrive 10 minutes early. If you need to reschedule, email us at <a href="mailto:info@dermaspaceng.com" style="color: ${BRAND_COLOR}; font-weight: 600;">info@dermaspaceng.com</a> or call <strong>09013134945 / 09061836625</strong> as soon as possible.
    </p>
  `
  return sendEmail({
    to: data.email,
    subject: 'Reminder: Your Dermaspace appointment is tomorrow',
    sender: 'bookings',
    html: getEmailTemplate(content, { sender: 'bookings' }),
  })
}

// Consultation — fired ~1h before the appointment
export async function sendConsultationReminder(data: {
  email: string
  firstName: string
  location: string
  date: string
  time: string
}): Promise<boolean> {
  const content = `
    <h2 class="ds-h1" style="margin: 0 0 14px; font-size: 19px; line-height: 1.3; font-weight: 600; letter-spacing: -0.01em; color: #1a1a1a;">Your consultation starts soon</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${data.firstName},<br><br>
      Your skincare consultation with Dermaspace is in about an hour. Here are the details so you have everything in one place:
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr><td style="padding: 8px 0; font-size: 14px; color: #666; width: 100px;">Location:</td><td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.location}</td></tr>
            <tr><td style="padding: 8px 0; font-size: 14px; color: #666;">Date:</td><td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.date}</td></tr>
            <tr><td style="padding: 8px 0; font-size: 14px; color: #666;">Time:</td><td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.time}</td></tr>
          </table>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 13px; color: #888;">
      If something has come up, please call <strong>09013134945 / 09061836625</strong> so we can free the slot for someone else.
    </p>
  `
  return sendEmail({
    to: data.email,
    subject: 'Heads up: Your Dermaspace consultation is in 1 hour',
    sender: 'bookings',
    html: getEmailTemplate(content, { sender: 'bookings' }),
  })
}

// Voucher — fired ~24h before expires_at
export async function sendVoucherExpiryReminder(data: {
  email: string
  firstName: string
  code: string
  label: string | null
  description: string | null
  expiresAtFormatted: string
}): Promise<boolean> {
  const headline = data.label
    ? `${data.label} expires tomorrow`
    : `Your voucher expires tomorrow`
  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">${headline}</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${data.firstName},<br><br>
      A heads-up that your Dermaspace voucher is set to expire on <strong>${data.expiresAtFormatted}</strong>. Use it before then to save on your next treatment.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
      <tr>
        <td style="padding: 24px; text-align: center;">
          <p style="margin: 0 0 8px; font-size: 11px; color: #7B2D8E; text-transform: uppercase; letter-spacing: 2px; font-weight: 600;">Voucher code</p>
          <p style="margin: 0 0 12px; font-size: 28px; color: #1a1a1a; font-weight: 700; letter-spacing: 2px; font-family: monospace;">${data.code}</p>
          ${data.description ? `<p style="margin: 0; font-size: 13px; color: #666; line-height: 1.5;">${data.description}</p>` : ''}
        </td>
      </tr>
    </table>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 auto;">
      <tr>
        <td style="background-color: #7B2D8E; border-radius: 999px;">
          <a href="${PUBLIC_ORIGIN}/booking" style="display: inline-block; padding: 12px 28px; color: #ffffff; text-decoration: none; font-weight: 600; font-size: 14px;">Book now</a>
        </td>
      </tr>
    </table>
  `
  return sendEmail({
    to: data.email,
    subject: `Your Dermaspace voucher expires tomorrow`,
    sender: 'bookings',
    html: getEmailTemplate(content, { sender: 'bookings' }),
  })
}

// Gift card request to admin
export interface GiftCardRequestToAdminEmailData {
  amount: number
  design: string
  designName?: string
  designGradient?: string
  occasion: string
  font: string
  fontName?: string
  recipientName: string
  recipientEmail: string
  recipientPhone: string
  senderName: string
  senderEmail: string
  personalMessage: string
  deliveryMethod: string
  deliveryDate: string
  isPaid?: boolean
  paymentMethod?: string
  paymentReference?: string
}

export function buildGiftCardRequestToAdminEmailHtml(data: GiftCardRequestToAdminEmailData): string {
  // Safely handle values that could be undefined
  const displayDesignName = escapeHtml(data.designName || data.design || 'Not specified')
  const displayFontName = escapeHtml(data.fontName || data.font || 'Not specified')
  const displayRecipientName = escapeHtml(data.recipientName || 'Not provided')
  const displayRecipientEmail = escapeHtml(data.recipientEmail || 'Not provided')
  const displayRecipientPhone = data.recipientPhone ? escapeHtml(data.recipientPhone) : ''
  const rawSenderName = data.senderName || 'Not provided'
  const displaySenderName = escapeHtml(rawSenderName)
  const displaySenderEmail = escapeHtml(data.senderEmail || 'Not provided')
  const displayOccasion = escapeHtml(data.occasion || 'Not specified')
  const displayDeliveryMethod = escapeHtml(data.deliveryMethod || 'Email')
  const displayDeliveryDate = data.deliveryDate ? escapeHtml(data.deliveryDate) : ''
  const displayPersonalMessage = data.personalMessage ? escapeHtml(data.personalMessage) : ''
  const displayPaymentMethod = escapeHtml(data.paymentMethod || 'Online')
  const displayPaymentReference = data.paymentReference ? escapeHtml(data.paymentReference) : ''

  const card = renderGiftCardEmailCard({
    variant: 'team',
    design: findGiftCardDesignById(data.design || data.designName),
    amount: data.amount,
    recipientName: data.recipientName,
    senderName: data.senderName || 'Not provided',
    occasion: data.occasion,
    font: data.fontName || data.font,
    origin: PUBLIC_ORIGIN,
  })

  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">${data.isPaid ? 'New Paid Gift Card Order' : 'New Gift Card Request'}</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      ${data.isPaid
        ? `A gift card order has been paid (${displayPaymentMethod}${displayPaymentReference ? ` · Ref: ${displayPaymentReference}` : ''}). Please review the details below and prepare delivery.`
        : 'A new gift card request has been submitted. Please review the details below and process the order.'}
    </p>
    
    ${card}
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px; background-color: #f8f5fa; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #7B2D8E; text-transform: uppercase;">Gift Card Details</h3>
          <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666; width: 140px;">Amount:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #7B2D8E; font-weight: 600;">${formatGiftCardEmailAmount(data.amount)}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Card Design:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displayDesignName}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Occasion:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displayOccasion}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Font Style:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displayFontName}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Delivery Method:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displayDeliveryMethod}</td>
            </tr>
            ${displayDeliveryDate ? `<tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Delivery Date:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displayDeliveryDate}</td>
            </tr>` : ''}
          </table>
        </td>
      </tr>
    </table>
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px; background-color: #f0f9ff; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #0369a1; text-transform: uppercase;">Recipient Information</h3>
          <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666; width: 140px;">Name:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${displayRecipientName}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Email:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displayRecipientEmail}</td>
            </tr>
            ${displayRecipientPhone ? `<tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Phone:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displayRecipientPhone}</td>
            </tr>` : ''}
          </table>
        </td>
      </tr>
    </table>
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px; background-color: #fef3c7; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #92400e; text-transform: uppercase;">Sender Information</h3>
          <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666; width: 140px;">Name:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${displaySenderName}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Email:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displaySenderEmail}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    
    ${displayPersonalMessage ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 16px; background-color: #f9fafb; border-radius: 12px; border: 1px solid #e5e7eb;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 12px; font-size: 14px; font-weight: 600; color: #374151;">Personal Message</h3>
          <p style="margin: 0; font-size: 14px; color: #4b5563; font-style: italic;">"${displayPersonalMessage}"</p>
        </td>
      </tr>
    </table>
    ` : ''}
    
    <p style="margin: 0; font-size: 13px; color: #888;">
      ${data.isPaid
        ? `Payment has already been verified (${displayPaymentMethod}${displayPaymentReference ? ` · Ref: ${displayPaymentReference}` : ''}). Please create and deliver the gift card.`
        : `Please process this request and send payment instructions to the sender at ${displaySenderEmail}.`}
    </p>
  `
  
  return getEmailTemplate(content, { sender: 'team' })
}

export async function sendGiftCardRequestToAdmin(data: GiftCardRequestToAdminEmailData): Promise<boolean> {
  return sendEmail({
    to: 'admin@dermaspaceng.com',
    subject: `${data.isPaid ? 'Paid Gift Card Order' : 'New Gift Card Request'} - N${data.amount.toLocaleString()} - ${data.senderName || 'Not provided'}`,
    sender: 'team',
    html: buildGiftCardRequestToAdminEmailHtml(data),
  })
}

// Gift card confirmation to user
export interface GiftCardConfirmationEmailData {
  userEmail: string
  userName: string
  amount: number
  recipientName: string
  occasion: string
  designName?: string
  /** Card colour id and the name and font shown on the card, as on screen. */
  designId?: string | null
  senderName?: string | null
  fontName?: string | null
}

export function buildGiftCardConfirmationEmailHtml(data: GiftCardConfirmationEmailData): string {
  // Safely handle undefined values
  const displayUserName = escapeHtml(data.userName || 'Valued Customer')
  const displayRecipientName = escapeHtml(data.recipientName || 'Recipient')
  const displayOccasion = escapeHtml(data.occasion || 'Special Occasion')
  const displayDesignName = escapeHtml(data.designName || 'Custom Design')

  const card = renderGiftCardEmailCard({
    variant: 'buyer',
    design: findGiftCardDesignById(data.designId || data.designName),
    amount: data.amount,
    recipientName: data.recipientName || 'Recipient',
    senderName: data.senderName || data.userName,
    occasion: data.occasion,
    font: data.fontName,
    origin: PUBLIC_ORIGIN,
  })

  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">Gift Card Request Received!</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${displayUserName},<br><br>
      Thank you for your gift card request! We've received your order and our team will process it shortly.
    </p>
    
    ${card}
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px; border: 1px solid #ece5f0;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #7B2D8E; text-transform: uppercase;">Order Summary</h3>
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666; width: 120px;">Gift Card Value:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #7B2D8E; font-weight: 600;">${formatGiftCardEmailAmount(data.amount)}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Recipient:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${displayRecipientName}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Occasion:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displayOccasion}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Card Design:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displayDesignName}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    
    <h3 style="margin: 0 0 12px; font-size: 16px; font-weight: 600; color: #1a1a1a;">What&apos;s Next?</h3>
    <ol style="margin: 0 0 24px; padding-left: 20px; font-size: 14px; color: #4a4a4a; line-height: 1.8;">
      <li>Our team will review your gift card design</li>
      <li>You&apos;ll receive payment instructions via email</li>
      <li>Once payment is confirmed, the gift card will be created</li>
      <li>The gift card will be delivered according to your preference</li>
    </ol>
    
    <p style="margin: 0; font-size: 13px; color: #888;">
      If you have any questions, please contact us at <a href="mailto:info@dermaspaceng.com" style="color: ${BRAND_COLOR}; font-weight: 600;">info@dermaspaceng.com</a> or call 09013134945 / 09061836625.
    </p>
  `
  
  return getEmailTemplate(content, {
    preheader: `Your gift card request is in. We'll email payment instructions shortly.`,
    eyebrow: 'Gift card request',
    sender: 'bookings',
    heroImage: `${PUBLIC_ORIGIN}/emails/hero-giftcard.jpg`,
    heroAlt: 'A purple gift card with a ribbon bow',
  })
}

export async function sendGiftCardConfirmation(data: GiftCardConfirmationEmailData): Promise<boolean> {
  return sendEmail({
    to: data.userEmail,
    subject: 'Gift Card Request Confirmed - Dermaspace Bookings',
    sender: 'bookings',
    html: buildGiftCardConfirmationEmailHtml(data),
  })
}

// General form submission confirmation
export async function sendFormConfirmation(data: {
  email: string
  firstName: string
  formType: string
  details: Record<string, string>
}): Promise<boolean> {
  const detailsHtml = Object.entries(data.details)
    .map(([key, value]) => `
      <tr>
        <td style="padding: 8px 0; font-size: 14px; color: #666; width: 140px;">${key}:</td>
        <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${value}</td>
      </tr>
    `).join('')

  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">Submission Received</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${data.firstName},<br><br>
      Thank you for your ${data.formType}. We've received your submission and will get back to you soon.
    </p>
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #7B2D8E; text-transform: uppercase;">Submission Details</h3>
          <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
            ${detailsHtml}
          </table>
        </td>
      </tr>
    </table>
    
    <p style="margin: 0; font-size: 13px; color: #888;">
      Our team typically responds within 24-48 hours. For urgent inquiries, please call us at 09013134945 / 09061836625.
    </p>
  `
  
  return sendEmail({
    to: data.email,
    subject: `${data.formType} Received - Dermaspace Support`,
    sender: 'support',
    html: getEmailTemplate(content, { sender: 'support' }),
  })
}

// Payment receipt email for gift cards (Paystack integration ready)
export interface GiftCardPaymentReceiptEmailData {
  userEmail: string
  userName: string
  amount: number
  recipientName: string
  occasion: string
  designName: string
  transactionRef: string
  paymentDate: string
  /** Card colour id and the name and font shown on the card, as on screen. */
  designId?: string | null
  senderName?: string | null
  fontName?: string | null
}

export function buildGiftCardPaymentReceiptEmailHtml(data: GiftCardPaymentReceiptEmailData): string {
  const displayUserName = escapeHtml(data.userName || 'Valued Customer')
  const displayRecipientName = escapeHtml(data.recipientName || 'Recipient')
  const displayOccasion = escapeHtml(data.occasion || 'Special Occasion')
  const displayDesignName = escapeHtml(data.designName || 'Custom Design')
  const displayTransactionRef = escapeHtml(data.transactionRef || '')
  const displayPaymentDate = escapeHtml(data.paymentDate || '')

  const card = renderGiftCardEmailCard({
    variant: 'buyer',
    design: findGiftCardDesignById(data.designId || data.designName),
    amount: data.amount,
    recipientName: data.recipientName || 'Recipient',
    senderName: data.senderName || data.userName,
    occasion: data.occasion,
    font: data.fontName,
    origin: PUBLIC_ORIGIN,
  })

  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">Payment Confirmed!</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${displayUserName},<br><br>
      Your payment for the gift card has been successfully processed. We are now creating your beautiful gift card!
    </p>
    
    <!-- Success Badge -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="text-align: center;">
          <div style="display: inline-block; width: 64px; height: 64px; background-color: #f8f5fa; border: 1px solid #ece5f0; border-radius: 50%; line-height: 64px; text-align: center;">
            <span style="color: #7B2D8E; font-size: 28px;">&#10003;</span>
          </div>
        </td>
      </tr>
    </table>
    
    ${card}
    
    <!-- Payment Receipt -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #7B2D8E; text-transform: uppercase;">Payment Receipt</h3>
          <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666; width: 140px;">Amount Paid:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #7B2D8E; font-weight: 600;">${formatGiftCardEmailAmount(data.amount)}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Transaction Ref:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-family: monospace;">${displayTransactionRef}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Payment Date:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displayPaymentDate}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Card Design:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displayDesignName}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Recipient:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${displayRecipientName}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    
    <h3 style="margin: 0 0 12px; font-size: 16px; font-weight: 600; color: #1a1a1a;">What&apos;s Next?</h3>
    <ol style="margin: 0 0 24px; padding-left: 20px; font-size: 14px; color: #4a4a4a; line-height: 1.8;">
      <li>Our design team will create your custom gift card</li>
      <li>The gift card will be delivered within 24 hours</li>
      <li>You&apos;ll receive a notification when it&apos;s ready</li>
    </ol>
    
    <p style="margin: 0; font-size: 13px; color: #888;">
      Keep this email as your payment receipt. If you have any questions, please contact us at <a href="mailto:info@dermaspaceng.com" style="color: ${BRAND_COLOR}; font-weight: 600;">info@dermaspaceng.com</a> or call 09013134945 / 09061836625.
    </p>
  `
  
  return getEmailTemplate(content, { sender: 'bookings' })
}

export async function sendGiftCardPaymentReceipt(data: GiftCardPaymentReceiptEmailData): Promise<boolean> {
  return sendEmail({
    to: data.userEmail,
    subject: 'Payment Confirmed - Gift Card Order - Dermaspace Bookings',
    sender: 'bookings',
    html: buildGiftCardPaymentReceiptEmailHtml(data),
  })
}

// Payment cancelled email
export async function sendGiftCardPaymentCancelled(data: {
  userEmail: string
  userName: string
  amount: number
  recipientName: string
}): Promise<boolean> {
  const displayUserName = escapeHtml(data.userName || 'Valued Customer')
  const displayRecipientName = escapeHtml(data.recipientName || 'Recipient')

  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">Payment Cancelled</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${displayUserName},<br><br>
      Your gift card payment of ${formatGiftCardEmailAmount(data.amount)} for ${displayRecipientName} was cancelled or did not complete.
    </p>
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #fef2f2; border-radius: 12px; border: 1px solid #fecaca;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 12px; font-size: 14px; font-weight: 600; color: #991b1b;">Payment Not Completed</h3>
          <p style="margin: 0; font-size: 14px; color: #7f1d1d;">
            Your gift card order has not been processed. No charges were made to your account.
          </p>
        </td>
      </tr>
    </table>
    
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      If you experienced any issues during payment, please try again or contact us for assistance.
    </p>
    
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="background-color: #7B2D8E; border-radius: 8px;">
          <a href="https://dermaspaceng.com/gift-cards" style="display: inline-block; padding: 14px 32px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">
            Try Again
          </a>
        </td>
      </tr>
    </table>
    
    <p style="margin: 0; font-size: 13px; color: #888;">
      Need help? Contact us at <a href="mailto:info@dermaspaceng.com" style="color: ${BRAND_COLOR}; font-weight: 600;">info@dermaspaceng.com</a> or call 09013134945 / 09061836625.
    </p>
  `
  
  return sendEmail({
    to: data.userEmail,
    subject: 'Payment Cancelled - Gift Card Order - Dermaspace Bookings',
    sender: 'bookings',
    html: getEmailTemplate(content, { sender: 'bookings' }),
  })
}

export async function sendPaymentCancelledEmail(data: {
  email: string
  firstName: string
  amount: number
  reason: string
  reference: string
  paymentType?: string
}): Promise<boolean> {
  if (!data.email) return false

  const firstName = (data.firstName || '').split(' ')[0] || 'there'
  const isMembership = data.paymentType === 'membership_subscription'
  const isWalletFunding =
    !data.paymentType || data.paymentType === 'wallet_funding'

  const typeLabel = isMembership
    ? 'Membership Subscription'
    : isWalletFunding
      ? 'Wallet Funding'
      : 'Payment'

  const introLabel = isMembership
    ? 'membership subscription payment'
    : isWalletFunding
      ? 'wallet funding payment'
      : 'payment'

  const formattedAmount = `\u20A6${Math.round(Number(data.amount) || 0).toLocaleString('en-NG')}`
  const ctaHref = isMembership
    ? `${PUBLIC_ORIGIN}/membership`
    : `${PUBLIC_ORIGIN}/dashboard/wallet?fund=${Math.max(0, Math.round(Number(data.amount) || 0))}`
  const ctaLabel = isMembership ? 'Try membership again' : 'Back to wallet'
  const txUrl = `${PUBLIC_ORIGIN}/dashboard/transactions/${encodeURIComponent(data.reference)}`

  const reasonHtml = data.reason
    ? `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
          <tr>
            <td style="padding: 16px 20px;">
              <p style="margin: 0 0 4px; font-size: 12px; font-weight: 600; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 1px;">Reason</p>
              <p style="margin: 0; font-size: 14px; color: #4a4a4a; line-height: 1.6;">${escapeHtml(
                data.reason,
              )}</p>
            </td>
          </tr>
        </table>`
    : ''

  const content = `
    <!-- Stylized payment-card emblem (pure table HTML, Gmail-safe) -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 4px 0 20px;">
      <tr>
        <td align="center">
          <table role="presentation" cellspacing="0" cellpadding="0" style="border-collapse: separate;">
            <tr>
              <td align="center" valign="middle" width="60" height="60" style="width: 60px; height: 60px; border-radius: 16px; background-color: #FAF6FB; border: 1px solid #E8D8EE; text-align: center; vertical-align: middle;">
                <table role="presentation" cellspacing="0" cellpadding="0" width="32" style="width: 32px; margin: 0 auto; border-collapse: separate; background-color: #ffffff; border: 1.5px solid ${BRAND_COLOR}; border-radius: 6px; overflow: hidden;">
                  <tr>
                    <td height="6" style="height: 6px; background-color: ${BRAND_COLOR}; font-size: 0; line-height: 6px;">&nbsp;</td>
                  </tr>
                  <tr>
                    <td style="padding: 4px 4px 5px;">
                      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
                        <tr>
                          <td width="12" height="4" style="width: 12px; height: 4px; background-color: #E8D8EE; border-radius: 2px; font-size: 0; line-height: 4px;">&nbsp;</td>
                          <td style="font-size: 0; line-height: 4px;">&nbsp;</td>
                          <td width="6" height="6" style="width: 6px; height: 6px; background-color: #b91c1c; border-radius: 999px; font-size: 0; line-height: 6px;">&nbsp;</td>
                        </tr>
                      </table>
                    </td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <h2 style="margin: 0 0 8px; font-size: 22px; font-weight: 600; color: #18181b; letter-spacing: -0.3px;">
      Hi ${escapeHtml(firstName)}, your payment is cancelled.
    </h2>
    <p style="margin: 0 0 24px; font-size: 14px; color: #4a4a4a; line-height: 1.6;">
      Your ${introLabel} of <strong>${escapeHtml(formattedAmount)}</strong> was cancelled before it completed. No charges were made to your account.
    </p>

    <!-- Reference / status -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="vertical-align: top;">
          <div style="font-size: 10px; font-weight: 600; color: #787a82; letter-spacing: 1.4px;">PAYMENT REFERENCE</div>
          <div style="font-family: 'Courier New', monospace; font-size: 16px; font-weight: 700; color: ${BRAND_COLOR}; margin-top: 4px;">
            ${escapeHtml(data.reference)}
          </div>
        </td>
        <td style="vertical-align: top; text-align: right;">
          <div style="font-size: 10px; font-weight: 600; color: #787a82; letter-spacing: 1.4px;">STATUS</div>
          <div style="display: inline-block; background-color: #fee2e2; color: #b91c1c; font-size: 12px; font-weight: 700; padding: 4px 12px; border-radius: 999px; margin-top: 4px;">Cancelled</div>
        </td>
      </tr>
    </table>

    <!-- Payment details -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #faf6fc; border-radius: 12px; border: 1px solid #e8d8ee;">
      <tr>
        <td style="padding: 20px;">
          <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666; width: 120px;">Type:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${escapeHtml(typeLabel)}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Amount:</td>
              <td style="padding: 8px 0; font-size: 14px; color: ${BRAND_COLOR}; font-weight: 600;">${escapeHtml(formattedAmount)}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Charge:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">None &mdash; no funds were taken</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    ${reasonHtml}

    <!-- CTA -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 28px;">
      <tr>
        <td align="center">
          <a href="${ctaHref}" style="display: inline-block; background-color: ${BRAND_COLOR}; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 13px 28px; border-radius: 10px;">
            ${ctaLabel}
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 12px; color: #787a82; line-height: 1.6; text-align: center;">
      You can <a href="${txUrl}" style="color: ${BRAND_COLOR}; font-weight: 600;">view this transaction</a> anytime. If you need help, email us at <a href="mailto:info@dermaspaceng.com" style="color: ${BRAND_COLOR}; font-weight: 600;">info@dermaspaceng.com</a>.
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: `Payment cancelled \u00B7 ${data.reference} \u00B7 Dermaspace Bookings`,
    sender: 'bookings',
    html: getEmailTemplate(content, {
      preheader: `Your ${introLabel} of ${formattedAmount} was cancelled before completion. No funds were charged.`,
      eyebrow: 'Payment cancelled',
      sender: 'bookings',
    }),
  })
}

// Send newsletter welcome email
export function renderNewsletterWelcomeEmail(): string {
  const content = `
    ${renderNewsletterFlyer('welcome')}
    <h1 style="margin:0 0 16px;font-size:28px;line-height:1.25;font-weight:700;color:#1c1e21;">A warm welcome to your next chapter of care.</h1>
    <p style="margin:0 0 24px;font-size:16px;color:#4a4a4a;line-height:1.7;">
      Thank you for joining the Dermaspace newsletter. We&rsquo;re glad you&rsquo;re here.
      Consider this a little space in your inbox for your skin and your wellbeing.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px;background-color:#f8f5fa;">
      <tr><td style="padding:24px;">
        <h2 style="margin:0 0 16px;font-size:18px;font-weight:600;color:${BRAND_COLOR};">A little something to look forward to</h2>
        <p style="margin:0 0 12px;font-size:15px;color:#4a4a4a;line-height:1.6;"><strong style="color:#1c1e21;">Skin notes</strong><br />Thoughtful skincare tips and everyday advice.</p>
        <p style="margin:0 0 12px;font-size:15px;color:#4a4a4a;line-height:1.6;"><strong style="color:#1c1e21;">Inside Dermaspace</strong><br />Treatment news and updates from our team.</p>
        <p style="margin:0;font-size:15px;color:#4a4a4a;line-height:1.6;"><strong style="color:#1c1e21;">Time for you</strong><br />Beauty and wellness inspiration, at your pace.</p>
      </td></tr>
    </table>
    <p style="margin:0 0 24px;font-size:16px;color:#4a4a4a;line-height:1.7;">When you&rsquo;re ready, we&rsquo;d love to welcome you at Victoria Island or Ikoyi.</p>
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 24px;"><tr>
      <td bgcolor="${BRAND_COLOR}" style="background-color:${BRAND_COLOR};border-radius:8px;mso-padding-alt:14px 28px;">
        <a href="${PUBLIC_ORIGIN}/booking" style="display:inline-block;padding:14px 28px;background-color:${BRAND_COLOR};color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:15px;">Book an appointment</a>
      </td>
    </tr></table>
    <p style="margin:0;font-size:15px;color:#4a4a4a;line-height:1.7;">With care,<br /><strong style="color:${BRAND_COLOR};">The Dermaspace team</strong></p>
  `
  return getEmailTemplate(content, {
    preheader: 'Welcome to Dermaspace. Skincare notes, treatment news and a little time for you.',
  })
}

export async function sendNewsletterWelcome(email: string): Promise<boolean> {
  return sendEmail({
    to: email,
    subject: 'Welcome to Dermaspace Newsletter!',
    html: renderNewsletterWelcomeEmail(),
  })
}

// ============= ADMIN & STAFF NOTIFICATIONS =============

// Staff invitation email
export async function sendStaffInvitation(data: {
  email: string
  inviterName: string
  role: 'staff' | 'admin'
  token: string
}): Promise<boolean> {
  const acceptUrl = `${PUBLIC_ORIGIN}/accept-invite?token=${data.token}`
  
  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">You're Invited to Join Dermaspace</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      ${data.inviterName} has invited you to join Dermaspace as a <strong>${data.role}</strong>. 
      Click the button below to create your account and get started.
    </p>
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 12px; font-size: 14px; font-weight: 600; color: #7B2D8E;">Your Role</h3>
          <p style="margin: 0; font-size: 14px; color: #4a4a4a; text-transform: capitalize;">
            ${data.role} - You'll have access to the ${data.role} dashboard to manage customer requests.
          </p>
        </td>
      </tr>
    </table>
    
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="background-color: #7B2D8E; border-radius: 8px;">
          <a href="${acceptUrl}" style="display: inline-block; padding: 14px 32px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">
            Accept Invitation
          </a>
        </td>
      </tr>
    </table>
    
    <p style="margin: 0; font-size: 13px; color: #888;">
      This invitation will expire in 7 days. If you didn't expect this invitation, you can safely ignore this email.
    </p>
  `
  
  return sendEmail({
    to: data.email,
    subject: `You're Invited to Join Dermaspace as ${data.role}`,
    sender: 'team',
    html: getEmailTemplate(content, { sender: 'team' }),
  })
}

// Reply notification to user
export async function sendReplyNotification(data: {
  email: string
  firstName: string
  // Added 'ticket' so support-ticket replies also email the customer. Previously
  // tickets were silently excluded from the email path even though every other
  // request type (gift card, complaint, consultation) sent one.
  requestType: 'gift_card' | 'complaint' | 'consultation' | 'ticket'
  requestTitle: string
  replyMessage: string
  responderName: string
  // Responder's portrait. Accepts the same shapes we store in
  // `users.avatar_url` — an uploaded blob URL, an absolute http(s)
  // URL, or a root-relative path like `/avatars/team/staff-1.jpg`.
  // When provided, the email renders a circular portrait instead of
  // the initial-disc fallback so the customer sees the real face of
  // the team member who replied. Falsy values keep the initial-disc
  // behaviour for accounts that haven't picked a portrait yet.
  responderAvatarUrl?: string | null
  newStatus?: string
  // Public ticket code (e.g. DS-2026-000123). When provided we deeplink the
  // "View" button straight to that ticket's thread so the customer lands on
  // the conversation instead of the dashboard root.
  ticketId?: string
  // Optional override CTA & footer copy (used by consultations so registered
  // users deep-link to /dashboard/consultations/[id] and anonymous visitors
  // deep-link to /consultation/track/[token]).
  ctaUrl?: string
  ctaLabel?: string
  footerNote?: string
}): Promise<boolean> {
  const typeLabels = {
    gift_card: 'Gift Card Request',
    complaint: 'Support Request',
    consultation: 'Consultation Request',
    ticket: 'Support Ticket',
  }
  
  // Status pill, used in the meta row at the bottom of the reply
  // card. Kept the same color logic — only the styling/placement
  // changed (it now sits inline with the ticket reference rather
  // than floating at the top of a busy box).
  const statusBadge = data.newStatus ? `
    <span style="display: inline-block; padding: 3px 10px; background-color: ${
      data.newStatus === 'approved' || data.newStatus === 'confirmed' ? '#dcfce7' :
      data.newStatus === 'rejected' || data.newStatus === 'cancelled' ? '#fef2f2' : '#fef3c7'
    }; color: ${
      data.newStatus === 'approved' || data.newStatus === 'confirmed' ? '#166534' :
      data.newStatus === 'rejected' || data.newStatus === 'cancelled' ? '#991b1b' : '#92400e'
    }; border-radius: 999px; font-size: 11px; font-weight: 600; text-transform: capitalize; letter-spacing: 0.2px;">
      ${data.newStatus.replace(/_/g, ' ')}
    </span>
  ` : ''

  // First initial of the responder for the avatar disc. The
  // original "Sidihost Dev" → "S" reads cleanly and ASCII-only so
  // we don't have to worry about emoji-name fallbacks in older
  // mail clients. Guard against an empty string just in case.
  const responderInitial = (data.responderName?.trim()?.[0] || 'D').toUpperCase()

  // Resolve the portrait URL up-front so we only do the absolutize +
  // sanitisation work once. We then render EITHER an <img> portrait
  // OR an initial-disc — never both — so the layout stays a stable
  // 44px circle regardless of which path renders.
  //
  // Email clients (Outlook in particular) don't reliably support
  // `border-radius` on images, so the portrait is wrapped in a 44px
  // div with `border-radius: 50%` and `overflow: hidden`. Most modern
  // clients (Gmail, Apple Mail, Outlook.com, iOS Mail) honour that and
  // mask the image into a circle. Older Outlook desktop will render
  // a square — acceptable degradation: the photo still shows, it
  // just isn't masked.
  const responderAvatarSrc = absolutizeAssetUrl(data.responderAvatarUrl)
  const responderAvatarHtml = responderAvatarSrc
    ? `
        <div style="width: 44px; height: 44px; border-radius: 50%; overflow: hidden; background-color: #f3eaf6; mso-hide: all;">
          <img src="${responderAvatarSrc}" alt="${escapeHtml(data.responderName)}" width="44" height="44" style="display: block; width: 44px; height: 44px; border: 0; outline: none; object-fit: cover; border-radius: 50%;" />
        </div>
      `
    : `
        <div style="width: 44px; height: 44px; line-height: 44px; border-radius: 50%; background-color: #7B2D8E; color: #ffffff; font-size: 17px; font-weight: 600; text-align: center; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;">
          ${responderInitial}
        </div>
      `

  // Ticket reference line shown in the card footer. Tickets get a
  // human-readable code (DS-2026-…); other request types fall back
  // to the request title only. Kept outside the template literal
  // for readability.
  const ticketRefLine = data.requestType === 'ticket' && data.ticketId
    ? `<span style="font-family: 'SFMono-Regular', Menlo, Consolas, monospace; color: #7B2D8E; font-weight: 600;">${data.ticketId}</span> &middot; ${data.requestTitle}`
    : data.requestTitle

  const content = `
    <h2 class="ds-h1" style="margin: 0 0 14px; font-size: 19px; line-height: 1.3; font-weight: 600; letter-spacing: -0.01em; color: #1a1a1a;">You&rsquo;ve got a response</h2>
    <p style="margin: 0 0 28px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${data.firstName}, ${data.responderName} from the Dermaspace team has
      ${data.requestType === 'consultation' ? 'sent a response to' : 'replied to'} your ${typeLabels[data.requestType].toLowerCase()}.
    </p>

    <!--
      Reply card — redesigned from the previous "nested box inside a
      tinted box with a thick purple left bar" treatment, which the
      founder flagged as not gorgeous enough. The new layout is
      modeled on the message cards Linear / Stripe / Notion use in
      their notification emails:

        1. A single calm white card with a hairline border and
           generous internal padding — no left accent bar, no
           nested grey box, no thick eyebrow row.
        2. An identity row at the top: a circular brand-purple disc
           with the responder's initial, then their name + the
           "Dermaspace Team" line. This is the bit that makes the
           email feel like a *person* wrote it.
        3. The message body itself, set in slightly larger type with
           comfortable line-height so it reads like a real reply,
           not a quote block.
        4. A subtle hairline divider, then a quiet meta row with
           the ticket reference (code + title) and the status pill.

      Every email client we care about (Gmail iOS/Android, Apple
      Mail, Outlook web) renders this with table layout + inline
      styles, so we deliberately avoid flex/grid and keep all
      visuals to background-color + border + border-radius.
    -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 28px; background-color: #ffffff; border: 1px solid #ece5f0; border-radius: 16px;">
      <tr>
        <td style="padding: 24px 24px 8px;">
          <table role="presentation" cellspacing="0" cellpadding="0" style="width: 100%;">
            <tr>
              <td width="44" valign="middle" style="width: 44px; padding-right: 14px;">
                ${responderAvatarHtml}
              </td>
              <td valign="middle">
                <div style="font-size: 15px; font-weight: 600; color: #1a1a1a; line-height: 1.25;">
                  ${data.responderName}
                </div>
                <div style="margin-top: 2px; font-size: 12px; color: #8a8b91; letter-spacing: 0.2px;">
                  Dermaspace Team &middot; ${data.requestType === 'consultation' ? 'sent a response' : 'replied to you'}
                </div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding: 16px 24px 4px;">
          <div style="font-size: 15.5px; color: #1f1f23; line-height: 1.7; white-space: pre-wrap; word-wrap: break-word;">${data.replyMessage}</div>
        </td>
      </tr>
      <tr>
        <td style="padding: 20px 24px 22px;">
          <div style="border-top: 1px solid #f1ecf4; padding-top: 16px;">
            <table role="presentation" cellspacing="0" cellpadding="0" style="width: 100%;">
              <tr>
                <td valign="middle" style="font-size: 12px; color: #8a8b91; line-height: 1.5;">
                  ${ticketRefLine}
                </td>
                <td valign="middle" align="right" style="white-space: nowrap; padding-left: 12px;">
                  ${statusBadge}
                </td>
              </tr>
            </table>
          </div>
        </td>
      </tr>
    </table>
    
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="background-color: #7B2D8E; border-radius: 8px;">
          <a href="${
            data.ctaUrl
              ? data.ctaUrl
              : `${PUBLIC_ORIGIN}${
                  data.requestType === 'ticket' && data.ticketId
                    ? `/dashboard/support/${data.ticketId}`
                    : '/dashboard'
                }`
          }" style="display: inline-block; padding: 14px 32px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">
            ${escapeHtml(
              data.ctaLabel ||
                (data.requestType === 'ticket' ? 'View Ticket' : 'View in Dashboard'),
            )}
          </a>
        </td>
      </tr>
    </table>
    
    <p style="margin: 0; font-size: 13px; color: #888;">
      ${escapeHtml(
        data.footerNote ||
          'You can view all your requests and responses in your dashboard at any time.',
      )}
    </p>
  `
  
  // Tickets are the only request type that gets a hero illustration
  // here (the others have their own dedicated milestone emails). The
  // illustrated chat bubbles signal "you got a real human reply"
  // without us having to write that in the subject line.
  const isTicket = data.requestType === 'ticket'

  return sendEmail({
    to: data.email,
    subject: `Response to Your ${typeLabels[data.requestType]} - Dermaspace Support`,
    sender: 'support',
    html: getEmailTemplate(
      content,
      isTicket
        ? {
            preheader: data.ticketId
              ? `${data.responderName} replied on ticket ${data.ticketId}.`
              : `${data.responderName} replied to your support ticket.`,
            eyebrow: 'New reply',
            sender: 'support',
            heroImage: `${PUBLIC_ORIGIN}/emails/hero-message.jpg`,
            heroAlt: 'Illustrated chat bubbles representing a support reply',
          }
        : { sender: 'support' },
    ),
  })
}

// Staff alert: sent when a customer replies to their own ticket so the team
// knows there's a new message waiting in the admin inbox. Mirrors the visual
// language of sendReplyNotification but points at the admin surface.
export async function sendCustomerReplyAlert(data: {
  to: string // admin / support inbox address
  customerName: string
  customerEmail: string
  ticketCode: string
  ticketSubject: string
  replyMessage: string
  adminLinkId: string | number // numeric support_tickets.id used by /admin/complaints/[id]
}): Promise<boolean> {
  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">New Customer Reply</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      <strong>${data.customerName}</strong> just replied to ticket
      <strong style="color: #7B2D8E;">${data.ticketCode}</strong>.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px; border-left: 4px solid #7B2D8E;">
      <tr>
        <td style="padding: 20px;">
          <p style="margin: 0 0 6px; font-size: 12px; color: #7B2D8E; font-weight: 600; text-transform: uppercase; letter-spacing: 1px;">
            Ticket
          </p>
          <p style="margin: 0 0 12px; font-size: 14px; color: #1a1a1a;">
            ${data.ticketSubject}
          </p>
          <div style="padding: 16px; background-color: white; border-radius: 8px;">
            <p style="margin: 0; font-size: 14px; color: #1a1a1a; white-space: pre-wrap; line-height: 1.6;">${data.replyMessage}</p>
          </div>
          <p style="margin: 12px 0 0; font-size: 12px; color: #888;">
            From ${data.customerName} &lt;${data.customerEmail}&gt;
          </p>
        </td>
      </tr>
    </table>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="background-color: #7B2D8E; border-radius: 8px;">
          <a href="${PUBLIC_ORIGIN}/admin/complaints/${data.adminLinkId}?source=ticket" style="display: inline-block; padding: 14px 32px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">
            Open ticket in admin
          </a>
        </td>
      </tr>
    </table>
  `

  return sendEmail({
    to: data.to,
    subject: `New reply on ticket ${data.ticketCode} - Dermaspace Support`,
    sender: 'support',
    html: getEmailTemplate(content, { sender: 'support' }),
  })
}

// Staff alert: sent when a registered or anonymous customer replies on a consultation
export async function sendConsultationCustomerReplyAlert(data: {
  to: string
  customerName: string
  customerEmail?: string | null
  consultationId: string
  locationLabel?: string | null
  replyMessage: string
  isAnonymous?: boolean
}): Promise<boolean> {
  const safeName = escapeHtml(data.customerName || 'Customer')
  const safeEmail = data.customerEmail ? escapeHtml(data.customerEmail) : ''
  const safeLocation = data.locationLabel ? escapeHtml(data.locationLabel) : ''
  const safeMessage = escapeHtml(data.replyMessage)

  const content = `
    <h2 class="ds-h1" style="margin: 0 0 14px; font-size: 19px; line-height: 1.3; font-weight: 600; letter-spacing: -0.01em; color: #1a1a1a;">New Consultation Response</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      <strong>${safeName}</strong>${data.isAnonymous ? ' (via tracking link)' : ''} sent a follow-up response on their consultation${safeLocation ? ` (${safeLocation})` : ''}.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px; border-left: 4px solid #7B2D8E;">
      <tr>
        <td style="padding: 20px;">
          <p style="margin: 0 0 6px; font-size: 12px; color: #7B2D8E; font-weight: 600; text-transform: uppercase; letter-spacing: 1px;">
            Consultation #${escapeHtml(String(data.consultationId).slice(0, 8))}
          </p>
          <div style="padding: 16px; background-color: white; border-radius: 8px; margin-top: 10px;">
            <p style="margin: 0; font-size: 14px; color: #1a1a1a; white-space: pre-wrap; line-height: 1.6;">${safeMessage}</p>
          </div>
          ${
            safeEmail
              ? `<p style="margin: 12px 0 0; font-size: 12px; color: #888;">From ${safeName} &lt;${safeEmail}&gt;</p>`
              : ''
          }
        </td>
      </tr>
    </table>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="background-color: #7B2D8E; border-radius: 8px;">
          <a href="${PUBLIC_ORIGIN}/admin/consultations/${encodeURIComponent(data.consultationId)}" style="display: inline-block; padding: 14px 32px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">
            Open consultation in admin
          </a>
        </td>
      </tr>
    </table>
  `

  return sendEmail({
    to: data.to,
    subject: `New consultation response from ${data.customerName || 'Customer'} - Dermaspace Support`,
    sender: 'support',
    html: getEmailTemplate(content, { sender: 'support' }),
  })
}

// Status update notification
export async function sendStatusUpdateNotification(data: {
  email: string
  firstName: string
  requestType: 'gift_card' | 'complaint' | 'consultation'
  requestTitle: string
  oldStatus: string
  newStatus: string
}): Promise<boolean> {
  const typeLabels = {
    gift_card: 'Gift Card Request',
    complaint: 'Support Request',
    consultation: 'Consultation Request'
  }
  
  // Status pill palette — pulled to match the in-app ticket detail
  // page so the email and dashboard read as one product. We deliberately
  // route every "good" outcome through the brand purple (#7B2D8E) rather
  // than the generic green/blue most transactional emails ship with.
  const statusColors: Record<string, { bg: string; text: string }> = {
    pending:     { bg: '#fef3c7', text: '#92400e' },
    approved:    { bg: '#F3E6F7', text: '#7B2D8E' },
    confirmed:   { bg: '#F3E6F7', text: '#7B2D8E' },
    completed:   { bg: '#F3E6F7', text: '#7B2D8E' },
    resolved:    { bg: '#F3E6F7', text: '#7B2D8E' },
    rejected:    { bg: '#fef2f2', text: '#991b1b' },
    cancelled:   { bg: '#fef2f2', text: '#991b1b' },
    in_progress: { bg: '#fef3c7', text: '#92400e' },
    processing:  { bg: '#fef3c7', text: '#92400e' },
  }
  
  const newStatusColor = statusColors[data.newStatus] || statusColors.pending
  
  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">Status Update</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${data.firstName},<br><br>
      The status of your ${typeLabels[data.requestType]} has been updated.
    </p>
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f9fafb; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <p style="margin: 0 0 12px; font-size: 14px; color: #666;">
            <strong>${data.requestTitle}</strong>
          </p>
          <div style="display: flex; align-items: center; gap: 8px;">
            <span style="display: inline-block; padding: 4px 12px; background-color: #f3f4f6; color: #6b7280; border-radius: 20px; font-size: 12px; text-transform: capitalize; text-decoration: line-through;">
              ${data.oldStatus.replace(/_/g, ' ')}
            </span>
            <span style="font-size: 16px; color: #9ca3af;">→</span>
            <span style="display: inline-block; padding: 6px 14px; background-color: ${newStatusColor.bg}; color: ${newStatusColor.text}; border-radius: 20px; font-size: 12px; font-weight: 600; text-transform: capitalize;">
              ${data.newStatus.replace(/_/g, ' ')}
            </span>
          </div>
        </td>
      </tr>
    </table>
    
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="background-color: #7B2D8E; border-radius: 8px;">
          <a href="${PUBLIC_ORIGIN}/dashboard" style="display: inline-block; padding: 14px 32px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">
            View Details
          </a>
        </td>
      </tr>
    </table>
    
    <p style="margin: 0; font-size: 13px; color: #888;">
      If you have any questions, please don't hesitate to contact us.
    </p>
  `
  
  return sendEmail({
    to: data.email,
    subject: `${typeLabels[data.requestType]} Status Updated - Dermaspace Support`,
    sender: 'support',
    html: getEmailTemplate(content, { sender: 'support' }),
  })
}

// Admin notification for new requests
export async function sendAdminNewRequestNotification(data: {
  adminEmail: string
  requestType: 'gift_card' | 'complaint' | 'consultation' | 'survey'
  customerName: string
  customerEmail: string
  details: string
}): Promise<boolean> {
  const typeLabels = {
    gift_card: 'Gift Card Request',
    complaint: 'New Complaint',
    consultation: 'Consultation Request',
    survey: 'Survey Response'
  }
  
  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">New ${typeLabels[data.requestType]}</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      A new ${typeLabels[data.requestType].toLowerCase()} has been submitted and requires your attention.
    </p>
    
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
      <tr>
        <td style="padding: 20px;">
          <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #7B2D8E; text-transform: uppercase; letter-spacing: 1px;">Customer Details</h3>
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              <td style="padding: 4px 0; font-size: 14px; color: #666; width: 80px;">Name:</td>
              <td style="padding: 4px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${data.customerName}</td>
            </tr>
            <tr>
              <td style="padding: 4px 0; font-size: 14px; color: #666;">Email:</td>
              <td style="padding: 4px 0; font-size: 14px; color: #1a1a1a;">${data.customerEmail}</td>
            </tr>
          </table>
          <div style="margin-top: 16px; padding-top: 16px; border-top: 1px solid #e5e7eb;">
            <p style="margin: 0; font-size: 14px; color: #4a4a4a;">${data.details}</p>
          </div>
        </td>
      </tr>
    </table>
    
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="background-color: #7B2D8E; border-radius: 8px;">
          <a href="${PUBLIC_ORIGIN}/admin/${data.requestType === 'gift_card' ? 'gift-cards' : data.requestType === 'complaint' ? 'complaints' : data.requestType + 's'}" style="display: inline-block; padding: 14px 32px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">
            View in Admin Dashboard
          </a>
        </td>
      </tr>
    </table>
  `
  
  return sendEmail({
    to: data.adminEmail,
    subject: `New ${typeLabels[data.requestType]} - Action Required`,
    sender: 'team',
    html: getEmailTemplate(content, { sender: 'team' }),
  })
}

// Password reset email
export async function sendPasswordResetEmail(email: string, firstName: string, token: string): Promise<boolean> {
  const resetUrl = `${PUBLIC_ORIGIN}/reset-password?token=${token}`
  
  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">Reset Your Password</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${firstName},<br><br>
      We received a request to reset your password for your Dermaspace account. Click the button below to create a new password.
    </p>
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="background-color: #7B2D8E; border-radius: 8px;">
          <a href="${resetUrl}" style="display: inline-block; padding: 14px 32px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">
            Reset Password
          </a>
        </td>
      </tr>
    </table>
    <p style="margin: 0 0 16px; font-size: 13px; color: #888;">
      This link will expire in 1 hour. If you didn't request a password reset, you can safely ignore this email.
    </p>
    <p style="margin: 0; font-size: 12px; color: #aaa;">
      If the button doesn&apos;t work, copy and paste this link into your browser:<br>
      <a href="${resetUrl}" style="color: #7B2D8E !important; word-break: break-all; text-decoration: none;">${resetUrl}</a>
    </p>
  `
  
  return sendEmail({
    to: email,
    subject: 'Reset Your Password - Dermaspace Security',
    sender: 'security',
    html: getEmailTemplate(content, { sender: 'security' }),
  })
}

// Security reminder email - tips to secure account
export async function sendSecurityReminderEmail(data: {
  email: string
  firstName: string
  hasPasskey: boolean
  has2FA: boolean
}): Promise<boolean> {
  const passkeyUrl = `${PUBLIC_ORIGIN}/dashboard/settings?section=security&action=passkey`
  const twoFAUrl = `${PUBLIC_ORIGIN}/dashboard/settings?section=security&action=2fa`
  const settingsUrl = `${PUBLIC_ORIGIN}/dashboard/settings?section=security`
  
  // Build tips based on what's missing
  const tips: string[] = []
  
  if (!data.hasPasskey) {
    tips.push(`
      <tr>
        <td style="padding: 16px; background-color: #f8f5fa; border-radius: 12px; margin-bottom: 12px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
              <td style="width: 48px; vertical-align: top;">
                <div style="width: 40px; height: 40px; background-color: #7B2D8E; border-radius: 10px; display: flex; align-items: center; justify-content: center;">
                  <span style="font-size: 20px;">&#128274;</span>
                </div>
              </td>
              <td style="padding-left: 12px;">
                <h4 style="margin: 0 0 4px; font-size: 15px; font-weight: 600; color: #1a1a1a;">Add a Passkey</h4>
                <p style="margin: 0 0 12px; font-size: 13px; color: #666; line-height: 1.5;">
                  Passkeys are the most secure way to sign in. They use your device's biometrics (fingerprint or face) - no password needed!
                </p>
                <a href="${passkeyUrl}" style="display: inline-block; padding: 8px 16px; background-color: #7B2D8E; color: #ffffff; font-size: 12px; font-weight: 600; text-decoration: none; border-radius: 6px;">
                  Set Up Passkey
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr><td style="height: 12px;"></td></tr>
    `)
  }
  
  if (!data.has2FA) {
    tips.push(`
      <tr>
        <td style="padding: 16px; background-color: #f0f9ff; border-radius: 12px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
              <td style="width: 48px; vertical-align: top;">
                <div style="width: 40px; height: 40px; background-color: #0369a1; border-radius: 10px; display: flex; align-items: center; justify-content: center;">
                  <span style="font-size: 20px;">&#128241;</span>
                </div>
              </td>
              <td style="padding-left: 12px;">
                <h4 style="margin: 0 0 4px; font-size: 15px; font-weight: 600; color: #1a1a1a;">Enable Two-Factor Authentication</h4>
                <p style="margin: 0 0 12px; font-size: 13px; color: #666; line-height: 1.5;">
                  Add an extra layer of security with 2FA. Even if someone knows your password, they won't be able to access your account.
                </p>
                <a href="${twoFAUrl}" style="display: inline-block; padding: 8px 16px; background-color: #0369a1; color: #ffffff; font-size: 12px; font-weight: 600; text-decoration: none; border-radius: 6px;">
                  Enable 2FA
                </a>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr><td style="height: 12px;"></td></tr>
    `)
  }
  
  // Always include general security tips
  tips.push(`
    <tr>
      <td style="padding: 16px; background-color: #f0fdf4; border-radius: 12px;">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
          <tr>
            <td style="width: 48px; vertical-align: top;">
              <div style="width: 40px; height: 40px; background-color: #166534; border-radius: 10px; display: flex; align-items: center; justify-content: center;">
                <span style="font-size: 20px;">&#9989;</span>
              </div>
            </td>
            <td style="padding-left: 12px;">
              <h4 style="margin: 0 0 4px; font-size: 15px; font-weight: 600; color: #1a1a1a;">General Security Tips</h4>
              <ul style="margin: 0; padding-left: 16px; font-size: 13px; color: #666; line-height: 1.6;">
                <li>Use a unique, strong password for your Dermaspace account</li>
                <li>Never share your login credentials with anyone</li>
                <li>Check your account activity regularly for suspicious logins</li>
                <li>Keep your email address up to date for security alerts</li>
              </ul>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  `)
  
  const content = `
    <h2 style="margin: 0 0 8px; font-size: 24px; font-weight: 600; color: #1a1a1a;">Secure Your Dermaspace Account</h2>
    <p style="margin: 0 0 24px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${data.firstName},<br><br>
      Your account security is important to us. Here are some tips to help keep your Dermaspace account safe and protected.
    </p>
    
    <!-- Security Status -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #fafafa; border-radius: 12px; border: 1px solid #e5e7eb;">
      <tr>
        <td style="padding: 16px;">
          <h3 style="margin: 0 0 12px; font-size: 13px; font-weight: 600; color: #6b7280; text-transform: uppercase; letter-spacing: 0.5px;">Your Security Status</h3>
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              <td style="padding: 6px 12px 6px 0;">
                <span style="display: inline-block; width: 20px; height: 20px; line-height: 20px; text-align: center; border-radius: 50%; background-color: ${data.hasPasskey ? '#dcfce7' : '#fef2f2'}; font-size: 12px;">
                  ${data.hasPasskey ? '&#10003;' : '&#10007;'}
                </span>
              </td>
              <td style="padding: 6px 0; font-size: 14px; color: ${data.hasPasskey ? '#166534' : '#dc2626'};">
                Passkey ${data.hasPasskey ? 'Enabled' : 'Not Set Up'}
              </td>
            </tr>
            <tr>
              <td style="padding: 6px 12px 6px 0;">
                <span style="display: inline-block; width: 20px; height: 20px; line-height: 20px; text-align: center; border-radius: 50%; background-color: ${data.has2FA ? '#dcfce7' : '#fef2f2'}; font-size: 12px;">
                  ${data.has2FA ? '&#10003;' : '&#10007;'}
                </span>
              </td>
              <td style="padding: 6px 0; font-size: 14px; color: ${data.has2FA ? '#166534' : '#dc2626'};">
                Two-Factor Auth ${data.has2FA ? 'Enabled' : 'Not Enabled'}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
    
    <!-- Security Tips -->
    <h3 style="margin: 0 0 16px; font-size: 16px; font-weight: 600; color: #1a1a1a;">Recommended Actions</h3>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      ${tips.join('')}
    </table>
    
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="background-color: #7B2D8E; border-radius: 8px;">
          <a href="${settingsUrl}" style="display: inline-block; padding: 14px 32px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none;">
            Go to Security Settings
          </a>
        </td>
      </tr>
    </table>
    
    <p style="margin: 0; font-size: 13px; color: #888;">
      If you have any questions about account security, please don't hesitate to contact our support team.
    </p>
  `
  
  return sendEmail({
    to: data.email,
    subject: 'Secure Your Account - Dermaspace Security',
    sender: 'security',
    html: getEmailTemplate(content, { sender: 'security' }),
  })
}

// Support ticket confirmation
export async function sendTicketConfirmation(data: {
  email: string
  firstName: string
  ticketId: string
  subject: string
  category: string
  }): Promise<boolean> {
  const ticketUrl = `${PUBLIC_ORIGIN}/dashboard/support/${data.ticketId}`
  
  const content = `
  <h1 style="margin: 0 0 24px; font-size: 24px; font-weight: 400; color: #1c1e21; line-height: 1.2;">We&apos;ve received your support request</h1>
  
  <p style="margin: 0 0 24px; font-size: 16px; color: #1c1e21; line-height: 1.5;">
  Hi ${data.firstName},
  </p>
  
  <p style="margin: 0 0 24px; font-size: 16px; color: #1c1e21; line-height: 1.5;">
  Thank you for contacting Dermaspace Support. We&apos;ve received your request and our team will get back to you as soon as possible.
  </p>
  
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
  <tr>
  <td style="padding: 20px;">
  <h3 style="margin: 0 0 16px; font-size: 14px; font-weight: 600; color: #7B2D8E; text-transform: uppercase; letter-spacing: 1px;">Ticket Details</h3>
  <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
  <tr>
  <td style="padding: 8px 0; font-size: 14px; color: #666; width: 120px;">Ticket ID:</td>
  <td style="padding: 8px 0; font-size: 14px; color: #7B2D8E; font-weight: 600;">${data.ticketId}</td>
  </tr>
  <tr>
  <td style="padding: 8px 0; font-size: 14px; color: #666;">Category:</td>
  <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${data.category}</td>
  </tr>
  <tr>
  <td style="padding: 8px 0; font-size: 14px; color: #666;">Subject:</td>
  <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a;">${data.subject}</td>
  </tr>
  </table>
  </td>
  </tr>
  </table>
  
  <p style="margin: 0 0 16px; font-size: 14px; color: #65676b; line-height: 1.5;">
  You can view and track the status of your ticket:
  </p>
  
  <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
  <tr>
  <td>
  <a href="${ticketUrl}" style="display: inline-block; padding: 12px 24px; font-size: 16px; font-weight: 600; color: #ffffff; text-decoration: none; background-color: #7B2D8E; border-radius: 6px;">
  View Ticket
          </a>
        </td>
      </tr>
    </table>
    
    <p style="margin: 0; font-size: 14px; color: #65676b; line-height: 1.5;">
      Our typical response time is within 24-48 hours. For urgent matters, please call us directly at 09013134945 / 09061836625.
    </p>
    
    <p style="margin: 24px 0 0; font-size: 14px; color: #1c1e21; line-height: 1.5;">
      Thanks,<br>
      Dermaspace Support Team
    </p>
  `
  
  return sendEmail({
    to: data.email,
    subject: `Ticket ${data.ticketId} - We've Received Your Request - Dermaspace Support`,
    sender: 'support',
    html: getEmailTemplate(content, {
      preheader: `We've logged ticket ${data.ticketId}. Our team will get back to you within 24-48 hours.`,
      eyebrow: 'Ticket received',
      sender: 'support',
      heroImage: `${PUBLIC_ORIGIN}/emails/hero-ticket.jpg`,
      heroAlt: 'Illustrated support ticket with a check badge',
    }),
  })
}

// Birthday wish — warm, personal, and gives the customer something to act on
// (a small reason to come back to the spa) without feeling like a hard sell.
// The cron job in /api/cron/birthday-wishes calls this once per customer per
// birthday and is idempotent via users.last_birthday_email_sent_at.
export async function sendBirthdayEmail(data: {
  email: string
  firstName: string
  userId?: string
  dob?: string | null
  token?: string
}): Promise<boolean> {
  const name = data.firstName?.trim() || 'there'
  const safeName = escapeHtml(name)
  const bookingUrl = `${PUBLIC_ORIGIN}/booking`
  let resolvedToken = data.token
  if (!resolvedToken && data.userId && data.dob) {
    try {
      const { mintCelebrationToken } = await import('@/lib/celebration-tokens')
      resolvedToken = mintCelebrationToken({
        userId: data.userId,
        occasion: 'birthday',
        dobIso: data.dob,
      })
    } catch {
      resolvedToken = undefined
    }
  }
  const recapUrl = resolvedToken
    ? `${PUBLIC_ORIGIN}/birthday?token=${encodeURIComponent(resolvedToken)}`
    : `${PUBLIC_ORIGIN}/birthday`

  const content = `
    <!-- Hero celebratory banner — solid brand colour, no gradients per brand
         guidelines. Clean editorial typography, no emojis. -->
    <div style="background-color: ${BRAND_COLOR}; border-radius: 12px; padding: 36px 24px; text-align: center; margin: 0 0 24px;">
      <p style="margin: 0 0 10px; font-size: 11px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; color: rgba(255,255,255,0.85);">
        Happy Birthday
      </p>
      <h1 style="margin: 0 0 8px; font-size: 28px; font-weight: 700; color: #ffffff; line-height: 1.2;">
        Happy Birthday, ${safeName}!
      </h1>
      <p style="margin: 0; font-size: 15px; color: rgba(255,255,255,0.9); line-height: 1.5;">
        From everyone at Dermaspace &mdash; with love.
      </p>
    </div>

    <p style="margin: 0 0 16px; font-size: 16px; color: #1c1e21; line-height: 1.6;">
      Hi ${safeName},
    </p>

    <p style="margin: 0 0 16px; font-size: 16px; color: #1c1e21; line-height: 1.6;">
      Today is <strong>your</strong> day &mdash; and we couldn&rsquo;t let it go by without saying something.
      Thank you for trusting us with your skin, your wellness, and the little
      moments of self-care that keep you glowing all year round.
    </p>

    <p style="margin: 0 0 24px; font-size: 16px; color: #1c1e21; line-height: 1.6;">
      May this new year bring you softer skin, brighter mornings, quieter evenings,
      and every tiny thing you&rsquo;ve been wishing for. You deserve it.
    </p>

    <!-- Soft gift-card-style block. Not a hard promo — a warm invitation. -->
    <div style="border: 1px solid #e5e5e5; border-radius: 12px; padding: 20px 24px; margin: 0 0 24px;">
      <p style="margin: 0 0 8px; font-size: 13px; font-weight: 600; color: ${BRAND_COLOR}; letter-spacing: 0.5px; text-transform: uppercase;">
        Your birthday treat
      </p>
      <p style="margin: 0 0 16px; font-size: 16px; color: #1c1e21; line-height: 1.6;">
        Come celebrate with us this month. Book any treatment and our team will
        have a little surprise waiting for you &mdash; or revisit your Glow Year recap anytime.
      </p>
      <table role="presentation" cellspacing="0" cellpadding="0">
        <tr>
          <td style="padding-right: 10px;">
            <a href="${bookingUrl}" style="display: inline-block; padding: 12px 22px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none; background-color: ${BRAND_COLOR}; border-radius: 6px;">
              Book your birthday visit
            </a>
          </td>
          <td>
            <a href="${recapUrl}" style="display: inline-block; padding: 11px 20px; font-size: 15px; font-weight: 600; color: ${BRAND_COLOR}; text-decoration: none; border: 1px solid ${BRAND_COLOR}; border-radius: 6px;">
              View your Glow Year
            </a>
          </td>
        </tr>
      </table>
    </div>

    <p style="margin: 0; font-size: 15px; color: #1c1e21; line-height: 1.6;">
      Wishing you the best year yet,<br>
      The Dermaspace family
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: `Happy Birthday, ${name}! A little something from Dermaspace`,
    html: getEmailTemplate(content, {
      preheader: `Happy Birthday, ${name}! Your Glow Year recap and birthday treat await at Dermaspace.`,
      eyebrow: 'Happy Birthday',
    }),
  })
}

export async function sendChristmasEmail(data: {
  email: string
  firstName: string
  year?: number
  userId?: string
  token?: string
}): Promise<boolean> {
  const name = data.firstName?.trim() || 'there'
  const year = data.year ?? new Date().getFullYear()
  let resolvedToken = data.token
  if (!resolvedToken && data.userId) {
    try {
      const { mintCelebrationToken } = await import('@/lib/celebration-tokens')
      resolvedToken = mintCelebrationToken({
        userId: data.userId,
        occasion: 'christmas',
      })
    } catch {
      resolvedToken = undefined
    }
  }
  const storyUrl = resolvedToken
    ? `${PUBLIC_ORIGIN}/christmas?token=${encodeURIComponent(resolvedToken)}`
    : `${PUBLIC_ORIGIN}/christmas`
  return sendEmail({
    to: data.email,
    subject: `Merry Christmas, ${name}! Your Holiday Glow story awaits`,
    html: renderChristmasEmail({ firstName: name, year, storyUrl }),
  })
}

/** Pure renderer: safe to preview without tokens, a database, or delivery. */
export function renderChristmasEmail(data: {
  firstName: string
  year: number
  storyUrl: string
}): string {
  const safeName = escapeHtml(data.firstName?.trim() || 'there')
  const content = `
    ${renderNewsletterFlyer('christmas')}
    <p style="margin:0 0 12px;font-size:13px;font-weight:600;color:${BRAND_COLOR};">Season&rsquo;s greetings &middot; ${escapeHtml(String(data.year))}</p>
    <h1 style="margin:0 0 20px;font-size:28px;line-height:1.25;font-weight:700;color:#1c1e21;">Merry Christmas, ${safeName}.</h1>
    <p style="margin:0 0 16px;font-size:16px;color:#4a4a4a;line-height:1.7;">A little stillness. A little warmth. A moment that&rsquo;s entirely yours.</p>
    <p style="margin:0 0 24px;font-size:16px;color:#4a4a4a;line-height:1.7;">As the year draws to a close, thank you for making space for yourself with us. From everyone at Dermaspace, we wish you a restful Christmas and a beautiful season ahead.</p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 24px;background-color:#f8f5fa;">
      <tr><td style="padding:24px;">
        <h2 style="margin:0 0 12px;font-size:18px;color:${BRAND_COLOR};font-weight:600;">Your Christmas Glow keepsake</h2>
        <p style="margin:0 0 20px;font-size:15px;color:#4a4a4a;line-height:1.7;">A holiday story to return to whenever you need a quiet moment.</p>
        <table role="presentation" cellspacing="0" cellpadding="0"><tr>
          <td bgcolor="${BRAND_COLOR}" style="background-color:${BRAND_COLOR};border-radius:8px;mso-padding-alt:14px 22px;">
            <a href="${escapeHtml(data.storyUrl)}" style="display:inline-block;padding:14px 22px;font-size:15px;font-weight:600;color:#ffffff;text-decoration:none;background-color:${BRAND_COLOR};border-radius:8px;">Open your holiday story</a>
          </td>
        </tr></table>
      </td></tr>
    </table>
    <p style="margin:0 0 12px;font-size:15px;color:#4a4a4a;line-height:1.7;">Make time for yourself: <a href="${PUBLIC_ORIGIN}/booking" style="color:${BRAND_COLOR};font-weight:600;">book a holiday visit</a>.</p>
    <p style="margin:0 0 24px;font-size:15px;color:#4a4a4a;line-height:1.7;">Share a moment of care with a <a href="${PUBLIC_ORIGIN}/gift-cards" style="color:${BRAND_COLOR};font-weight:600;">Dermaspace gift card</a>.</p>
    <p style="margin:0;font-size:15px;color:#4a4a4a;line-height:1.7;">Warmest Christmas wishes,<br /><strong style="color:${BRAND_COLOR};">The Dermaspace family</strong></p>
  `
  return getEmailTemplate(content, {
    preheader: `Merry Christmas, ${data.firstName?.trim() || 'there'}! A season to slow down with Dermaspace.`,
  })
}

/**
 * The year a New Year greeting is for, in Lagos time. A greeting sent in
 * December (New Year's Eve) is for the year about to start.
 */
export function newYearGreetingYear(now: Date = new Date()): number {
  const lagos = new Date(now.getTime() + 60 * 60 * 1000)
  return lagos.getUTCFullYear() + (lagos.getUTCMonth() === 11 ? 1 : 0)
}

/** Pure renderer: safe to preview without tokens, a database, or delivery. */
export function renderNewYearEmail(data: {
  firstName: string
  year: number
  wrapUrl: string
}): string {
  const name = data.firstName?.trim() || 'there'
  const safeName = escapeHtml(name)
  const targetYear = data.year
  const recapYear = targetYear - 1
  const bookingUrl = `${PUBLIC_ORIGIN}/booking`
  // The flyer artwork says 2027, so other years keep the plain banner.
  const greeting = targetYear === 2027
    ? `${renderNewsletterFlyer('new-year-2027')}
    <h1 style="margin:0 0 20px;font-size:28px;line-height:1.25;font-weight:700;color:#1c1e21;">Happy New Year, ${safeName}.</h1>`
    : `<div style="background-color: ${BRAND_COLOR}; border-radius: 12px; padding: 36px 24px; text-align: center; margin: 0 0 24px;">
      <p style="margin: 0 0 10px; font-size: 11px; font-weight: 700; letter-spacing: 2px; text-transform: uppercase; color: rgba(255,255,255,0.85);">
        Hello ${targetYear}
      </p>
      <h1 style="margin: 0 0 8px; font-size: 28px; font-weight: 700; color: #ffffff; line-height: 1.2;">
        Happy New Year, ${safeName}!
      </h1>
      <p style="margin: 0; font-size: 15px; color: rgba(255,255,255,0.9); line-height: 1.5;">
        Here is to your softest, healthiest skin in ${targetYear}.
      </p>
    </div>`

  const content = `
    ${greeting}

    <p style="margin: 0 0 16px; font-size: 16px; color: #1c1e21; line-height: 1.6;">
      Hi ${safeName},
    </p>

    <p style="margin: 0 0 16px; font-size: 16px; color: #1c1e21; line-height: 1.6;">
      Thank you for trusting Dermaspace throughout ${recapYear}. Your personalised Year in Review is ready whenever you want to look back at your milestones before stepping into ${targetYear}.
    </p>

    <div style="border: 1px solid #e5e5e5; border-radius: 12px; padding: 20px 24px; margin: 0 0 24px;">
      <p style="margin: 0 0 8px; font-size: 13px; font-weight: 600; color: ${BRAND_COLOR}; letter-spacing: 0.5px; text-transform: uppercase;">
        Your ${recapYear} Wrap &amp; ${targetYear} Reset
      </p>
      <p style="margin: 0 0 16px; font-size: 16px; color: #1c1e21; line-height: 1.6;">
        Open your ${targetYear} New Year Wrap or book your first restorative treatment of the year.
      </p>
      <table role="presentation" cellspacing="0" cellpadding="0">
        <tr>
          <td style="padding-right: 10px;">
            <a href="${escapeHtml(data.wrapUrl)}" style="display: inline-block; padding: 12px 22px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none; background-color: ${BRAND_COLOR}; border-radius: 6px;">
              Open ${targetYear} Wrap
            </a>
          </td>
          <td>
            <a href="${bookingUrl}" style="display: inline-block; padding: 11px 20px; font-size: 15px; font-weight: 600; color: ${BRAND_COLOR}; text-decoration: none; border: 1px solid ${BRAND_COLOR}; border-radius: 6px;">
              Book your ${targetYear} visit
            </a>
          </td>
        </tr>
      </table>
    </div>

    <p style="margin: 0; font-size: 15px; color: #1c1e21; line-height: 1.6;">
      Wishing you a luminous ${targetYear},<br>
      The Dermaspace family
    </p>
  `

  return getEmailTemplate(content, {
    preheader: `Happy New Year ${targetYear}, ${name}! Open your ${recapYear} Year in Review at Dermaspace.`,
    eyebrow: `Happy New Year ${targetYear}`,
  })
}

export async function sendNewYearEmail(data: {
  email: string
  firstName: string
  year?: number
  userId?: string
  token?: string
}): Promise<boolean> {
  const name = data.firstName?.trim() || 'there'
  const targetYear = data.year ?? newYearGreetingYear()
  let resolvedToken = data.token
  if (!resolvedToken && data.userId) {
    try {
      const { mintCelebrationToken } = await import('@/lib/celebration-tokens')
      resolvedToken = mintCelebrationToken({
        userId: data.userId,
        occasion: 'new-year',
      })
    } catch {
      resolvedToken = undefined
    }
  }
  const wrapUrl = resolvedToken
    ? `${PUBLIC_ORIGIN}/new-year?token=${encodeURIComponent(resolvedToken)}`
    : `${PUBLIC_ORIGIN}/new-year`

  return sendEmail({
    to: data.email,
    subject: `Happy New Year ${targetYear}, ${name}! Your Dermaspace Wrap awaits`,
    html: renderNewYearEmail({ firstName: name, year: targetYear, wrapUrl }),
  })
}

// ---------------------------------------------------------------------------
// Welcome email — fired the moment a brand-new user verifies their email
// (or, if verification is skipped, immediately after signup). This is
// distinct from sendNewsletterWelcome (which is the marketing opt-in
// confirmation). The intent here is account onboarding: tell the new
// member what they can do next inside the product.
// ---------------------------------------------------------------------------
export async function sendWelcomeEmail(data: {
  email: string
  firstName: string
}): Promise<boolean> {
  const bookingUrl = `${PUBLIC_ORIGIN}/booking`
  const dashboardUrl = `${PUBLIC_ORIGIN}/dashboard`
  const content = `
    <h1 style="margin: 0 0 16px; font-size: 24px; font-weight: 400; color: #1c1e21; line-height: 1.2;">
      Welcome to Dermaspace, ${data.firstName}.
    </h1>

    <p style="margin: 0 0 24px; font-size: 16px; color: #1c1e21; line-height: 1.6;">
      Your account is ready. We&apos;re thrilled to have you with us.
      Dermaspace is your home for considered skincare, calm wellness, and
      a team that genuinely cares about how you feel when you walk back
      out the door.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
      <tr>
        <td style="padding: 24px;">
          <h3 style="margin: 0 0 12px; font-size: 14px; font-weight: 600; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 1px;">
            What you can do now
          </h3>
          <ul style="margin: 0; padding: 0 0 0 20px; color: #1c1e21; font-size: 14px; line-height: 1.8;">
            <li>Book a treatment at our Victoria Island or Ikoyi spa</li>
            <li>Chat with Derma AI for personalised skincare guidance</li>
            <li>Track your bookings, vouchers and gift cards in one place</li>
            <li>Reach a real Dermaspace representative anytime via live chat</li>
          </ul>
        </td>
      </tr>
    </table>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="background-color: ${BRAND_COLOR}; border-radius: 6px;">
          <a href="${bookingUrl}" style="display: inline-block; padding: 12px 24px; font-size: 16px; font-weight: 600; color: #ffffff; text-decoration: none;">
            Book your first appointment
          </a>
        </td>
        <td style="width: 12px;"></td>
        <td style="border: 1px solid #e5e5e5; border-radius: 6px;">
          <a href="${dashboardUrl}" style="display: inline-block; padding: 12px 24px; font-size: 16px; font-weight: 600; color: #1c1e21; text-decoration: none;">
            Open dashboard
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 8px; font-size: 14px; color: #65676b; line-height: 1.6;">
      Questions? Email us at <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a> or message us through the live
      chat in the app — a real person will pick it up.
    </p>

    <p style="margin: 24px 0 0; font-size: 14px; color: #1c1e21; line-height: 1.5;">
      With care,<br>
      The Dermaspace family
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: `Welcome to Dermaspace, ${data.firstName}`,
    html: getEmailTemplate(content),
  })
}

// ---------------------------------------------------------------------------
// Live chat transcript — sent to the user (or guest) when they request a
// copy of their conversation, or automatically once a session closes.
// Ticket replies / follow-ups already have their own transcript-style
// emails (sendCustomerReplyAlert, sendStatusUpdateNotification); this
// is the live-chat equivalent.
// ---------------------------------------------------------------------------
export async function sendLiveChatTranscript(data: {
  email: string
  firstName: string
  sessionId: string
  staffName: string | null
  startedAt: string // human formatted
  endedAt: string | null // human formatted, null while still open
  messages: Array<{
    sender: 'user' | 'staff' | 'system'
    senderName: string | null
    body: string
    timestamp: string // human formatted, e.g. "12:34"
  }>
  resumeUrl?: string | null // signed link guests can use to come back
}): Promise<boolean> {
  // Render the message list as a table — Outlook hates floats / flex
  // and tables remain the safest bubble layout in HTML email.
  const bubbles = data.messages
    .map((m) => {
      if (m.sender === 'system') {
        return `
          <tr>
            <td style="padding: 6px 0; text-align: center;">
              <span style="display: inline-block; font-size: 11px; color: #65676b; background: #f0f2f5; padding: 4px 10px; border-radius: 999px;">
                ${escapeHtml(m.body)}
              </span>
            </td>
          </tr>`
      }
      const isStaff = m.sender === 'staff'
      const bg = isStaff ? '#f8f5fa' : '#7B2D8E'
      const fg = isStaff ? '#1c1e21' : '#ffffff'
      const align = isStaff ? 'left' : 'right'
      const label = isStaff
        ? m.senderName || 'Dermaspace'
        : 'You'
      return `
        <tr>
          <td style="padding: 6px 0; text-align: ${align};">
            <div style="display: inline-block; max-width: 78%; text-align: left;">
              <p style="margin: 0 0 4px; font-size: 11px; color: #65676b;">
                <strong style="color:#1c1e21;">${escapeHtml(label)}</strong>
                &nbsp;·&nbsp;${escapeHtml(m.timestamp)}
              </p>
              <div style="background:${bg}; color:${fg}; padding: 10px 14px; border-radius: 14px; font-size: 14px; line-height: 1.5; white-space: pre-wrap;">
                ${escapeHtml(m.body)}
              </div>
            </div>
          </td>
        </tr>`
    })
    .join('')

  const headerLine = data.staffName
    ? `Your conversation with ${data.staffName}`
    : `Your conversation with the Dermaspace front desk`

  const resumeBlock = data.resumeUrl
    ? `
      <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
        <tr>
          <td style="background-color: ${BRAND_COLOR}; border-radius: 6px;">
            <a href="${data.resumeUrl}" style="display: inline-block; padding: 12px 24px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none;">
              Continue this chat
            </a>
          </td>
        </tr>
      </table>
      <p style="margin: 0 0 24px; font-size: 13px; color: #65676b; line-height: 1.5;">
        To continue the conversation, use the button above or email <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a>.
      </p>`
    : `
      <p style="margin: 0 0 24px; font-size: 14px; color: #1c1e21; line-height: 1.6;">
        Need anything else? Start a live chat in Derma AI or email <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a> with your reference below.
      </p>`

  const content = `
    <h1 style="margin: 0 0 8px; font-size: 22px; font-weight: 600; color: #1c1e21; line-height: 1.2;">
      ${headerLine}
    </h1>
    <p style="margin: 0 0 20px; font-size: 13px; color: #65676b; line-height: 1.5;">
      Started ${escapeHtml(data.startedAt)}${data.endedAt ? ` · Ended ${escapeHtml(data.endedAt)}` : ''}
    </p>

    <p style="margin: 0 0 16px; font-size: 15px; color: #1c1e21; line-height: 1.6;">
      Hi ${escapeHtml(data.firstName)}, here&apos;s a copy of the conversation
      you had with our team. Keep this for your records.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #ffffff; border: 1px solid #e5e5e5; border-radius: 12px;">
      <tr>
        <td style="padding: 16px 20px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            ${bubbles || '<tr><td style="padding: 12px 0; text-align: center; color: #65676b; font-size: 13px;">No messages were exchanged.</td></tr>'}
          </table>
        </td>
      </tr>
    </table>

    ${resumeBlock}

    <p style="margin: 0; font-size: 12px; color: #65676b; line-height: 1.5;">
      Reference: ${escapeHtml(data.sessionId)}
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: `Your Dermaspace Support Chat Transcript`,
    sender: 'support',
    html: getEmailTemplate(content, { sender: 'support' }),
  })
}

// ---------------------------------------------------------------------------
// Ticket transcript — sent on demand when the user clicks "Email me the
// full conversation" from a ticket detail page. Mirrors the live-chat
// transcript: a chronological list of messages plus a CTA back to the
// ticket so the customer can keep the thread going.
// ---------------------------------------------------------------------------
export async function sendTicketTranscript(data: {
  email: string
  firstName: string
  ticketId: string
  subject: string
  status: string
  createdAt: string
  messages: Array<{
    sender: 'user' | 'staff' | 'system'
    senderName: string | null
    body: string
    timestamp: string
  }>
}): Promise<boolean> {
  const ticketUrl = `${PUBLIC_ORIGIN}/dashboard/tickets/${encodeURIComponent(data.ticketId)}`

  const bubbles = data.messages
    .map((m) => {
      if (m.sender === 'system') {
        return `
          <tr>
            <td style="padding: 6px 0; text-align: center;">
              <span style="display: inline-block; font-size: 11px; color: #65676b; background: #f0f2f5; padding: 4px 10px; border-radius: 999px;">
                ${escapeHtml(m.body)}
              </span>
            </td>
          </tr>`
      }
      const isStaff = m.sender === 'staff'
      const bg = isStaff ? '#f8f5fa' : '#7B2D8E'
      const fg = isStaff ? '#1c1e21' : '#ffffff'
      const align = isStaff ? 'left' : 'right'
      const label = isStaff
        ? m.senderName || 'Dermaspace Support'
        : 'You'
      return `
        <tr>
          <td style="padding: 6px 0; text-align: ${align};">
            <div style="display: inline-block; max-width: 78%; text-align: left;">
              <p style="margin: 0 0 4px; font-size: 11px; color: #65676b;">
                <strong style="color:#1c1e21;">${escapeHtml(label)}</strong>
                &nbsp;·&nbsp;${escapeHtml(m.timestamp)}
              </p>
              <div style="background:${bg}; color:${fg}; padding: 10px 14px; border-radius: 14px; font-size: 14px; line-height: 1.5; white-space: pre-wrap;">
                ${escapeHtml(m.body)}
              </div>
            </div>
          </td>
        </tr>`
    })
    .join('')

  const content = `
    <h1 style="margin: 0 0 8px; font-size: 22px; font-weight: 600; color: #1c1e21; line-height: 1.2;">
      Ticket transcript
    </h1>
    <p style="margin: 0 0 20px; font-size: 13px; color: #65676b; line-height: 1.5;">
      ${escapeHtml(data.ticketId)} · ${escapeHtml(data.subject)} · Status: ${escapeHtml(data.status)} · Opened ${escapeHtml(data.createdAt)}
    </p>

    <p style="margin: 0 0 16px; font-size: 15px; color: #1c1e21; line-height: 1.6;">
      Hi ${escapeHtml(data.firstName)}, here is the full conversation on
      your support ticket. Keep this email for your records, or click the
      button below to continue the thread on the dashboard.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #ffffff; border: 1px solid #e5e5e5; border-radius: 12px;">
      <tr>
        <td style="padding: 16px 20px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            ${bubbles}
          </table>
        </td>
      </tr>
    </table>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 16px;">
      <tr>
        <td style="background-color: ${BRAND_COLOR}; border-radius: 6px;">
          <a href="${ticketUrl}" style="display: inline-block; padding: 12px 24px; font-size: 15px; font-weight: 600; color: #ffffff; text-decoration: none;">
            Open this ticket
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 13px; color: #65676b; line-height: 1.5;">
      To add a follow-up to ticket <strong>${escapeHtml(data.ticketId)}</strong>, open it in your Dermaspace dashboard using the button above.
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: `Transcript for ticket ${data.ticketId} - Dermaspace Support`,
    sender: 'support',
    html: getEmailTemplate(content, {
      preheader: `A copy of your full conversation on ticket ${data.ticketId}.`,
      eyebrow: 'Ticket transcript',
      sender: 'support',
      heroImage: `${PUBLIC_ORIGIN}/emails/hero-message.jpg`,
      heroAlt: 'Illustrated chat bubbles representing a support conversation',
    }),
  })
}

// ---------------------------------------------------------------------------
// Ticket RESOLVED → review-request email
// ---------------------------------------------------------------------------
// Sent the moment an admin marks a ticket `resolved`. Mirrors the
// post-resolution CSAT note Apple Support, Stripe, Linear, and Intercom
// drop into the customer's inbox: friendly headline, illustrated hero,
// inline 5-star strip (each star is its own tappable link that deep-links
// into the in-app review prompt with the rating pre-filled), short copy,
// and a primary "Leave a review" CTA. Critically, the email NEVER tries
// to capture the rating itself — clicking a star just opens the dashboard
// page, where the existing review component handles validation, edit,
// hover-headlines, and the optional comment. That keeps a single source
// of truth for the data and means the email looks delightful even when
// the customer's mail client strips form-style POST links.
export async function sendTicketResolvedReview(data: {
  email: string
  firstName: string
  ticketId: string
  subject: string
  resolverName?: string | null
}): Promise<boolean> {
  const ticketUrl = `${PUBLIC_ORIGIN}/dashboard/support/${encodeURIComponent(
    data.ticketId,
  )}`
  // Each star deep-links to the in-app review form with `?rating=N` so
  // the customer's first tap *is* their rating — the page just needs to
  // pre-select that value when it mounts. No data is stored from the
  // email click itself; the actual upsert still goes through the
  // authenticated /api/tickets/[ticketId]/review POST.
  const starLink = (n: number) =>
    `${ticketUrl}?rating=${n}#review`

  // Inline SVG stars render in every modern client (Gmail, Apple Mail,
  // Outlook 2019+, mobile clients) and let us keep the brand purple
  // without depending on a remote image. Filled = brand, empty = pale
  // lavender outline so the row reads as "tap to rate" instead of a
  // pre-decided score.
  const filledStar = `
    <svg width="34" height="34" viewBox="0 0 24 24" fill="#7B2D8E" xmlns="http://www.w3.org/2000/svg" style="display:block;">
      <path d="M12 2.5l2.95 6.18 6.8.86-5.02 4.7 1.32 6.74L12 17.77l-6.05 3.21 1.32-6.74L2.25 9.54l6.8-.86L12 2.5z" />
    </svg>`
  const emptyStar = `
    <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#7B2D8E" stroke-width="1.6" xmlns="http://www.w3.org/2000/svg" style="display:block; opacity:0.45;">
      <path d="M12 2.5l2.95 6.18 6.8.86-5.02 4.7 1.32 6.74L12 17.77l-6.05 3.21 1.32-6.74L2.25 9.54l6.8-.86L12 2.5z" />
    </svg>`

  // Five tappable star cells. Each is its own anchor so big-inbox
  // clients (Gmail web, Apple Mail) hit-test on the star itself, not
  // the empty space around the row.
  const starRow = [1, 2, 3, 4, 5]
    .map(
      (n) => `
        <td align="center" style="padding: 0 6px;">
          <a href="${starLink(n)}" style="text-decoration:none;" aria-label="${n} star${n === 1 ? '' : 's'}">
            ${emptyStar}
          </a>
        </td>`,
    )
    .join('')

  const resolverLine = data.resolverName
    ? `${escapeHtml(data.resolverName)} on the Dermaspace team marked this ticket as resolved.`
    : 'Our team has marked this ticket as resolved.'

  const content = `
    <h1 style="margin: 0 0 12px; font-size: 22px; line-height: 1.25; font-weight: 700; color: #111827; letter-spacing: -0.01em;">
      How did we do, ${escapeHtml(data.firstName)}?
    </h1>
    <p style="margin: 0 0 20px; font-size: 15px; line-height: 1.6; color: #374151;">
      ${resolverLine} If everything's sorted, a quick rating helps us learn what's working.
      If it's not, tap any star to reopen the conversation.
    </p>

    <!-- Ticket reference card. Mirrors the ticket-id pill on the
         in-app thread so this email feels like part of the same
         object, not a separate notification. -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 20px;">
      <tr>
        <td style="padding: 14px 16px; background-color: #FAF6FB; border: 1px solid #EFE5F4; border-radius: 12px;">
          <p style="margin: 0 0 4px; font-size: 11px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: #7B2D8E;">
            Ticket ${escapeHtml(data.ticketId)}
          </p>
          <p style="margin: 0; font-size: 15px; font-weight: 600; color: #111827; line-height: 1.4;">
            ${escapeHtml(data.subject || 'Your support ticket')}
          </p>
        </td>
      </tr>
    </table>

    <!-- Star strip. Padded generously so it reads as a deliberate
         widget rather than a row of icons crammed against the copy. -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 4px 0 14px;">
      <tr>
        <td align="center" style="padding: 18px 12px; background-color: #ffffff; border: 1px solid #EFE5F4; border-radius: 14px;">
          <p style="margin: 0 0 12px; font-size: 12px; font-weight: 600; letter-spacing: 0.1em; text-transform: uppercase; color: #6b7280;">
            Rate this resolution
          </p>
          <table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin: 0 auto;">
            <tr>
              ${starRow}
            </tr>
          </table>
          <p style="margin: 12px 0 0; font-size: 12px; color: #9ca3af;">
            Tap a star to leave a review · 1 = needs work · 5 = excellent
          </p>
        </td>
      </tr>
    </table>

    <!-- Primary CTA. Routes to the inline review form on the dashboard
         where the customer can also leave an optional comment. -->
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 6px 0 18px;">
      <tr>
        <td style="background-color: #7B2D8E; border-radius: 10px;">
          <a href="${ticketUrl}#review" style="display: inline-block; padding: 13px 26px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; line-height: 1;">
            Leave a review
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 6px; font-size: 13px; line-height: 1.6; color: #6b7280;">
      Not sorted yet? Open ticket
      <strong style="color:#111827;">${escapeHtml(data.ticketId)}</strong> in your Dermaspace dashboard or email <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a>.
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: `How did we do? Rate ticket ${data.ticketId} - Dermaspace Support`,
    sender: 'support',
    html: getEmailTemplate(content, {
      preheader: `Your ticket ${data.ticketId} is resolved. Tap a star to let us know how we did.`,
      eyebrow: 'Ticket resolved',
      sender: 'support',
      heroImage: `${PUBLIC_ORIGIN}/emails/hero-resolved.jpg`,
      heroAlt: 'Illustrated support docket with a purple checkmark',
    }),
  })
}

/**
 * Ticket / support request status change email.
 * Uses the exact same Dermaspace `getEmailTemplate` shell, `#FAF6FB` ticket
 * reference card, and status transition pill styling used across all
 * transactional Dermaspace emails.
 */
export async function sendTicketStatusUpdateEmail(data: {
  email: string
  firstName: string
  target: 'ticket' | 'complaint'
  ticketId?: string | null
  subject: string
  oldStatus?: string | null
  newStatus: 'open' | 'in_progress' | 'resolved' | 'closed'
  updatedByName?: string | null
}): Promise<boolean> {
  const { getTicketStatusEmailMeta } = await import('./ticket-status-email')
  const meta = getTicketStatusEmailMeta(data.newStatus, data.target)

  const refLabel = data.ticketId ? `Ticket ${data.ticketId}` : ''
  const ticketUrl = data.ticketId
    ? `${PUBLIC_ORIGIN}/dashboard/support/${encodeURIComponent(data.ticketId)}`
    : `${PUBLIC_ORIGIN}/contact`

  const oldStatusLabel = data.oldStatus
    ? data.oldStatus.replace(/_/g, ' ')
    : null

  const actorLine = data.updatedByName
    ? `${escapeHtml(data.updatedByName)} on the Dermaspace care team updated the status of your ${data.target === 'ticket' ? 'support ticket' : 'support request'}.`
    : meta.intro

  const content = `
    <h1 style="margin: 0 0 12px; font-size: 22px; line-height: 1.25; font-weight: 700; color: #111827; letter-spacing: -0.01em;">
      ${escapeHtml(meta.heading)}
    </h1>
    <p style="margin: 0 0 20px; font-size: 15px; line-height: 1.6; color: #374151;">
      Hi ${escapeHtml(data.firstName)},<br><br>
      ${actorLine}${data.updatedByName ? ` ${escapeHtml(meta.intro)}` : ''}
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 20px;">
      <tr>
        <td style="padding: 16px; background-color: #FAF6FB; border: 1px solid #EFE5F4; border-radius: 12px;">
          <p style="margin: 0 0 4px; font-size: 11px; font-weight: 600; letter-spacing: 0.12em; text-transform: uppercase; color: #7B2D8E;">
            ${escapeHtml(data.ticketId ? `Ticket ${data.ticketId}` : 'Support request')}
          </p>
          <p style="margin: 0 0 12px; font-size: 15px; font-weight: 600; color: #111827; line-height: 1.4;">
            ${escapeHtml(data.subject || 'Your support request')}
          </p>
          <div>
            ${
              oldStatusLabel
                ? `<span style="display: inline-block; padding: 4px 12px; background-color: #f3f4f6; color: #6b7280; border-radius: 20px; font-size: 12px; text-transform: capitalize; text-decoration: line-through; vertical-align: middle;">
                    ${escapeHtml(oldStatusLabel)}
                  </span>
                  <span style="display: inline-block; padding: 0 6px; font-size: 14px; color: #9ca3af; vertical-align: middle;">&rarr;</span>`
                : ''
            }
            <span style="display: inline-block; padding: 6px 14px; background-color: ${meta.badgeBg}; color: ${meta.badgeText}; border-radius: 20px; font-size: 12px; font-weight: 600; text-transform: capitalize; vertical-align: middle;">
              ${escapeHtml(meta.statusLabel)}
            </span>
          </div>
        </td>
      </tr>
    </table>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 6px 0 18px;">
      <tr>
        <td style="background-color: #7B2D8E; border-radius: 10px;">
          <a href="${ticketUrl}" style="display: inline-block; padding: 13px 26px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; line-height: 1;">
            ${escapeHtml(meta.ctaLabel)}
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #6b7280;">
      Need to add anything else? Open your support thread using the button above${
        data.ticketId
          ? ` for <strong style="color:#111827;">${escapeHtml(data.ticketId)}</strong>`
          : ''
      } or contact <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a>.
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: meta.subjectLine(refLabel),
    sender: 'support',
    html: getEmailTemplate(content, {
      preheader: `${meta.heading} — Status: ${meta.statusLabel}.`,
      eyebrow: meta.eyebrow,
      sender: 'support',
    }),
  })
}

// ---------------------------------------------------------------------------
// Booking RECEIPT email
// ---------------------------------------------------------------------------
// `sendBookingConfirmation` is the lightweight "we got your booking" note.
// `sendBookingReceipt` is the proper itemised receipt — sent the moment a
// booking flips to paid + confirmed, both for the wallet path and for the
// Paystack webhook. The on-page receipt at `/booking/[reference]` and the
// downloadable PDF use the same data shape, so the customer's inbox copy,
// the page they revisit, and the printed PDF all line up visually.
//
// Design decisions
// ----------------
//   * Hero band in the soft brand tint with the Dermaspace wordmark and a
//     RECEIPT pill on the right — mirrors the PDF letterhead so the email
//     feels like an extension of the receipt, not a different document.
//   * Itemised treatments table with the price right-aligned (the way
//     real receipts are read).
//   * Total card uses the brand purple as a solid fill. We avoid emoji
//     "celebration" glyphs (some of which render as boxes in older mail
//     clients) and rely on type weight + colour for the hierarchy.
//   * A "View receipt" button links back to the booking page so the
//     customer can re-download the PDF or share with a partner.
// ---------------------------------------------------------------------------
export async function sendBookingReceipt(data: {
  email: string
  customerName: string
  bookingReference: string
  appointmentDate: string // human-readable, e.g. "Saturday, 14 June 2025"
  appointmentTime: string // "15:00"
  locationName: string
  totalDurationMinutes: number
  services: Array<{
    treatmentName: string
    categoryName: string
    duration: number
    priceKobo: number
  }>
  subtotalKobo: number
  discountKobo: number
  voucherCode: string | null
  totalKobo: number
  paymentMethod: 'wallet' | 'paystack' | null
  paymentReference: string | null
}): Promise<boolean> {
  const firstName = (data.customerName || '').split(' ')[0] || 'there'
  const issued = new Date().toLocaleDateString('en-NG', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
  const receiptUrl = `${PUBLIC_ORIGIN}/booking/${encodeURIComponent(data.bookingReference)}`

  const itemsHtml = data.services
    .map(
      (s, i) => `
        <tr style="background-color: ${i % 2 === 1 ? '#fbfaff' : '#ffffff'};">
          <td style="padding: 14px 16px; border-bottom: 1px solid #f0eef5;">
            <div style="font-size: 14px; font-weight: 600; color: #18181b;">${escapeHtml(
              s.treatmentName,
            )}</div>
            <div style="font-size: 12px; color: #787a82; margin-top: 2px;">
              ${escapeHtml(s.categoryName)} &middot; ${s.duration} min
            </div>
          </td>
          <td style="padding: 14px 16px; border-bottom: 1px solid #f0eef5; text-align: right; font-size: 14px; font-weight: 600; color: #18181b; white-space: nowrap;">
            ${fmtNairaForEmail(s.priceKobo)}
          </td>
        </tr>`,
    )
    .join('')

  const breakdownHtml =
    data.discountKobo > 0
      ? `
        <tr>
          <td style="padding: 6px 0; font-size: 13px; color: #787a82;">Subtotal</td>
          <td style="padding: 6px 0; font-size: 13px; color: #4a4a4a; text-align: right;">${fmtNairaForEmail(
            data.subtotalKobo,
          )}</td>
        </tr>
        <tr>
          <td style="padding: 6px 0; font-size: 13px; color: ${BRAND_COLOR};">Voucher${
            data.voucherCode ? ` &middot; ${escapeHtml(data.voucherCode)}` : ''
          }</td>
          <td style="padding: 6px 0; font-size: 13px; color: ${BRAND_COLOR}; text-align: right;">- ${fmtNairaForEmail(
            data.discountKobo,
          )}</td>
        </tr>`
      : ''

  const paymentMetaHtml = (() => {
    const lines: string[] = []
    if (data.paymentMethod) {
      lines.push(`Paid via ${escapeHtml(data.paymentMethod)}`)
    }
    if (data.paymentReference) {
      lines.push(
        `Ref <span style="font-family: 'Courier New', monospace;">${escapeHtml(
          data.paymentReference,
        )}</span>`,
      )
    }
    if (!lines.length) return ''
    return `
      <p style="margin: 12px 0 0; font-size: 12px; color: rgba(255,255,255,0.85); text-align: right;">
        ${lines.join(' &middot; ')}
      </p>`
  })()

  const content = `
    <!-- Hero band -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f3e9f8; border-radius: 16px; margin: 0 0 24px;">
      <tr>
        <td style="padding: 22px 24px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
              <td style="vertical-align: middle;">
                <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; font-size: 22px; font-weight: 700; color: ${BRAND_COLOR}; letter-spacing: -0.4px;">Dermaspace</div>
                <div style="font-size: 11px; color: #787a82; margin-top: 2px; letter-spacing: 0.5px;">ESTHETIC &amp; WELLNESS CENTRE</div>
              </td>
              <td style="vertical-align: middle; text-align: right;">
                <div style="display: inline-block; background-color: ${BRAND_COLOR}; color: #ffffff; font-size: 11px; font-weight: 700; letter-spacing: 1.2px; padding: 7px 16px; border-radius: 999px;">RECEIPT</div>
                <div style="font-size: 11px; color: #787a82; margin-top: 8px;">Issued ${issued}</div>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- Salute -->
    <h2 style="margin: 0 0 8px; font-size: 22px; font-weight: 600; color: #18181b; letter-spacing: -0.3px;">
      Hi ${escapeHtml(firstName)}, you&rsquo;re booked.
    </h2>
    <p style="margin: 0 0 24px; font-size: 14px; color: #4a4a4a; line-height: 1.6;">
      Here&rsquo;s the receipt for your appointment. Save it for your records or share it with whoever&rsquo;s coming with you.
    </p>

    <!-- Reference / status -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="vertical-align: top;">
          <div style="font-size: 10px; font-weight: 600; color: #787a82; letter-spacing: 1.4px;">BOOKING REFERENCE</div>
          <div style="font-family: 'Courier New', monospace; font-size: 16px; font-weight: 700; color: ${BRAND_COLOR}; margin-top: 4px;">
            ${escapeHtml(data.bookingReference)}
          </div>
        </td>
        <td style="vertical-align: top; text-align: right;">
          <div style="font-size: 10px; font-weight: 600; color: #787a82; letter-spacing: 1.4px;">STATUS</div>
          <div style="display: inline-block; background-color: #f3e8f7; color: ${BRAND_COLOR}; font-size: 12px; font-weight: 700; padding: 4px 12px; border-radius: 999px; margin-top: 4px;">Confirmed</div>
        </td>
      </tr>
    </table>

    <!-- Appointment details -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border: 1px solid #ececf2; border-radius: 12px; margin: 0 0 24px;">
      <tr>
        <td style="padding: 18px 20px; border-bottom: 1px solid #f0eef5;">
          <div style="font-size: 10px; font-weight: 600; color: #787a82; letter-spacing: 1.4px;">DATE</div>
          <div style="font-size: 14px; font-weight: 600; color: #18181b; margin-top: 4px;">${escapeHtml(
            data.appointmentDate,
          )}</div>
        </td>
        <td style="padding: 18px 20px; border-bottom: 1px solid #f0eef5; border-left: 1px solid #f0eef5;">
          <div style="font-size: 10px; font-weight: 600; color: #787a82; letter-spacing: 1.4px;">TIME</div>
          <div style="font-size: 14px; font-weight: 600; color: #18181b; margin-top: 4px;">${escapeHtml(
            data.appointmentTime,
          )}</div>
        </td>
      </tr>
      <tr>
        <td style="padding: 18px 20px;">
          <div style="font-size: 10px; font-weight: 600; color: #787a82; letter-spacing: 1.4px;">LOCATION</div>
          <div style="font-size: 14px; font-weight: 600; color: #18181b; margin-top: 4px;">${escapeHtml(
            data.locationName,
          )}</div>
        </td>
        <td style="padding: 18px 20px; border-left: 1px solid #f0eef5;">
          <div style="font-size: 10px; font-weight: 600; color: #787a82; letter-spacing: 1.4px;">DURATION</div>
          <div style="font-size: 14px; font-weight: 600; color: #18181b; margin-top: 4px;">${data.totalDurationMinutes} minutes</div>
        </td>
      </tr>
    </table>

    <!-- Treatments -->
    <div style="margin: 0 0 8px;">
      <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
        <tr>
          <td style="font-size: 11px; font-weight: 700; color: ${BRAND_COLOR}; letter-spacing: 1.4px;">TREATMENTS</td>
          <td style="font-size: 11px; color: #787a82; text-align: right;">
            ${data.services.length} ${data.services.length === 1 ? 'item' : 'items'}
          </td>
        </tr>
      </table>
    </div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border: 1px solid #ececf2; border-radius: 12px; overflow: hidden; margin: 0 0 16px;">
      ${itemsHtml}
    </table>

    ${
      breakdownHtml
        ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 8px;">${breakdownHtml}</table>`
        : ''
    }

    <!-- Total card -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: ${BRAND_COLOR}; border-radius: 14px; margin: 0 0 24px;">
      <tr>
        <td style="padding: 20px 22px;">
          <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
            <tr>
              <td style="vertical-align: middle;">
                <div style="font-size: 11px; font-weight: 700; color: rgba(255,255,255,0.8); letter-spacing: 1.4px;">TOTAL PAID</div>
                <div style="font-size: 28px; font-weight: 700; color: #ffffff; margin-top: 6px; letter-spacing: -0.5px;">${fmtNairaForEmail(
                  data.totalKobo,
                )}</div>
              </td>
              <td style="vertical-align: middle; text-align: right;">
                ${paymentMetaHtml}
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <!-- CTA -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 28px;">
      <tr>
        <td align="center">
          <a href="${receiptUrl}" style="display: inline-block; background-color: ${BRAND_COLOR}; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 13px 28px; border-radius: 10px;">
            View receipt &amp; download PDF
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 12px; color: #787a82; line-height: 1.6; text-align: center;">
      Need to reschedule? Email <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a> or message us at least 24 hours before your slot.<br>
      We can&rsquo;t wait to host you at Dermaspace.
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: `Receipt for booking ${data.bookingReference} \u00B7 Dermaspace Bookings`,
    sender: 'bookings',
    html: getEmailTemplate(content, { sender: 'bookings' }),
  })
}

/**
 * Booking-cancellation email.
 *
 * Sent the moment a booking is cancelled (customer self-service or
 * staff action). Confirms the cancellation, restates the appointment
 * that was cancelled, and — when there's a refund — tells the customer
 * how it's being returned:
 *   • wallet  → already credited back to their Dermaspace wallet
 *   • paystack→ being reviewed by the team and returned to their card
 * Best-effort send; callers wrap this in try/catch.
 */
export async function sendBookingCancellation(data: {
  email: string
  customerName: string
  bookingReference: string
  appointmentDate: string // human-readable, e.g. "Saturday, 14 June 2025"
  appointmentTime: string // "15:00"
  locationName: string
  reason?: string | null
  refundKobo?: number
  paymentMethod?: 'wallet' | 'paystack' | null
}): Promise<boolean> {
  if (!data.email) return false

  const firstName = (data.customerName || '').split(' ')[0] || 'there'
  const bookUrl = `${PUBLIC_ORIGIN}/booking`

  const refundKobo = data.refundKobo ?? 0
  const refundHtml =
    refundKobo > 0
      ? `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px; border: 1px solid #e6d4ec;">
          <tr>
            <td style="padding: 16px 20px;">
              <p style="margin: 0 0 4px; font-size: 12px; font-weight: 600; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 1px;">Refund</p>
              <p style="margin: 0 0 6px; font-size: 18px; font-weight: 700; color: ${BRAND_COLOR};">${fmtNairaForEmail(
                refundKobo,
              )}</p>
              <p style="margin: 0; font-size: 13px; color: #4a4a4a; line-height: 1.6;">
                ${
                  data.paymentMethod === 'wallet'
                    ? 'This has been credited back to your Dermaspace wallet and is available to use right away.'
                    : 'Your refund is being processed by our team and will be returned to your original payment method. This can take a few business days.'
                }
              </p>
            </td>
          </tr>
        </table>`
      : ''

  const reasonHtml = data.reason
    ? `
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
          <tr>
            <td style="padding: 16px 20px;">
              <p style="margin: 0 0 4px; font-size: 12px; font-weight: 600; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 1px;">Reason</p>
              <p style="margin: 0; font-size: 14px; color: #4a4a4a; line-height: 1.6;">${escapeHtml(
                data.reason,
              )}</p>
            </td>
          </tr>
        </table>`
    : ''

  const content = `
    <h2 style="margin: 0 0 8px; font-size: 22px; font-weight: 600; color: #18181b; letter-spacing: -0.3px;">
      Hi ${escapeHtml(firstName)}, your booking is cancelled.
    </h2>
    <p style="margin: 0 0 24px; font-size: 14px; color: #4a4a4a; line-height: 1.6;">
      We&rsquo;ve cancelled the appointment below. We&rsquo;re sorry we won&rsquo;t be seeing you this time &mdash; you&rsquo;re always welcome to book again whenever you&rsquo;re ready.
    </p>

    <!-- Reference / status -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px;">
      <tr>
        <td style="vertical-align: top;">
          <div style="font-size: 10px; font-weight: 600; color: #787a82; letter-spacing: 1.4px;">BOOKING REFERENCE</div>
          <div style="font-family: 'Courier New', monospace; font-size: 16px; font-weight: 700; color: ${BRAND_COLOR}; margin-top: 4px;">
            ${escapeHtml(data.bookingReference)}
          </div>
        </td>
        <td style="vertical-align: top; text-align: right;">
          <div style="font-size: 10px; font-weight: 600; color: #787a82; letter-spacing: 1.4px;">STATUS</div>
          <div style="display: inline-block; background-color: #fee2e2; color: #b91c1c; font-size: 12px; font-weight: 700; padding: 4px 12px; border-radius: 999px; margin-top: 4px;">Cancelled</div>
        </td>
      </tr>
    </table>

    <!-- Appointment details -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #faf6fc; border-radius: 12px; border: 1px solid #e8d8ee;">
      <tr>
        <td style="padding: 20px;">
          <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666; width: 110px;">Date:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${escapeHtml(
                data.appointmentDate,
              )}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Time:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${escapeHtml(
                data.appointmentTime,
              )}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-size: 14px; color: #666;">Location:</td>
              <td style="padding: 8px 0; font-size: 14px; color: #1a1a1a; font-weight: 500;">${escapeHtml(
                data.locationName,
              )}</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    ${refundHtml}
    ${reasonHtml}

    <!-- CTA -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 28px;">
      <tr>
        <td align="center">
          <a href="${bookUrl}" style="display: inline-block; background-color: ${BRAND_COLOR}; color: #ffffff; text-decoration: none; font-size: 14px; font-weight: 600; padding: 13px 28px; border-radius: 10px;">
            Book a new appointment
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 12px; color: #787a82; line-height: 1.6; text-align: center;">
      Didn&rsquo;t request this? Email us at <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a> and we&rsquo;ll look into it right away.
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: `Booking ${data.bookingReference} cancelled \u00B7 Dermaspace Bookings`,
    sender: 'bookings',
    html: getEmailTemplate(content, { sender: 'bookings' }),
  })
}

/**
 * Notify the requester that an admin approval request was reviewed.
 * Best-effort send; callers wrap this in try/catch.
 */
export async function sendApprovalDecisionNotification(data: {
  email: string
  firstName: string
  actionLabel: string
  decision: 'approved' | 'rejected'
  reviewNote?: string
}): Promise<boolean> {
  if (!data.email) return false

  const isApproved = data.decision === 'approved'
  const headline = isApproved ? 'Request approved' : 'Request rejected'
  const accentColor = isApproved ? '#166534' : '#b91c1c'
  const accentBg = isApproved ? '#dcfce7' : '#fee2e2'

  const content = `
    <h2 style="margin: 0 0 16px; font-size: 24px; font-weight: 600; color: #1a1a1a;">${headline}</h2>
    <p style="margin: 0 0 16px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${data.firstName || 'there'},<br><br>
      Your admin approval request has been <strong style="color: ${accentColor};">${data.decision}</strong>.
    </p>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: ${accentBg}; border-radius: 12px;">
      <tr>
        <td style="padding: 16px 20px;">
          <p style="margin: 0 0 4px; font-size: 12px; font-weight: 600; color: ${accentColor}; text-transform: uppercase; letter-spacing: 1px;">Action</p>
          <p style="margin: 0; font-size: 15px; color: #1a1a1a;">${data.actionLabel}</p>
        </td>
      </tr>
    </table>
    ${
      data.reviewNote
        ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 24px; background-color: #f8f5fa; border-radius: 12px;">
            <tr>
              <td style="padding: 16px 20px;">
                <p style="margin: 0 0 4px; font-size: 12px; font-weight: 600; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 1px;">Reviewer note</p>
                <p style="margin: 0; font-size: 14px; color: #4a4a4a; line-height: 1.6;">${data.reviewNote}</p>
              </td>
            </tr>
          </table>`
        : ''
    }
    <p style="margin: 0; font-size: 13px; color: #888;">
      You can view the full history in the admin approvals dashboard.
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: `${headline} \u00B7 ${data.actionLabel}`,
    sender: 'team',
    html: getEmailTemplate(content, { sender: 'team' }),
  })
}

/**
 * Booking-completion email.
 *
 * Sent the moment a staff member (or admin) marks a booking as
 * `completed` — i.e. the customer has finished their visit at the
 * spa. Doubles as a thank-you note and a soft prompt to leave a
 * review. We deliberately avoid an itemised receipt here (the paid
 * receipt was already sent at confirmation time) so the email reads
 * like a personal sign-off rather than another invoice.
 */
export async function sendBookingCompletedEmail(data: {
  email: string
  customerName: string
  bookingReference: string
  appointmentDate: string
  appointmentTime: string
  locationName: string
}): Promise<boolean> {
  if (!data.email) return false
  const firstName = (data.customerName || '').split(' ')[0] || 'there'
  const reviewUrl = `${PUBLIC_ORIGIN}/booking/${encodeURIComponent(
    data.bookingReference,
  )}#review`
  const dashboardUrl = `${PUBLIC_ORIGIN}/dashboard/bookings`

  const content = `
    <h1 style="margin: 0 0 12px; font-size: 22px; line-height: 1.3; font-weight: 700; color: #111827; letter-spacing: -0.01em;">
      Thank you for choosing Dermaspace, ${escapeHtml(firstName)}.
    </h1>
    <p style="margin: 0 0 18px; font-size: 15px; line-height: 1.6; color: #374151;">
      Your visit on
      <strong style="color:#111827;">${escapeHtml(data.appointmentDate)}</strong>
      at
      <strong style="color:#111827;">${escapeHtml(data.appointmentTime)}</strong>
      ${data.locationName ? `(${escapeHtml(data.locationName)})` : ''} is now
      complete. We hope every step felt calm, considered, and looked-after.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 22px;">
      <tr>
        <td style="padding: 16px 18px; background-color: #FAF6FB; border: 1px solid #EFE5F4; border-radius: 14px;">
          <p style="margin: 0 0 4px; font-size: 11px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; color: ${BRAND_COLOR};">
            Booking ${escapeHtml(data.bookingReference)}
          </p>
          <p style="margin: 0; font-size: 14px; color: #374151; line-height: 1.5;">
            Marked as completed by our team. A copy of this stays in your
            account for whenever you need it.
          </p>
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 14px; font-size: 15px; line-height: 1.6; color: #374151;">
      If you have a moment, we&rsquo;d love to hear how we did. Your honest
      feedback shapes the experience for the next person who walks in.
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 4px 0 18px;">
      <tr>
        <td style="background-color: ${BRAND_COLOR}; border-radius: 10px;">
          <a href="${reviewUrl}" style="display: inline-block; padding: 13px 26px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; line-height: 1;">
            Leave a review
          </a>
        </td>
        <td style="width: 10px;"></td>
        <td style="border: 1px solid #EFE5F4; border-radius: 10px;">
          <a href="${dashboardUrl}" style="display: inline-block; padding: 12px 22px; font-size: 14px; font-weight: 600; color: ${BRAND_COLOR}; text-decoration: none; line-height: 1;">
            View bookings
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 13px; line-height: 1.6; color: #6b7280;">
      With care,<br/>
      The Dermaspace team
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: `Thank you for visiting Dermaspace \u00B7 ${data.bookingReference}`,
    sender: 'bookings',
    html: getEmailTemplate(content, {
      preheader: `Your booking ${data.bookingReference} is complete. We hope you loved your visit.`,
      eyebrow: 'Visit completed',
      sender: 'bookings',
    }),
  })
}

// Gift card delivery directly to the recipient (uses untouched getEmailTemplate shell)
export interface GiftCardToRecipientEmailData {
  recipientEmail: string
  recipientName: string
  senderName: string
  amount: number
  occasion?: string | null
  designId?: string | null
  designName?: string | null
  fontName?: string | null
  personalMessage?: string | null
  /** Order reference. Shown only when there is no code, for the team to look up. */
  giftCardRef?: string | null
  /** Signed DSGC code reception checks. Only this email carries it. */
  verificationCode?: string | null
  /** Image source for the QR (cid:… when sent). No QR without it. */
  qrImageSrc?: string | null
}

/** Content id of the QR image attached inline to the recipient email. */
export const GIFT_CARD_QR_CID = 'gift-card-qr@dermaspaceng'

/** Where the emailed QR leads: the existing reception check for this code. */
export function giftCardRecipientVerificationUrl(code: string): string {
  return buildGiftCardVerificationUrl(PUBLIC_ORIGIN, code)
}

function renderGiftCardCodeBlock(code: string, qrImageSrc?: string | null): string {
  const safeCode = escapeHtml(code)
  const qr = qrImageSrc
    ? `<img src="${escapeHtml(qrImageSrc)}" alt="QR code for ${safeCode}" width="152" height="152" style="display: block; margin: 16px auto 0; width: 152px; height: 152px; border: 0; outline: none; font-size: 12px; color: #666;" />`
    : ''
  return `
    <!-- Gift card code: live text first, so it works with images blocked -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 22px; background-color: #ffffff; border: 1px solid #ece5f0; border-radius: 12px;">
      <tr>
        <td align="center" style="padding: 20px 18px; text-align: center;">
          <p style="margin: 0; font-size: 12px; font-weight: 700; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 0.8px;">Your gift card code</p>
          <p style="margin: 10px 0 0; font-family: 'Courier New', Courier, monospace; font-size: 20px; font-weight: 700; letter-spacing: 1px; color: #1a1a1a; word-break: break-all;">${safeCode}</p>
          ${qr}
          <p style="margin: 14px 0 0; font-size: 13px; color: #666; line-height: 1.5;">Show this code${qr ? ' or QR code' : ''} at reception. Anyone with it can use your gift card, so keep it to yourself.</p>
        </td>
      </tr>
    </table>`
}

export function buildGiftCardToRecipientEmailHtml(data: GiftCardToRecipientEmailData): string {
  const design = findGiftCardDesignById(data.designId || data.designName)
  const occasionMeta = getGiftCardOccasionMeta(data.occasion)
  const safeRecipient = escapeHtml(data.recipientName || 'Valued Guest')
  const safeSender = escapeHtml(data.senderName || 'Someone Special')
  const safeEdition = escapeHtml(occasionMeta.editionLabel)
  const safeOccasion = escapeHtml(data.occasion || 'Special Occasion')
  const safeDesignName = escapeHtml(data.designName || design.name)
  const safeFontName = escapeHtml(data.fontName || 'Elegant')
  const code = data.verificationCode?.trim() || ''
  // Without a code the order reference helps the team find the card; with
  // one, the code is the only thing to show.
  const safeRef = !code && data.giftCardRef ? escapeHtml(data.giftCardRef) : ''
  const safeMessage = data.personalMessage ? escapeHtml(data.personalMessage) : ''
  const formattedAmount = formatGiftCardEmailAmount(data.amount)
  // The preheader is escaped as plain text, so it takes the sign itself.
  const plainAmount = `\u20A6${Math.round(Number(data.amount) || 0).toLocaleString('en-NG')}`
  const bookUrl = `${PUBLIC_ORIGIN}/book`

  const card = renderGiftCardEmailCard({
    variant: 'recipient',
    design,
    amount: data.amount,
    recipientName: data.recipientName || 'Valued Guest',
    senderName: data.senderName || 'Someone Special',
    occasion: data.occasion,
    font: data.fontName,
    origin: PUBLIC_ORIGIN,
  })

  const content = `
    <h2 style="margin: 0 0 12px; font-size: 24px; font-weight: 700; color: #1a1a1a; line-height: 1.25;">
      You&rsquo;ve received a Dermaspace Gift Card
    </h2>
    <p style="margin: 0 0 22px; font-size: 15px; color: #4a4a4a; line-height: 1.6;">
      Hi ${safeRecipient},<br><br>
      <strong style="color: #1a1a1a;">${safeSender}</strong> sent you a Dermaspace Esthetic &amp; Wellness gift card${data.occasion ? ` for <strong style="color: #1a1a1a;">${safeOccasion}</strong>` : ''}.
    </p>

    ${card}

    ${code ? renderGiftCardCodeBlock(code, data.qrImageSrc) : ''}

    ${safeMessage ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 22px; background-color: #faf7fc; border-radius: 12px; border-left: 3px solid ${BRAND_COLOR};">
      <tr>
        <td style="padding: 16px 18px;">
          <p style="margin: 0 0 6px; font-size: 11px; font-weight: 700; letter-spacing: 1px; text-transform: uppercase; color: ${BRAND_COLOR};">Personal Message</p>
          <p style="margin: 0; font-family: Georgia, serif; font-size: 15px; color: #374151; font-style: italic; line-height: 1.55;">&ldquo;${safeMessage}&rdquo;</p>
        </td>
      </tr>
    </table>
    ` : ''}

    <!-- Card Details -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 22px; background-color: #f8f5fa; border-radius: 12px; border: 1px solid #ece5f0;">
      <tr>
        <td style="padding: 18px 20px;">
          <h3 style="margin: 0 0 12px; font-size: 12px; font-weight: 700; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 0.8px;">Gift Card Details</h3>
          <table role="presentation" cellspacing="0" cellpadding="0" width="100%">
            <tr>
              <td style="padding: 6px 0; font-size: 13px; color: #666; width: 130px;">Value:</td>
              <td style="padding: 6px 0; font-size: 14px; color: ${BRAND_COLOR}; font-weight: 700;">${formattedAmount}</td>
            </tr>
            ${safeRef ? `<tr>
              <td style="padding: 6px 0; font-size: 13px; color: #666;">Order Reference:</td>
              <td style="padding: 6px 0; font-size: 13px; color: #1a1a1a; font-family: monospace; font-weight: 600;">${safeRef}</td>
            </tr>` : ''}
            <tr>
              <td style="padding: 6px 0; font-size: 13px; color: #666;">Occasion:</td>
              <td style="padding: 6px 0; font-size: 13px; color: #1a1a1a;">${safeOccasion} (${safeEdition})</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; font-size: 13px; color: #666;">Card Style:</td>
              <td style="padding: 6px 0; font-size: 13px; color: #1a1a1a;">${safeDesignName} &middot; ${safeFontName} font</td>
            </tr>
            <tr>
              <td style="padding: 6px 0; font-size: 13px; color: #666;">Validity:</td>
              <td style="padding: 6px 0; font-size: 13px; color: #1a1a1a;">Both Lagos branches &middot; Never expires</td>
            </tr>
          </table>
        </td>
      </tr>
    </table>

    <h3 style="margin: 0 0 10px; font-size: 15px; font-weight: 600; color: #1a1a1a;">How to Redeem</h3>
    <p style="margin: 0 0 18px; font-size: 14px; color: #4a4a4a; line-height: 1.6;">
      Book your preferred facial, massage, or wellness ritual online or visit us at Victoria Island (237B Muri Okunola St) or Ikoyi (9 Agbeke Rotinwa Cl). ${code
        ? `At reception, show your gift card code (<strong style="font-family: monospace;">${escapeHtml(code)}</strong>)${data.qrImageSrc ? ' or the QR code above' : ''}.`
        : 'At reception, give your name and this email address and our team will find your gift card.'}
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 20px;">
      <tr>
        <td style="background-color: ${BRAND_COLOR}; border-radius: 10px;">
          <a href="${bookUrl}" style="display: inline-block; padding: 13px 28px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; line-height: 1;">
            Book Your Treatment
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 13px; color: #888;">
      Questions? Contact us at <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a> or call 09013134945 / 09061836625.
    </p>
  `

  return getEmailTemplate(content, {
    preheader: `${data.senderName || 'Someone special'} gifted you ${plainAmount} to enjoy at Dermaspace.`,
    eyebrow: 'Your gift card',
    sender: 'general',
  })
}

/**
 * Everything the recipient email sends: one address, the code as text and,
 * when it can be drawn, the QR as an inline (cid) attachment. The QR is
 * never a hosted image, so the code is not reachable by URL.
 */
export async function prepareGiftCardToRecipientEmail(
  data: GiftCardToRecipientEmailData,
): Promise<{ to: string; subject: string; html: string; attachments: EmailAttachment[] } | null> {
  if (!data.recipientEmail || !data.recipientEmail.includes('@')) {
    return null
  }
  const code = data.verificationCode?.trim() || null
  const attachments: EmailAttachment[] = []
  if (code) {
    try {
      const png = await QRCode.toBuffer(giftCardRecipientVerificationUrl(code), {
        type: 'png',
        errorCorrectionLevel: 'M',
        margin: 2,
        width: 456,
        color: { dark: '#1A1A1A', light: '#FFFFFF' },
      })
      attachments.push({ filename: 'gift-card-qr.png', content: png, contentType: 'image/png', cid: GIFT_CARD_QR_CID })
    } catch (err) {
      console.error('[sendGiftCardToRecipient] QR image skipped:', err instanceof Error ? err.message : 'unknown error')
    }
  }
  return {
    to: data.recipientEmail,
    subject: `${data.senderName || 'Someone special'} sent you a Dermaspace Gift Card`,
    html: buildGiftCardToRecipientEmailHtml({
      ...data,
      verificationCode: code,
      qrImageSrc: attachments.length ? `cid:${GIFT_CARD_QR_CID}` : null,
    }),
    attachments,
  }
}

export async function sendGiftCardToRecipient(data: GiftCardToRecipientEmailData): Promise<boolean> {
  const email = await prepareGiftCardToRecipientEmail(data)
  if (!email) return false
  return sendEmail({ ...email, sender: 'general' })
}

/**
 * Direct message sent to a customer from an admin or staff member using
 * Dermaspace's flat, full-bleed transactional shell (no gradients/shadows).
 */
export async function sendDirectUserEmail(data: {
  email: string
  recipientName: string
  subject: string
  message: string
  senderName?: string | null
  senderRole?: 'admin' | 'staff'
}): Promise<boolean> {
  const safeName = escapeHtml(data.recipientName?.trim() || 'there')
  const safeSubject = escapeHtml(data.subject.trim())
  const safeSender = escapeHtml(data.senderName?.trim() || 'Dermaspace Care Team')
  const roleLabel = data.senderRole === 'staff' ? 'Dermaspace Specialist' : 'Dermaspace Team'

  const paragraphs = data.message
    .trim()
    .split(/\n{2,}/)
    .map((block) => block.trim())
    .filter(Boolean)
    .map(
      (block) =>
        `<p style="margin: 0 0 14px; font-size: 15px; color: #1c1e21; line-height: 1.65;">${escapeHtml(block).replace(/\n/g, '<br />')}</p>`,
    )
    .join('')

  const content = `
    <h1 class="ds-h1" style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #1c1e21; line-height: 1.3;">
      ${safeSubject}
    </h1>

    <p style="margin: 0 0 16px; font-size: 15px; color: #1c1e21; line-height: 1.6;">
      Hi ${safeName},
    </p>

    <div style="margin: 0 0 20px;">
      ${paragraphs}
    </div>

    <div style="border-top: 1px solid #ece5f0; padding-top: 16px; margin-top: 20px;">
      <p style="margin: 0; font-size: 14px; font-weight: 600; color: #1c1e21;">
        ${safeSender}
      </p>
      <p style="margin: 2px 0 0; font-size: 13px; color: #666;">
        ${roleLabel} &middot; Dermaspace Esthetic &amp; Wellness Centre
      </p>
    </div>
  `

  const cleanPreheader = data.message.trim().replace(/\s+/g, ' ').slice(0, 120)

  return sendEmail({
    to: data.email,
    subject: data.subject.trim(),
    sender: 'support',
    html: getEmailTemplate(content, {
      preheader: cleanPreheader,
      sender: 'support',
    }),
  })
}

/**
 * Pure HTML builder for client vs. staff suspension notifications.
 * Uses the exact Dermaspace flat transactional shell with distinct copy,
 * sender titles ("Dermaspace Team Security" vs "Dermaspace Security"),
 * and unified appeal portal links (/appeal) with automatic role detection.
 */
export function buildAccountSuspendedEmailHtml(data: {
  firstName?: string | null
  role?: 'user' | 'staff' | 'admin' | string | null
  reason?: string | null
  appealUrl: string
}): {
  subject: string
  html: string
  sender: EmailSenderCategory
} {
  const safeName = escapeHtml(data.firstName?.trim() || 'there')
  const isTeamMember = data.role === 'staff' || data.role === 'admin'
  const sender: EmailSenderCategory = isTeamMember ? 'team_security' : 'security'
  const safeReason = data.reason?.trim() ? escapeHtml(data.reason.trim()) : null
  const safeAppealUrl = escapeHtml(data.appealUrl)

  const content = isTeamMember
    ? `
    <h1 class="ds-h1" style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #1c1e21; line-height: 1.3;">
      Your Dermaspace staff access has been suspended
    </h1>

    <p style="margin: 0 0 16px; font-size: 15px; color: #1c1e21; line-height: 1.6;">
      Hi ${safeName},
    </p>

    <p style="margin: 0 0 18px; font-size: 15px; color: #4a4a4a; line-height: 1.65;">
      Your access to the Dermaspace Staff &amp; Admin Workspace has been temporarily suspended, and all active work sessions on your account have been signed out immediately.
    </p>

    ${
      safeReason
        ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 20px; background-color: #FAF6FB; border-radius: 12px; border: 1px solid #ece5f0;">
      <tr>
        <td style="padding: 16px 18px;">
          <p style="margin: 0 0 6px; font-size: 11px; font-weight: 700; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 0.8px;">Administrative Note</p>
          <p style="margin: 0; font-size: 14px; color: #1c1e21; line-height: 1.55;">${safeReason}</p>
        </td>
      </tr>
    </table>
    `
        : ''
    }

    <p style="margin: 0 0 20px; font-size: 14px; color: #4a4a4a; line-height: 1.6;">
      If you believe this was done in error or you have resolved the matter with your manager, submit an internal staff appeal below for Dermaspace Leadership &amp; Security to review.
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 20px;">
      <tr>
        <td style="background-color: ${BRAND_COLOR}; border-radius: 10px;">
          <a href="${safeAppealUrl}" style="display: inline-block; padding: 13px 28px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; line-height: 1;">
            Submit Staff Appeal
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 12px; font-size: 12px; color: #666; line-height: 1.55; word-break: break-all;">
      Or copy and paste your appeal link into your browser:<br />
      <a href="${safeAppealUrl}" style="color: ${BRAND_COLOR}; text-decoration: underline;">${safeAppealUrl}</a>
    </p>

    <p style="margin: 0; font-size: 13px; color: #6b7280; line-height: 1.55;">
      Submit your appeal using the portal above or reach Dermaspace management directly.
    </p>
  `
    : `
    <h1 class="ds-h1" style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #1c1e21; line-height: 1.3;">
      Your Dermaspace account has been suspended
    </h1>

    <p style="margin: 0 0 16px; font-size: 15px; color: #1c1e21; line-height: 1.6;">
      Hi ${safeName},
    </p>

    <p style="margin: 0 0 18px; font-size: 15px; color: #4a4a4a; line-height: 1.65;">
      Your Dermaspace client account has been temporarily suspended, and active sessions have been signed out. Your bookings, wallet balance, and appointment history remain safely preserved.
    </p>

    ${
      safeReason
        ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 20px; background-color: #FAF6FB; border-radius: 12px; border: 1px solid #ece5f0;">
      <tr>
        <td style="padding: 16px 18px;">
          <p style="margin: 0 0 6px; font-size: 11px; font-weight: 700; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 0.8px;">Suspension Note</p>
          <p style="margin: 0; font-size: 14px; color: #1c1e21; line-height: 1.55;">${safeReason}</p>
        </td>
      </tr>
    </table>
    `
        : ''
    }

    <p style="margin: 0 0 20px; font-size: 14px; color: #4a4a4a; line-height: 1.6;">
      If you believe this happened by mistake or would like our Care &amp; Security team to review your account for reinstatement, submit a client appeal below.
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 20px;">
      <tr>
        <td style="background-color: ${BRAND_COLOR}; border-radius: 10px;">
          <a href="${safeAppealUrl}" style="display: inline-block; padding: 13px 28px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; line-height: 1;">
            Submit Account Appeal
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 12px; font-size: 12px; color: #666; line-height: 1.55; word-break: break-all;">
      Or copy and paste this link into your browser:<br />
      <a href="${safeAppealUrl}" style="color: ${BRAND_COLOR}; text-decoration: underline;">${safeAppealUrl}</a>
    </p>

    <p style="margin: 0; font-size: 13px; color: #6b7280; line-height: 1.55;">
      Use the appeal portal above or email <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a> for general assistance.
    </p>
  `

  const subject = isTeamMember
    ? 'Action Required: Your Dermaspace Staff Access Has Been Suspended'
    : 'Your Dermaspace Account Has Been Suspended'

  return {
    subject,
    sender,
    html: getEmailTemplate(content, {
      preheader: isTeamMember
        ? 'Your Dermaspace staff workspace access is paused. Submit an internal staff appeal for review.'
        : 'Your Dermaspace client account is paused. Submit an account appeal if you believe this was an error.',
      eyebrow: isTeamMember ? 'Staff security notice' : 'Account security notice',
      sender,
    }),
  }
}

/**
 * Sent immediately when a client or staff/admin account is suspended.
 * Uses the existing Dermaspace transactional email shell untouched and
 * includes a signed one-click appeal CTA button.
 */
export async function sendAccountSuspendedEmail(data: {
  email: string
  firstName?: string | null
  role?: 'user' | 'staff' | 'admin' | string | null
  reason?: string | null
  appealUrl: string
}): Promise<boolean> {
  const { subject, html, sender } = buildAccountSuspendedEmailHtml(data)
  return sendEmail({
    to: data.email,
    subject,
    sender,
    html,
  })
}

/**
 * Confirmation email sent to the user or staff member right after
 * they file a suspension appeal.
 */
export async function sendAppealReceivedEmail(data: {
  email: string
  firstName?: string | null
  appealId: string
  role?: 'user' | 'staff' | 'admin' | string | null
}): Promise<boolean> {
  const safeName = escapeHtml(data.firstName?.trim() || 'there')
  const safeId = escapeHtml(data.appealId)
  const isTeamMember = data.role === 'staff' || data.role === 'admin'
  const sender: EmailSenderCategory = isTeamMember ? 'team_security' : 'security'

  const content = `
    <h1 class="ds-h1" style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #1c1e21; line-height: 1.3;">
      ${isTeamMember ? 'We received your staff appeal' : 'We received your account appeal'}
    </h1>

    <p style="margin: 0 0 16px; font-size: 15px; color: #1c1e21; line-height: 1.6;">
      Hi ${safeName},
    </p>

    <p style="margin: 0 0 18px; font-size: 15px; color: #4a4a4a; line-height: 1.65;">
      ${
        isTeamMember
          ? 'Your staff access reinstatement appeal has been logged and routed to Dermaspace Leadership &amp; Security for review. You will receive an automated email once a decision is made.'
          : 'Thank you for reaching out. Our Care &amp; Security team has received your account reinstatement appeal and will review it carefully. You will receive an automated email once a decision is made.'
      }
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 20px; background-color: #FAF6FB; border-radius: 12px; border: 1px solid #ece5f0;">
      <tr>
        <td style="padding: 16px 18px;">
          <p style="margin: 0 0 4px; font-size: 11px; font-weight: 700; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 0.8px;">${isTeamMember ? 'Staff Appeal Reference' : 'Appeal Reference'}</p>
          <p style="margin: 0; font-size: 14px; color: #1c1e21; font-family: monospace; font-weight: 600;">${safeId}</p>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 13px; color: #6b7280; line-height: 1.55;">
      Keep reference <strong>${safeId}</strong> handy for your records.
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: isTeamMember
      ? `We received your Dermaspace staff appeal (${data.appealId})`
      : `We received your Dermaspace account appeal (${data.appealId})`,
    sender,
    html: getEmailTemplate(content, {
      preheader: isTeamMember
        ? `Staff appeal ${data.appealId} is queued for Dermaspace Leadership review.`
        : `Appeal ${data.appealId} is under review by our team.`,
      eyebrow: isTeamMember ? 'Staff appeal received' : 'Appeal received',
      sender,
    }),
  })
}

/**
 * Sent when an admin approves or declines a suspension appeal.
 */
export async function sendAppealDecisionEmail(data: {
  email: string
  firstName?: string | null
  role?: 'user' | 'staff' | 'admin' | string | null
  decision: 'approved' | 'rejected'
  reviewNote?: string | null
}): Promise<boolean> {
  const safeName = escapeHtml(data.firstName?.trim() || 'there')
  const isTeamMember = data.role === 'staff' || data.role === 'admin'
  const sender: EmailSenderCategory = isTeamMember ? 'team_security' : 'security'
  const approved = data.decision === 'approved'
  const safeNote = data.reviewNote?.trim() ? escapeHtml(data.reviewNote.trim()) : null
  const signInUrl = `${PUBLIC_ORIGIN}/signin`

  const content = `
    <h1 class="ds-h1" style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #1c1e21; line-height: 1.3;">
      ${
        approved
          ? isTeamMember
            ? 'Your staff access has been reinstated'
            : 'Your account has been reinstated'
          : isTeamMember
            ? 'Update on your staff access appeal'
            : 'Update on your account appeal'
      }
    </h1>

    <p style="margin: 0 0 16px; font-size: 15px; color: #1c1e21; line-height: 1.6;">
      Hi ${safeName},
    </p>

    <p style="margin: 0 0 18px; font-size: 15px; color: #4a4a4a; line-height: 1.65;">
      ${
        approved
          ? isTeamMember
            ? 'Following our review of your staff appeal, your Dermaspace team account is now active again. You can sign back in to your workspace immediately.'
            : 'Following our review of your appeal, your Dermaspace account has been reinstated. You can sign back in right away.'
          : isTeamMember
            ? 'After reviewing your staff appeal, Dermaspace Leadership is unable to reinstate your team access at this time.'
            : 'After reviewing your appeal, we are unable to reinstate your account at this time.'
      }
    </p>

    ${
      safeNote
        ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 20px; background-color: #FAF6FB; border-radius: 12px; border: 1px solid #ece5f0;">
      <tr>
        <td style="padding: 16px 18px;">
          <p style="margin: 0 0 6px; font-size: 11px; font-weight: 700; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 0.8px;">Reviewer Note</p>
          <p style="margin: 0; font-size: 14px; color: #1c1e21; line-height: 1.55;">${safeNote}</p>
        </td>
      </tr>
    </table>
    `
        : ''
    }

    ${
      approved
        ? `
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 20px;">
      <tr>
        <td style="background-color: ${BRAND_COLOR}; border-radius: 10px;">
          <a href="${signInUrl}" style="display: inline-block; padding: 13px 28px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; line-height: 1;">
            ${isTeamMember ? 'Sign In to Staff Workspace' : 'Sign In to Dermaspace'}
          </a>
        </td>
      </tr>
    </table>
    `
        : ''
    }

    <p style="margin: 0; font-size: 13px; color: #6b7280; line-height: 1.55;">
      ${
        isTeamMember
          ? 'For further questions, contact your Dermaspace administrator.'
          : `For assistance, email <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a>.`
      }
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: approved
      ? isTeamMember
        ? 'Your Dermaspace staff access has been reinstated'
        : 'Your Dermaspace account has been reinstated'
      : isTeamMember
        ? 'Update on your Dermaspace staff access appeal'
        : 'Update on your Dermaspace account appeal',
    sender,
    html: getEmailTemplate(content, {
      preheader: approved
        ? isTeamMember
          ? 'Your staff appeal was approved — you can sign back in to the workspace now.'
          : 'Your appeal was approved — you can sign back into Dermaspace now.'
        : 'A decision has been reached regarding your Dermaspace appeal.',
      eyebrow: approved
        ? isTeamMember
          ? 'Staff access reinstated'
          : 'Account reinstated'
        : isTeamMember
          ? 'Staff appeal decision'
          : 'Appeal decision',
      sender,
    }),
  })
}

/**
 * Sent when an admin manually reinstates a suspended client or staff account.
 */
export async function sendAccountReinstatedEmail(data: {
  email: string
  firstName?: string | null
  role?: 'user' | 'staff' | 'admin' | string | null
  reason?: string | null
}): Promise<boolean> {
  const safeName = escapeHtml(data.firstName?.trim() || 'there')
  const isTeamMember = data.role === 'staff' || data.role === 'admin'
  const sender: EmailSenderCategory = isTeamMember ? 'team_security' : 'security'
  const signInUrl = `${PUBLIC_ORIGIN}/signin`
  const cleanedReason =
    typeof data.reason === 'string'
      ? data.reason
          .replace(/\r\n?/g, '\n')
          .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
          .trim()
          .slice(0, 500)
      : ''
  const safeNote = cleanedReason
    ? escapeHtml(cleanedReason).replace(/\n/g, '<br />')
    : null

  const content = `
    <h1 class="ds-h1" style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #1c1e21; line-height: 1.3;">
      ${isTeamMember ? 'Your staff access is active again' : 'Your account is active again'}
    </h1>

    <p style="margin: 0 0 16px; font-size: 15px; color: #1c1e21; line-height: 1.6;">
      Hi ${safeName},
    </p>

    <p style="margin: 0 0 20px; font-size: 15px; color: #4a4a4a; line-height: 1.65;">
      ${
        isTeamMember
          ? 'Your Dermaspace staff account has been reactivated by an administrator. You can sign back in to the team console anytime.'
          : 'Your Dermaspace account has been reactivated by our team. You can sign back in anytime.'
      }
    </p>

    ${
      safeNote
        ? `
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 20px; background-color: #FAF6FB; border-radius: 12px; border: 1px solid #ece5f0;">
      <tr>
        <td style="padding: 16px 18px;">
          <p style="margin: 0 0 6px; font-size: 11px; font-weight: 700; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 0.8px;">Note from Dermaspace</p>
          <p style="margin: 0; font-size: 14px; color: #1c1e21; line-height: 1.55;">${safeNote}</p>
        </td>
      </tr>
    </table>
    `
        : ''
    }

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 20px;">
      <tr>
        <td style="background-color: ${BRAND_COLOR}; border-radius: 10px;">
          <a href="${signInUrl}" style="display: inline-block; padding: 13px 28px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; line-height: 1;">
            ${isTeamMember ? 'Sign In to Staff Workspace' : 'Sign In to Dermaspace'}
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 13px; color: #6b7280; line-height: 1.55;">
      ${
        isTeamMember
          ? 'Reach your Dermaspace administrator if you have questions about your access.'
          : `If you need assistance, email <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a>.`
      }
    </p>
  `

  return sendEmail({
    to: data.email,
    subject: isTeamMember
      ? 'Your Dermaspace staff access has been reactivated'
      : 'Your Dermaspace account has been reactivated',
    sender,
    html: getEmailTemplate(content, {
      preheader: isTeamMember
        ? 'Your Dermaspace staff workspace access is active again — sign in anytime.'
        : 'Your Dermaspace account is active again — sign in anytime.',
      eyebrow: isTeamMember ? 'Staff access reactivated' : 'Account reactivated',
      sender,
    }),
  })
}

/**
 * Builds the HTML for the staff/admin promotion notification using the
 * exact existing Dermaspace transactional email shell untouched.
 */
export function buildStaffPromotedEmailHtml(data: {
  firstName?: string | null
  newRole: 'staff' | 'admin'
  previousRole?: string | null
  promotedByName?: string | null
}): { subject: string; html: string } {
  const safeName = escapeHtml(data.firstName?.trim() || 'there')
  const isAdmin = data.newRole === 'admin'
  const roleLabel = isAdmin ? 'Admin' : 'Staff'
  const safePromoter = data.promotedByName?.trim()
    ? escapeHtml(data.promotedByName.trim())
    : null
  const dashboardPath = isAdmin ? '/admin' : '/staff'
  const signInUrl = `${PUBLIC_ORIGIN}/signin?next=${encodeURIComponent(dashboardPath)}`
  const wasRegularUser = !data.previousRole || data.previousRole === 'user'

  const heading = isAdmin
    ? 'You have been promoted to Admin'
    : 'Welcome to the Dermaspace team'

  const introCopy = isAdmin
    ? wasRegularUser
      ? 'Your Dermaspace account has been upgraded to an Administrator role. You now have access to the Admin and Staff workspaces to manage operations, bookings, live support, and team settings.'
      : 'Your Dermaspace team account has been promoted to Administrator. You now have access to the full Admin dashboard in addition to the Staff workspace.'
    : 'Congratulations! Your Dermaspace account has been promoted to Staff. You now have access to the Staff Console to assist clients, respond to live chats, and manage assigned requests.'

  const roleDescription = isAdmin
    ? 'Administrator — Full access to the Admin dashboard, client requests, live chat oversight, and team management.'
    : 'Staff — Access to the Staff workspace, customer live chat queue, bookings, and assigned support requests.'

  const content = `
    <h1 class="ds-h1" style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #1c1e21; line-height: 1.3;">
      ${heading}
    </h1>

    <p style="margin: 0 0 16px; font-size: 15px; color: #1c1e21; line-height: 1.6;">
      Hi ${safeName},
    </p>

    <p style="margin: 0 0 18px; font-size: 15px; color: #4a4a4a; line-height: 1.65;">
      ${introCopy}
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 20px; background-color: #FAF6FB; border-radius: 12px; border: 1px solid #ece5f0;">
      <tr>
        <td style="padding: 16px 18px;">
          <p style="margin: 0 0 6px; font-size: 11px; font-weight: 700; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 0.8px;">Your New Role</p>
          <p style="margin: 0; font-size: 14px; color: #1c1e21; line-height: 1.55;">${roleDescription}</p>
          ${
            safePromoter
              ? `<p style="margin: 10px 0 0; font-size: 12px; color: #666;">Updated by ${safePromoter}</p>`
              : ''
          }
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 20px; font-size: 14px; color: #4a4a4a; line-height: 1.6;">
      For security, your previous sessions have been refreshed. Sign back in below to activate your ${roleLabel.toLowerCase()} workspace.
    </p>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 20px;">
      <tr>
        <td style="background-color: ${BRAND_COLOR}; border-radius: 10px;">
          <a href="${escapeHtml(signInUrl)}" style="display: inline-block; padding: 13px 28px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; line-height: 1;">
            Sign In to ${roleLabel} Workspace
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 13px; color: #6b7280; line-height: 1.55;">
      Reach your Dermaspace administrator or email <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a> if you have questions about your access.
    </p>
  `

  const subject = isAdmin
    ? 'You have been promoted to Admin at Dermaspace'
    : 'You have been promoted to Staff at Dermaspace'

  return {
    subject,
    html: getEmailTemplate(content, {
      preheader: isAdmin
        ? 'Your Dermaspace account now has Admin access. Sign in to open the dashboard.'
        : 'Welcome to the Dermaspace team! Sign in to open your Staff workspace.',
      eyebrow: isAdmin ? 'Team role update' : 'Welcome to the team',
      sender: 'team',
    }),
  }
}

/**
 * Sent immediately when an admin promotes a user to staff (or promotes
 * a user/staff member to admin).
 */
export async function sendStaffPromotedEmail(data: {
  email: string
  firstName?: string | null
  newRole: 'staff' | 'admin'
  previousRole?: string | null
  promotedByName?: string | null
}): Promise<boolean> {
  const { subject, html } = buildStaffPromotedEmailHtml(data)
  return sendEmail({
    to: data.email,
    subject,
    sender: 'team',
    html,
  })
}

export interface LiveChatTranscriptEmailMessage {
  senderRole: 'user' | 'staff' | 'system'
  senderName?: string | null
  body: string
  createdAt: string
}

/**
 * Pure HTML builder for live chat conversation transcripts sent to the
 * customer (logged-in or guest) after a live chat ends. Uses the exact
 * existing Dermaspace `getEmailTemplate` shell and `#7B2D8E` palette.
 */
export function buildLiveChatTranscriptEmailHtml(data: {
  firstName?: string | null
  supportCode: string
  topic?: string | null
  startedAt?: string | null
  closedAt?: string | null
  representatives?: string[]
  messages: LiveChatTranscriptEmailMessage[]
}): { subject: string; html: string } {
  const safeName = escapeHtml((data.firstName || '').trim() || 'there')
  const safeCode = escapeHtml(data.supportCode.trim() || 'DS-LC')
  const safeTopic = data.topic ? escapeHtml(data.topic.trim()) : ''

  const formatTime = (iso?: string | null) => {
    if (!iso) return ''
    try {
      return new Date(iso).toLocaleTimeString('en-NG', {
        hour: 'numeric',
        minute: '2-digit',
        timeZone: 'Africa/Lagos',
      })
    } catch {
      return ''
    }
  }

  const formatDate = (iso?: string | null) => {
    if (!iso) return ''
    try {
      return new Date(iso).toLocaleDateString('en-NG', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        timeZone: 'Africa/Lagos',
      })
    } catch {
      return ''
    }
  }

  const uniqueReps = Array.from(
    new Set(
      (data.representatives || [])
        .map((r) => r.trim())
        .filter(Boolean),
    ),
  )

  const sessionDate = formatDate(data.closedAt || data.startedAt || data.messages[0]?.createdAt)

  const rowsHtml = data.messages
    .map((m) => {
      const time = escapeHtml(formatTime(m.createdAt))
      const bodyHtml = escapeHtml(m.body).replace(/\n/g, '<br>')

      if (m.senderRole === 'system') {
        return `
          <tr>
            <td style="padding: 6px 0; text-align: center;">
              <span style="display: inline-block; padding: 5px 12px; background-color: #f8f5fa; border: 1px solid #ece5f0; border-radius: 16px; font-size: 12px; color: #7B2D8E;">
                ${bodyHtml}${time ? ` &middot; ${time}` : ''}
              </span>
            </td>
          </tr>
        `
      }

      if (m.senderRole === 'staff') {
        const repLabel = escapeHtml((m.senderName || '').trim() || 'Dermaspace Customer Care')
        return `
          <tr>
            <td style="padding: 6px 0;">
              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #ffffff; border: 1px solid #ece5f0; border-radius: 12px;">
                <tr>
                  <td style="padding: 12px 14px;">
                    <p style="margin: 0 0 4px; font-size: 11px; font-weight: 700; color: ${BRAND_COLOR}; letter-spacing: 0.3px;">
                      ${repLabel}${time ? ` <span style="font-weight: 400; color: #8c8c8c;">&middot; ${time}</span>` : ''}
                    </p>
                    <p style="margin: 0; font-size: 14px; color: #1c1e21; line-height: 1.55;">
                      ${bodyHtml}
                    </p>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
        `
      }

      return `
        <tr>
          <td style="padding: 6px 0;">
            <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f8f5fa; border: 1px solid #e4d4ea; border-radius: 12px;">
              <tr>
                <td style="padding: 12px 14px;">
                  <p style="margin: 0 0 4px; font-size: 11px; font-weight: 700; color: #7B2D8E; letter-spacing: 0.3px;">
                    You${time ? ` <span style="font-weight: 400; color: #8c8c8c;">&middot; ${time}</span>` : ''}
                  </p>
                  <p style="margin: 0; font-size: 14px; color: #1c1e21; line-height: 1.55;">
                    ${bodyHtml}
                  </p>
                </td>
              </tr>
            </table>
          </td>
        </tr>
      `
    })
    .join('')

  const contactUrl = `${PUBLIC_ORIGIN}/contact`

  const content = `
    <h1 class="ds-h1" style="margin: 0 0 12px; font-size: 20px; font-weight: 700; color: #1c1e21; line-height: 1.3;">
      Your Dermaspace Chat Transcript
    </h1>

    <p style="margin: 0 0 16px; font-size: 15px; color: #1c1e21; line-height: 1.6;">
      Hi ${safeName},
    </p>

    <p style="margin: 0 0 18px; font-size: 15px; color: #4a4a4a; line-height: 1.65;">
      Thank you for chatting with Dermaspace Customer Care. Here is a copy of your conversation for your records. If you ever need to follow up, simply share your Support ID below and any representative can pick up right where we left off.
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 20px; background-color: #f8f5fa; border-radius: 12px; border: 1px solid #ece5f0;">
      <tr>
        <td style="padding: 16px 18px;">
          <p style="margin: 0 0 8px; font-size: 11px; font-weight: 700; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 0.8px;">Conversation Summary</p>
          <p style="margin: 0 0 4px; font-size: 14px; color: #1c1e21;">
            <strong>Support ID:</strong> <span style="font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; color: ${BRAND_COLOR}; font-weight: 700;">${safeCode}</span>
          </p>
          ${
            sessionDate
              ? `<p style="margin: 0 0 4px; font-size: 13px; color: #4a4a4a;"><strong>Date:</strong> ${escapeHtml(sessionDate)}</p>`
              : ''
          }
          ${
            uniqueReps.length > 0
              ? `<p style="margin: 0 0 4px; font-size: 13px; color: #4a4a4a;"><strong>Assisted by:</strong> ${escapeHtml(uniqueReps.join(', '))}</p>`
              : ''
          }
          ${
            safeTopic
              ? `<p style="margin: 0; font-size: 13px; color: #4a4a4a;"><strong>Topic:</strong> ${safeTopic}</p>`
              : ''
          }
        </td>
      </tr>
    </table>

    <p style="margin: 0 0 10px; font-size: 11px; font-weight: 700; color: ${BRAND_COLOR}; text-transform: uppercase; letter-spacing: 0.8px;">
      Transcript
    </p>

    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 22px;">
      ${rowsHtml}
    </table>

    <table role="presentation" cellspacing="0" cellpadding="0" style="margin: 0 0 18px;">
      <tr>
        <td style="background-color: ${BRAND_COLOR}; border-radius: 10px;">
          <a href="${escapeHtml(contactUrl)}" style="display: inline-block; padding: 13px 26px; font-size: 14px; font-weight: 600; color: #ffffff; text-decoration: none; line-height: 1;">
            Need More Help? Contact Us
          </a>
        </td>
      </tr>
    </table>

    <p style="margin: 0; font-size: 13px; color: #6b7280; line-height: 1.55;">
      Quote Support ID <strong>${safeCode}</strong> anytime in Derma AI or email <a href="mailto:info@dermaspaceng.com" style="color:${BRAND_COLOR};font-weight:600;">info@dermaspaceng.com</a>.
    </p>
  `

  const subject = `Your Dermaspace Chat Transcript (${data.supportCode})`

  return {
    subject,
    html: getEmailTemplate(content, {
      preheader: `Copy of your Dermaspace live support conversation (${data.supportCode}).`,
      eyebrow: 'Live support transcript',
      sender: 'support',
    }),
  }
}

export async function sendLiveChatTranscriptEmail(data: {
  email: string
  firstName?: string | null
  supportCode: string
  topic?: string | null
  startedAt?: string | null
  closedAt?: string | null
  representatives?: string[]
  messages: LiveChatTranscriptEmailMessage[]
}): Promise<boolean> {
  const { subject, html } = buildLiveChatTranscriptEmailHtml(data)
  return sendEmail({
    to: data.email,
    subject,
    sender: 'support',
    html,
  })
}



