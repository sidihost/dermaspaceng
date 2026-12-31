import crypto from 'node:crypto'
import { getSigningSecret, timingSafeEqualStrings } from './server-secrets'

/**
 * The birthday email opens with a flyer carrying the customer's first name.
 * It is two stacked pictures: a small headline drawn per customer by
 * /api/email/birthday-flyer, and one shared photo. Both meet in flat brand purple,
 * so they read as one flyer while only a few KB are generated for each person.
 */
export const BIRTHDAY_FLYER_WIDTH = 1152
export const BIRTHDAY_FLYER_TOP_HEIGHT = 540

/** The name as printed, or null when it is missing or the flyer font cannot draw it. */
export function birthdayFlyerName(raw: string | null | undefined): string | null {
  const name = (raw ?? '').normalize('NFC').trim().replace(/\s+/g, ' ')
  if (!name || name.toLowerCase() === 'there' || name.length > 24) return null
  // Basic Latin, accented Latin and the dotted Yoruba and Igbo letters.
  return /^[A-Za-z\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u017E\u1E62\u1E63\u1EA0-\u1EF9 '\u2019.-]+$/.test(name) ? name : null
}

function sign(name: string): string {
  return crypto
    .createHmac('sha256', getSigningSecret('birthday-flyer'))
    .update(name)
    .digest('base64url')
    .slice(0, 32)
}

/** Signed, so nobody can print their own words on a Dermaspace flyer. */
export function birthdayFlyerUrl(origin: string, rawName: string, belated = false): string {
  const name = birthdayFlyerName(rawName)
  const base = `${origin}/api/email/birthday-flyer`
  if (!name) return `${base}${belated ? '?belated=1' : ''}`
  return `${base}?name=${encodeURIComponent(name)}&sig=${sign(name)}${belated ? '&belated=1' : ''}`
}

/** The name to print for a request, or null for the plain "Happy birthday." flyer. */
export function verifiedBirthdayFlyerName(name: string | null, sig: string | null): string | null {
  const clean = birthdayFlyerName(name)
  return clean && timingSafeEqualStrings(sig, sign(clean)) ? clean : null
}

/** Largest size at which the name stays on one line of the flyer. */
export function birthdayFlyerNameSize(name: string): number {
  // Match the approved artwork, while reserving enough width for unusually wide names.
  // A conservative em estimate also covers accented letters in the bundled font.
  const emWidth = Array.from(`${name}.`).reduce((width, letter) =>
    width + (/[MWmw]/.test(letter) ? 1.1 : /[ilIjt .']/.test(letter) ? 0.45 : 0.9), 0)
  return Math.min(230, Math.floor(1700 / (name.length + 1)), Math.floor(1044 / emWidth))
}
