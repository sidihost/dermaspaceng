import { DERMASPACE_SOCIALS } from './email-banner'

/**
 * The closing block of every Dermaspace email: the logo butterfly, both branches,
 * contact, social and legal on a quiet lilac ground, kept short so the message leads.
 * Tables, inline styles and PNGs only, so Gmail and Outlook draw it the same.
 * It still reads with pictures switched off.
 */
const PLUM = '#7B2D8E'
const GROUND = '#F7F1FA'
const INK = '#4A4150'

const BRANCHES = [
  { name: 'Victoria Island', address: '237b Muri Okunola St', area: 'Victoria Island' },
  { name: 'Ikoyi', address: '9 Agbeke Rotinwa Cl', area: 'Dolphin Ext. Estate' },
]

const directions = (address: string) =>
  `https://www.google.com/maps/dir/?api=1&amp;destination=${encodeURIComponent(`Dermaspace, ${address}`)}`

/** Goes inside the shell's phone media query. */
export const EMAIL_FOOTER_PHONE_CSS = `.ds-footer { padding: 18px 16px !important; }
      .ds-branches { width: 100% !important; }`

export function renderEmailFooter(origin: string): string {
  const link = `color: ${PLUM}; font-weight: 600; text-decoration: none; white-space: nowrap;`
  const branch = (b: (typeof BRANCHES)[number], i: number) => `
                  <td width="50%" align="center" valign="top" style="width: 50%; padding: 0 8px; text-align: center; vertical-align: top;${i ? ' border-left: 1px solid #DCC8E4;' : ''}">
                    <p style="margin: 0; font-size: 14px; line-height: 20px; font-weight: 700; color: ${PLUM};">${b.name}</p>
                    <a href="${directions(`${b.address}, ${b.area}, Lagos`)}" target="_blank" rel="noopener" style="display: block; font-size: 13px; line-height: 19px; color: ${INK}; text-decoration: underline;">${b.address}<br>${b.area}</a>
                  </td>`
  const social = DERMASPACE_SOCIALS.filter((s) => s.icon !== 'whatsapp')
    .map(
      (s) => `
                  <td style="padding: 0 4px;">
                    <a href="${s.url}" target="_blank" rel="noopener" style="display: block; padding: 8px 4px; color: ${PLUM}; font-size: 12px; text-decoration: none;"><img src="${origin}/images/email/social-${s.icon}.png" alt="${s.name} ${s.handle}" width="26" height="26" style="display: block; width: 26px; height: 26px; border: 0;" /></a>
                  </td>`,
    )
    .join('')

  return `<!-- Footer -->
          <tr>
            <td class="ds-footer" align="center" bgcolor="${GROUND}" style="padding: 20px 32px; background-color: ${GROUND}; text-align: center;">
              <img src="${origin}/images/email/footer-butterfly.png" alt="" width="32" height="32" style="display: block; width: 32px; height: 32px; margin: 0 auto; border: 0;" />
              <div style="height: 8px; font-size: 0; line-height: 8px;">&nbsp;</div>

              <table role="presentation" class="ds-branches" align="center" width="420" cellspacing="0" cellpadding="0" border="0" style="width: 420px; max-width: 100%; margin: 0 auto;">
                <tr>${BRANCHES.map(branch).join('')}
                </tr>
              </table>

              <p style="margin: 10px 0 2px; font-size: 13px; line-height: 24px; color: ${INK};">
                <a href="tel:+2349013134945" style="${link}">0901 313 4945</a> &nbsp;&middot;&nbsp; <a href="tel:+2349061836625" style="${link}">0906 183 6625</a> &nbsp;&middot;&nbsp; <a href="https://wa.me/2349013134945" target="_blank" rel="noopener" style="${link}">WhatsApp</a><br>
                <a href="mailto:info@dermaspaceng.com" style="${link}">info@dermaspaceng.com</a> &nbsp;&middot;&nbsp; <a href="${origin}" style="${link}">dermaspaceng.com</a>
              </p>

              <table role="presentation" align="center" cellspacing="0" cellpadding="0" border="0" style="margin: 0 auto;">
                <tr>${social}
                </tr>
              </table>

              <p style="margin: 4px 0 0; font-size: 12px; line-height: 18px; color: #6B6072;">
                This is an automated email, please do not reply directly.<br>
                &copy; ${new Date().getFullYear()} Dermaspace Esthetic &amp; Wellness Centre
              </p>
            </td>
          </tr>`
}
