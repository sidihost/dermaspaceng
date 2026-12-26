/**
 * Pattern banners, icons and social links shared by every Dermaspace email.
 *
 * Each banner is a 1280x512 JPEG shown at 640x256: brand purple, a patchwork drawn
 * from the logo butterfly, a custom icon and a real photo of the spa or the team.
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
  birthday: 'Happy birthday',
  newsletter: 'Dermaspace news',
  'thank-you': 'Thank you for visiting',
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

/** Accounts confirmed live or already linked from the site footer. Keep the flyers in step. */
export const DERMASPACE_SOCIALS = [
  { icon: 'instagram', name: 'Instagram', handle: '@dermaspace.ng', url: 'https://www.instagram.com/dermaspace.ng' },
  { icon: 'tiktok', name: 'TikTok', handle: '@dermaspaceng', url: 'https://www.tiktok.com/@dermaspaceng' },
  { icon: 'facebook', name: 'Facebook', handle: 'dermaspaceng', url: 'https://www.facebook.com/dermaspaceng' },
  { icon: 'threads', name: 'Threads', handle: '@dermaspace.ng', url: 'https://www.threads.com/@dermaspace.ng' },
  { icon: 'x', name: 'X', handle: '@DermaspaceN', url: 'https://x.com/DermaspaceN' },
  { icon: 'whatsapp', name: 'WhatsApp', handle: '0901 313 4945', url: 'https://wa.me/2349013134945' },
] as const

/** Two columns of icon and handle, for the dark footer. */
export function renderEmailSocials(origin: string): string {
  const cell = (s: (typeof DERMASPACE_SOCIALS)[number]) => `
                  <td width="50%" valign="middle" style="width: 50%; padding: 6px 8px 6px 0; font-size: 13px; line-height: 28px;">
                    <a href="${s.url}" style="color: #ffffff; font-weight: 600; text-decoration: none; white-space: nowrap;"><img src="${origin}/images/email/social-${s.icon}.png" alt="${s.name}" width="28" height="28" style="display: inline-block; width: 28px; height: 28px; border: 0; vertical-align: middle; margin-right: 8px;" />${s.handle}</a>
                  </td>`
  const rows = [0, 2, 4].map(i => `
                <tr>${DERMASPACE_SOCIALS.slice(i, i + 2).map(cell).join('')}
                </tr>`)
  return `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 18px;">${rows.join('')}
              </table>`
}

/** Pattern band that closes every email. Decorative, so its alt text is empty. */
export function renderEmailPatternRow(origin: string): string {
  return `
          <tr>
            <td bgcolor="${BANNER_COLOR}" style="padding: 0; background-color: ${BANNER_COLOR}; font-size: 0; line-height: 0;">
              <img src="${origin}/images/email/pattern-strip.png" alt="" width="640" style="display: block; width: 100%; max-width: 640px; height: auto; border: 0;" />
            </td>
          </tr>`
}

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
