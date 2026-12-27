import { DERMASPACE_SOCIALS } from './email-banner'

/**
 * The closing block of every Dermaspace email: a petal edge, a warm sign-off,
 * the two branches with directions, one-tap contact, social and legal.
 * Tables, inline styles and PNGs only, so Gmail and Outlook draw it the same.
 * It still reads with pictures switched off.
 */
const PLUM = '#7B2D8E'
const DEEP = '#5A1D6A'

const BRANCHES = [
  { name: 'Victoria Island', lines: ['237b Muri Okunola St', 'Victoria Island'] },
  { name: 'Ikoyi', lines: ['9 Agbeke Rotinwa Cl', 'Dolphin Ext. Estate'] },
]

const CONTACTS = [
  { label: 'Call us', href: 'tel:+2349013134945' },
  { label: 'WhatsApp', href: 'https://wa.me/2349013134945' },
  { label: 'Email us', href: 'mailto:info@dermaspaceng.com' },
]

const directions = (address: string) =>
  `https://www.google.com/maps/dir/?api=1&amp;destination=${encodeURIComponent(`Dermaspace, ${address}`)}`

/** Goes inside the shell's phone media query. */
export const EMAIL_FOOTER_PHONE_CSS = `.ds-footer { padding: 22px 16px 26px !important; }
      .ds-branch-card { padding: 12px !important; }`

export function renderEmailFooter(origin: string): string {
  const link = 'color: #ffffff; font-weight: 600; text-decoration: none;'
  const branch = (b: (typeof BRANCHES)[number], i: number) => `
                  <td width="50%" valign="top" style="width: 50%; vertical-align: top; padding: ${i ? '0 0 0 5px' : '0 5px 0 0'};">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse: separate;">
                      <tr>
                        <td class="ds-branch-card" bgcolor="${DEEP}" style="background-color: ${DEEP}; border-radius: 12px; padding: 14px 16px;">
                          <p style="margin: 0; font-size: 15px; line-height: 1.35; font-weight: 700; color: #ffffff;">${b.name}</p>
                          <p style="margin: 3px 0 8px; font-size: 13px; line-height: 1.5; color: #f1e6f5;">${b.lines.join('<br>')}</p>
                          <a href="${directions(`${b.lines.join(', ')}, Lagos`)}" target="_blank" rel="noopener" style="${link} font-size: 13px; line-height: 24px; text-decoration: underline;">Get directions</a>
                        </td>
                      </tr>
                    </table>
                  </td>`
  const contact = (c: (typeof CONTACTS)[number], i: number) => `
                  <td width="33.33%" valign="top" style="width: 33.33%; padding: 0 ${i === 2 ? 0 : 4}px 0 ${i === 0 ? 0 : 4}px;">
                    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse: separate;">
                      <tr>
                        <td align="center" bgcolor="#ffffff" style="background-color: #ffffff; border-radius: 12px;">
                          <a href="${c.href}" style="display: block; padding: 12px 4px; font-size: 14px; line-height: 20px; font-weight: 700; color: ${PLUM}; text-decoration: none; white-space: nowrap; background-color: #ffffff; border-radius: 12px;">${c.label}</a>
                        </td>
                      </tr>
                    </table>
                  </td>`
  const social = DERMASPACE_SOCIALS.filter((s) => s.icon !== 'whatsapp')
    .map(
      (s) => `
                  <td style="padding: 0 7px;">
                    <a href="${s.url}" target="_blank" rel="noopener" style="${link} font-size: 12px;"><img src="${origin}/images/email/social-${s.icon}.png" alt="${s.name} ${s.handle}" width="32" height="32" style="display: block; width: 32px; height: 32px; border: 0;" /></a>
                  </td>`,
    )
    .join('')

  return `<!-- Footer -->
          <tr>
            <td style="padding: 0; font-size: 0; line-height: 0;">
              <img src="${origin}/images/email/footer-petals.png" alt="" width="640" height="32" style="display: block; width: 100%; max-width: 640px; height: auto; border: 0;" />
            </td>
          </tr>
          <tr>
            <td class="ds-footer" bgcolor="${PLUM}" style="padding: 22px 28px 28px; background-color: ${PLUM};">
              <p style="margin: 0; text-align: center; font-size: 22px; line-height: 1.3; font-weight: 700; color: #ffffff;">See you soon</p>
              <p style="margin: 4px 0 18px; text-align: center; font-size: 14px; line-height: 1.5; color: #f1e6f5;">Two branches in Lagos, one team looking after you.</p>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 10px;">
                <tr>${BRANCHES.map(branch).join('')}
                </tr>
              </table>

              <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin: 0 0 14px;">
                <tr>${CONTACTS.map(contact).join('')}
                </tr>
              </table>

              <p style="margin: 0 0 18px; text-align: center; font-size: 13px; line-height: 1.7; color: #f1e6f5;">
                <a href="tel:+2349013134945" style="${link}">0901 313 4945</a> &nbsp;or&nbsp; <a href="tel:+2349061836625" style="${link}">0906 183 6625</a><br>
                <a href="mailto:info@dermaspaceng.com" style="${link}">info@dermaspaceng.com</a> &nbsp;&middot;&nbsp; <a href="${origin}" style="${link}">dermaspaceng.com</a>
              </p>

              <table role="presentation" align="center" cellspacing="0" cellpadding="0" style="margin: 0 auto 18px;">
                <tr>${social}
                </tr>
              </table>

              <p style="margin: 0; padding: 16px 0 0; border-top: 1px solid #9b4db0; text-align: center; font-size: 12px; line-height: 1.6; color: #f1e6f5;">
                This is an automated email, please do not reply directly to this message. For help, use your Dermaspace account or the email address above.<br>
                &copy; ${new Date().getFullYear()} Dermaspace Esthetic &amp; Wellness Centre. All rights reserved.
              </p>
            </td>
          </tr>`
}
