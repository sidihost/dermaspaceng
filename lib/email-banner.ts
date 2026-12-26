/**
 * Photo banners for the top of every Dermaspace email.
 *
 * Each picture is a 1280x512 JPEG on flat brand purple, shown at 640x256, with
 * its title in the artwork. Titles name the topic only ("Your visit."), never an
 * outcome, because one banner covers confirmations, reminders and cancellations.
 * The specific news is always live text underneath. When a client blocks images
 * the purple cell and the white alt text still read as a banner.
 */
export const EMAIL_BANNERS = {
  welcome: 'Welcome to Dermaspace.',
  verify: 'Confirm your email.',
  booking: 'Your visit.',
  consultation: 'Your consultation.',
  'gift-card': 'Dermaspace gift cards.',
  voucher: 'Your voucher.',
  payment: 'Wallet and payments.',
  membership: 'Your membership.',
  security: 'Account security.',
  support: 'We\u2019re here to help.',
  team: 'Dermaspace team.',
  birthday: 'Happy birthday.',
  newsletter: 'Dermaspace news.',
  'thank-you': 'Thank you for visiting.',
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

/** Picture, title and one line of copy. `body` is trusted template HTML. */
export function renderEmailFeatureRow(
  input: { tile: 'booking' | 'skincare' | 'gift' | 'chat' | 'flowers'; title: string; body: string; last?: boolean },
  origin: string,
): string {
  const line = input.last ? '' : 'border-bottom: 1px solid #efeaf2;'
  return `
      <tr>
        <td width="88" valign="middle" style="width: 88px; padding: 14px 16px 14px 0; ${line}">
          <img src="${origin}/images/email/tile-${input.tile}.jpg" alt="" width="88" height="88" style="display: block; width: 88px; height: 88px; border: 0; border-radius: 12px; background-color: ${BANNER_COLOR};" />
        </td>
        <td valign="middle" style="padding: 14px 0; ${line}">
          <p style="margin: 0 0 4px; font-size: 16px; font-weight: 700; color: #1c1e21; line-height: 1.35;">${input.title}</p>
          <p style="margin: 0; font-size: 14px; color: #4a4a4a; line-height: 1.55;">${input.body}</p>
        </td>
      </tr>`
}
