/**
 * Banners, icons and social links shared by every Dermaspace email.
 *
 * Each 1280x320 banner is displayed at 640x160, with its own real Pexels
 * photo or topic-matched object. No photo is reused in another banner or flyer.
 * Flat brand purple, white and lilac; no gold or heavy patterns.
 * Titles name the topic only ("Your visit"), never an outcome, because one banner
 * covers confirmations, reminders and cancellations. The specific news is always
 * live text underneath. When a client blocks images the purple cell and the white
 * alt text still read as a banner. Icons are PNG because Gmail strips inline SVG.
 */
export const EMAIL_BANNERS = {
  welcome: 'Welcome to Dermaspace',
  verify: 'Confirm your email',
  booking: 'Your visit',
  consultation: 'Your skin consultation',
  'gift-card': 'Dermaspace gift cards',
  voucher: 'Your voucher',
  payment: 'Wallet and payments',
  membership: 'Your membership',
  security: 'Account security',
  support: 'We\u2019re here to help',
  team: 'Dermaspace team',
  newsletter: 'Dermaspace news',
  'thank-you': 'Thank you for visiting',
  policy: 'Our policies, updated',
} as const

export type EmailBanner = keyof typeof EMAIL_BANNERS

const BANNER_COLOR = '#7B2D8E'

export function emailBannerPath(banner: EmailBanner): string {
  return `/images/email/banner-${banner}.jpg`
}

/** One full-width table row for the shared email shell. */
export function renderEmailBannerRow(banner: EmailBanner, origin: string): string {
  return `
          <tr>
            <td bgcolor="${BANNER_COLOR}" style="padding: 0; background-color: ${BANNER_COLOR}; font-size: 0; line-height: 0;">
              <img src="${origin}${emailBannerPath(banner)}" alt="${EMAIL_BANNERS[banner]}" width="640" style="display: block; width: 100%; max-width: 640px; height: auto; border: 0; outline: none; color: #ffffff; font-size: 24px; font-weight: 700; line-height: 1.3;" />
            </td>
          </tr>`
}

/** Icon tile, title and one line of copy. `body` is trusted template HTML. */
export function renderEmailFeatureRow(
  input: { tile: 'booking' | 'skincare' | 'gift' | 'chat' | 'flowers'; title: string; body: string; last?: boolean },
  origin: string,
): string {
  const line = input.last ? '' : 'border-bottom: 1px solid #efeaf2;'
  return `
      <tr>
        <td width="88" valign="middle" style="width: 88px; padding: 14px 16px 14px 0; ${line}">
          <img src="${origin}/images/email/tile-${input.tile}.png" alt="" width="88" height="88" style="display: block; width: 88px; height: 88px; border: 0; border-radius: 12px;" />
        </td>
        <td valign="middle" style="padding: 14px 0; ${line}">
          <p style="margin: 0 0 4px; font-size: 16px; font-weight: 700; color: #1c1e21; line-height: 1.35;">${input.title}</p>
          <p style="margin: 0; font-size: 14px; color: #4a4a4a; line-height: 1.55;">${input.body}</p>
        </td>
      </tr>`
}

/** Outlook for Windows needs its button size up front, so estimate it from the visible text. */
function outlookButtonSize(label: string): { width: number; height: number } {
  const length = label.replace(/<[^>]+>/g, '').replace(/&(?:#\d+|#x[\da-f]+|\w+);/gi, 'x').length
  const wanted = 72 + length * 9
  const width = Math.min(480, Math.max(220, wanted))
  return { width, height: 48 + 22 * (Math.ceil((wanted - 72) / (width - 72)) - 1) }
}

/**
 * The one email button: a plum pill with the logo butterfly, set inside a fine lilac ring.
 * It hugs its label on desktop and fills the column on phones. Outlook for Windows cannot
 * round a table cell, so it gets the same pill as VML. The wrapper cell carries the spacing
 * because Outlook ignores table margins. `label` is trusted template HTML, `href` must
 * already be safe for an attribute.
 */
export function renderEmailButton(
  href: string,
  label: string,
  origin: string,
  opts: { secondary?: boolean; margin?: string } = {},
): string {
  const ring = opts.secondary ? BANNER_COLOR : '#CDB0D9'
  const fill = opts.secondary ? '#ffffff' : BANNER_COLOR
  const ink = opts.secondary ? BANNER_COLOR : '#ffffff'
  const mark = opts.secondary
    ? ''
    : `<img src="${origin}/images/email/btn-butterfly.png" alt="" width="18" height="18" style="display: inline-block; width: 18px; height: 18px; border: 0; vertical-align: middle; margin-right: 10px;" />`
  const text = 'font-size: 15px; line-height: 22px; font-weight: 600; letter-spacing: 0.2px;'
  const outlook = outlookButtonSize(label)
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
      <tr>
        <td style="padding: ${opts.margin ?? '0 0 24px'};">
          <!--[if mso]>
          <v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${href}" style="height:${outlook.height}px;width:${outlook.width}px;v-text-anchor:middle;" arcsize="50%" strokecolor="${BANNER_COLOR}" strokeweight="1px" fillcolor="${fill}"><w:anchorlock/><center style="color:${ink};font-family:'Segoe UI',Arial,sans-serif;font-size:15px;font-weight:bold;">${label}</center></v:roundrect>
          <![endif]-->
          <!--[if !mso]><!-->
          <table role="presentation" class="ds-btn" cellspacing="0" cellpadding="0" border="0" style="border-collapse: separate;">
            <tr>
              <td align="center" style="padding: ${opts.secondary ? 0 : 3}px; border: 1px solid ${ring}; border-radius: 28px;">
                <a href="${href}" target="_blank" rel="noopener" style="display: block; min-width: ${opts.secondary ? 214 : 208}px; padding: ${opts.secondary ? '13px 24px' : '12px 24px'}; ${text} color: ${ink}; text-align: center; text-decoration: none; background-color: ${fill}; border-radius: 26px;">${mark}<span style="vertical-align: middle;">${label}</span></a>
              </td>
            </tr>
          </table>
          <!--<![endif]-->
        </td>
      </tr>
    </table>`
}

/** Accounts confirmed live or already linked from the site footer. Keep the flyers in step. */
export const DERMASPACE_SOCIALS = [
  { icon: 'instagram', name: 'Instagram', handle: '@dermaspace.ng', url: 'https://www.instagram.com/dermaspace.ng' },
  { icon: 'tiktok', name: 'TikTok', handle: '@dermaspaceng', url: 'https://www.tiktok.com/@dermaspaceng' },
  { icon: 'facebook', name: 'Facebook', handle: 'dermaspaceng', url: 'https://www.facebook.com/dermaspaceng' },
  { icon: 'threads', name: 'Threads', handle: '@dermaspace.ng', url: 'https://www.threads.com/@dermaspace.ng' },
  { icon: 'x', name: 'X', handle: '@DermaspaceN', url: 'https://x.com/DermaspaceN' },
  { icon: 'whatsapp', name: 'WhatsApp', handle: '0901 313 4945', url: 'https://wa.me/2349013134945' },
] as const

const DETAIL_ICON_LABELS = {
  service: ['Service', 'Description', 'Plan'],
  location: ['Location'],
  date: ['Date', 'Appointment', 'Payment Date', 'Delivery Date', 'Validity', 'Valid for'],
  time: ['Time', 'Added'],
  amount: [
    'Amount', 'Amount due', 'Amount paid', 'Amount Paid', 'Amount Funded', 'Amount Spent', 'Value', 'Gift Card Value',
    'New Balance', 'Remaining Balance', 'Remaining', 'Monthly Budget', 'Payment Method', 'Payment method', 'Charge',
  ],
  reference: ['Reference', 'Transaction Ref', 'Invoice', 'Order Reference', 'Ticket ID', 'Subject', 'Category', 'Topic', 'Type', 'Reason', 'Font Style'],
  name: ['Name'],
  email: ['Email', 'Delivery Method'],
  phone: ['Phone', 'Device'],
  web: ['IP Address'],
  occasion: ['Occasion'],
  gift: ['Recipient', 'Card Design', 'Card Style', 'Glow Points earned'],
} as const

export const DETAIL_ICONS = new Map<string, string>(
  Object.entries(DETAIL_ICON_LABELS).flatMap(([icon, labels]) => labels.map(label => [label, icon] as const)),
)

/** Puts the matching icon in front of a known label in the first cell of a detail row. */
export function addDetailIcons(content: string, origin: string): string {
  return content.replace(/(<tr[^>]*>\s*<td style=")([^"]*">)([A-Z][A-Za-z ]+)(:?)<\/td>/g, (row, open, style, label, colon) => {
    const icon = DETAIL_ICONS.get(label)
    if (!icon) return row
    return `${open}white-space: nowrap; ${style}<img src="${origin}/images/email/icon-${icon}.png" alt="" width="20" height="20" style="display: inline-block; width: 20px; height: 20px; border: 0; vertical-align: -5px; margin-right: 8px;" />${label}${colon}&nbsp;&nbsp;</td>`
  })
}
