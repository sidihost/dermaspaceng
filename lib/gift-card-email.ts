import {
  getGiftCardOccasionMeta,
  resolveOccasionMotif,
  type GiftCardDesign,
  type GiftCardOccasionMotif,
} from './gift-card-templates'
import { giftCardNameSize } from './gift-card-art'

/**
 * The gift card as drawn inside emails. It follows the screen card in
 * components/gift-cards/gift-card-preview.tsx: one flat card colour, the
 * occasion photo on the lighter right wing, a white logo, then the
 * recipient, sender, value and edition as live text.
 *
 * Email clients cannot draw the curved wing, the engraved lines or place
 * a photo freely, so the wing is a straight flat column and the photo is
 * a PNG with the fine-line lotus already drawn in. Both PNGs keep a
 * transparent background so they sit on any card colour. With images
 * blocked the card keeps its colours and every word.
 */

/** Bump when the PNGs change: /images is cached for a year. */
export const GIFT_CARD_EMAIL_ART_VERSION = 'v1'

export function giftCardEmailArtPath(motif: GiftCardOccasionMotif): string {
  return `/images/gift-card-email/${motif}-${GIFT_CARD_EMAIL_ART_VERSION}.png`
}

export function giftCardEmailLogoPath(): string {
  return `/images/gift-card-email/logo-white-${GIFT_CARD_EMAIL_ART_VERSION}.png`
}

/** Naira with the real sign, written as an entity so every client shows it. */
export function formatGiftCardEmailAmount(amount: number): string {
  const value = Math.max(0, Math.round(Number(amount) || 0))
  return `&#8358;${value.toLocaleString('en-NG')}`
}

/** Email-safe stand-ins for the card fonts (Elegant, Modern, Playful). */
export function giftCardEmailFontStack(font?: string | null): string {
  const value = String(font || '').toLowerCase()
  if (value.includes('modern')) return "'Helvetica Neue', Helvetica, Arial, sans-serif"
  if (value.includes('playful')) return "'Courier New', Courier, monospace"
  return "Georgia, 'Times New Roman', Times, serif"
}

function escape(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

const LILAC = '#E9D5FF'
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif"
/** Width the desktop sizes are worked out for; phones scale down via CSS. */
const CARD_WIDTH = 500

export interface GiftCardEmailCardInput {
  design: GiftCardDesign
  variant?: 'team' | 'buyer' | 'recipient'
  amount: number
  recipientName?: string | null
  senderName?: string | null
  occasion?: string | null
  font?: string | null
  /** Absolute site origin, e.g. https://dermaspaceng.com */
  origin: string
}

export function renderGiftCardEmailCard(input: GiftCardEmailCardInput): string {
  const { design, variant = 'recipient' } = input
  const origin = input.origin.replace(/\/+$/, '')
  const motif = resolveOccasionMotif(input.occasion, design.id)
  const meta = getGiftCardOccasionMeta(input.occasion)
  const rawName = String(input.recipientName || '').trim() || (variant === 'recipient' ? 'Valued Guest' : 'Recipient')
  // Whole words per line, as on screen: a hyphenated name never splits at the hyphen.
  const name = rawName
    .split(/\s+/)
    .map((word) => (word.includes('-') ? `<span style="white-space: nowrap;">${escape(word)}</span>` : escape(word)))
    .join(' ')
  const sender = escape(String(input.senderName || '').trim() || (variant === 'recipient' ? 'Someone Special' : variant === 'team' ? 'Not provided' : 'Someone special'))
  const edition = escape(variant === 'recipient' ? meta.editionLabel : input.occasion || (variant === 'team' ? 'Not specified' : 'Special Occasion'))
  const recipientLabel = variant === 'buyer' ? 'Gift Card for' : 'For:'
  const amountLabel = variant === 'team' ? 'Amount' : variant === 'recipient' ? 'Gift Value' : null
  const amount = formatGiftCardEmailAmount(input.amount)
  const amountLength = String(Math.round(Number(input.amount) || 0).toLocaleString('en-NG')).length + 1
  const font = giftCardEmailFontStack(input.font)
  // Same proportions as the screen card (sizes there are % of card width).
  const nameSize = Math.round((giftCardNameSize(rawName) / 100) * CARD_WIDTH * 0.84)
  const amountSize = Math.round(((amountLength > 10 ? 6.2 : 7.8) / 100) * CARD_WIDTH * 0.84)
  const nameClass = nameSize >= 27 ? 'ds-gc-name-l' : nameSize >= 21 ? 'ds-gc-name-m' : 'ds-gc-name-s'
  const amountClass = amountLength > 10 ? 'ds-gc-amount-s' : 'ds-gc-amount-l'
  const artAlt = escape(`${meta.id === 'classic' ? 'Gift' : meta.occasion} photo`)

  return `
    <!-- Gift card: matches the on-screen card (components/gift-cards/gift-card-preview.tsx) -->
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="margin: 0 0 24px;">
      <tr>
        <td align="center">
          <table role="presentation" width="${CARD_WIDTH}" cellspacing="0" cellpadding="0" border="0" class="ds-gc" bgcolor="${design.surfaceHex}" style="width: 100%; max-width: ${CARD_WIDTH}px; background-color: ${design.surfaceHex}; border: 1px solid ${design.accentHex}; border-radius: 16px; border-collapse: separate; mso-table-lspace: 0; mso-table-rspace: 0;">
            <tr>
              <td valign="top" width="56%" class="ds-gc-text" style="width: 56%; padding: 26px 8px 24px 28px; vertical-align: top; color: #ffffff; text-align: left;">
                <img src="${origin}${giftCardEmailLogoPath()}" alt="Dermaspace" width="104" height="21" class="ds-gc-logo" style="display: block; width: 104px; height: 21px; border: 0; outline: none; color: #ffffff; font-family: ${SANS}; font-size: 15px; font-weight: 600; line-height: 21px;" />
                ${variant !== 'buyer' ? `<p style="margin: 8px 0 0; font-family: ${SANS}; font-size: 11px; color: ${LILAC};">Gift Card</p>` : ''}
                <p class="ds-gc-label ds-gc-gap" style="margin: 62px 0 0; font-family: ${SANS}; font-size: 12px; line-height: 1; color: ${LILAC};">${recipientLabel}</p>
                <p class="${nameClass}" style="margin: 7px 0 0; font-family: ${font}; font-size: ${nameSize}px; font-weight: 600; line-height: 1.12; color: #ffffff; word-break: normal; overflow-wrap: anywhere;">${name}</p>
                <p class="ds-gc-label" style="margin: 7px 0 0; font-family: ${SANS}; font-size: 12px; line-height: 1.3; color: ${LILAC};">From: <strong style="font-weight: 600; color: #ffffff;">${sender}</strong></p>
                ${amountLabel ? `<p class="ds-gc-label ds-gc-gap" style="margin: 36px 0 7px; font-family: ${SANS}; font-size: 11px; color: ${LILAC};">${amountLabel}</p>` : ''}
                <p class="${amountClass}${amountLabel ? '' : ' ds-gc-gap'}" style="margin: ${amountLabel ? 0 : 56}px 0 0; font-family: ${font}; font-size: ${amountSize}px; font-weight: 700; line-height: 1; color: #ffffff; white-space: nowrap; letter-spacing: -0.5px;">${amount}</p>
                <p class="ds-gc-small" style="margin: 9px 0 0; font-family: ${SANS}; font-size: 11px; line-height: 1.2; color: ${LILAC};">${edition}</p>
              </td>
              <td valign="middle" align="center" width="44%" bgcolor="${design.accentHex}" class="ds-gc-wing" style="width: 44%; padding: 12px 6px; vertical-align: middle; text-align: center; background-color: ${design.accentHex}; border-left: 1px solid ${LILAC}; border-left-color: rgba(233, 213, 255, 0.6); border-radius: 0 15px 15px 0;">
                <img src="${origin}${giftCardEmailArtPath(motif)}" alt="${artAlt}" width="200" height="200" class="ds-gc-art" style="display: block; margin: 0 auto; width: 200px; max-width: 100%; height: auto; border: 0; outline: none; color: ${LILAC}; font-family: ${SANS}; font-size: 12px; line-height: 1.4;" />
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>`
}

/**
 * Phone sizes for the card, added to the email shell's phone breakpoint.
 * Clients that ignore media queries keep the desktop sizes, which still fit.
 */
export const GIFT_CARD_EMAIL_PHONE_CSS = `
      .ds-gc-text { padding: 18px 4px 18px 18px !important; }
      .ds-gc-logo { width: 84px !important; height: 17px !important; }
      .ds-gc-gap { margin-top: 26px !important; }
      .ds-gc-label { font-size: 11px !important; }
      .ds-gc-small { font-size: 10px !important; }
      .ds-gc-name-l { font-size: 22px !important; }
      .ds-gc-name-m { font-size: 18px !important; }
      .ds-gc-name-s { font-size: 15px !important; }
      .ds-gc-amount-l { font-size: 25px !important; }
      .ds-gc-amount-s { font-size: 20px !important; }
      .ds-gc-art { width: 140px !important; }`
