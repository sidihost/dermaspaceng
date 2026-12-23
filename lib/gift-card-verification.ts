import crypto from 'node:crypto'
import {
  buildGiftCardVerificationUrl,
  canRoleVerifyGiftCard,
  extractGiftCardCodeFromScan,
  formatGiftCardSerial,
  isNumericGiftCardId,
} from './gift-card-code-helpers'
import { getSigningSecret } from './server-secrets'

export {
  buildGiftCardVerificationUrl,
  canRoleVerifyGiftCard,
  extractGiftCardCodeFromScan,
  formatGiftCardSerial,
  isNumericGiftCardId,
}

export interface ParsedGiftCardCode {
  id: number | string
  kind: 'numeric' | 'uuid'
  serial: string
  serialPrefix: string | null
  tag: string
  normalized: string
}

export interface GiftCardSignatureCheck {
  validSyntax: boolean
  validSignature: boolean
  requiresRecordLookup?: boolean
  kind?: 'numeric' | 'uuid'
  serialPrefix?: string | null
  id: number | string | null
  normalized: string
}

export type GiftCardValidationState =
  | 'valid'
  | 'pending_activation'
  | 'payment_required'
  | 'cancelled'
  | 'used'
  | 'not_found'
  | 'invalid_code'

export interface GiftCardRedemptionEvaluation {
  state: GiftCardValidationState
  isValidForRedemption: boolean
  headline: string
  summary: string
}

/**
 * The secret from the environment, or null when none is set. Codes made
 * without it (a per-process fallback) would never verify, so emails use
 * this and say so instead of showing a code that cannot work.
 */
export function getConfiguredGiftCardSigningSecret(): string | null {
  return (
    process.env.GIFT_CARD_SIGNING_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    process.env.AUTH_PEPPER?.trim() ||
    null
  )
}

/** The signed DSGC code, or null when no signing secret is configured. */
export function buildGiftCardVerificationCodeIfConfigured(id: number | string): string | null {
  const secret = getConfiguredGiftCardSigningSecret()
  if (!secret) return null
  try {
    return buildGiftCardVerificationCode(id, secret)
  } catch {
    return null
  }
}

export function getGiftCardSigningSecret(): string {
  return (
    process.env.GIFT_CARD_SIGNING_SECRET?.trim() ||
    process.env.JWT_SECRET?.trim() ||
    process.env.AUTH_PEPPER?.trim() ||
    getSigningSecret('gift-card')
  )
}

export function computeGiftCardHmacTag(
  id: number | string,
  secret: string = getGiftCardSigningSecret(),
): string {
  const payloadId = isNumericGiftCardId(id)
    ? String(Math.max(1, Math.floor(Number(id) || 0)))
    : String(id || '').trim().toLowerCase()
  return crypto
    .createHmac('sha256', secret)
    .update(`dermaspace-gc-v1:${payloadId}`)
    .digest('hex')
    .slice(0, 10)
    .toUpperCase()
}

export function buildGiftCardVerificationCode(
  id: number | string,
  secret: string = getGiftCardSigningSecret(),
): string {
  return `${formatGiftCardSerial(id)}-${computeGiftCardHmacTag(id, secret)}`
}

export function parseGiftCardVerificationCode(
  raw: string | null | undefined,
): ParsedGiftCardCode | null {
  if (!raw || typeof raw !== 'string') return null
  const cleaned = raw.trim().toUpperCase().replace(/\s+/g, '')

  const numericMatch = /^DSGC-(\d{1,10})-([0-9A-F]{10})$/.exec(cleaned)
  if (numericMatch) {
    const id = Number(numericMatch[1])
    if (!Number.isSafeInteger(id) || id <= 0) return null
    const serial = formatGiftCardSerial(id)
    const tag = numericMatch[2]
    return {
      id,
      kind: 'numeric',
      serial,
      serialPrefix: null,
      tag,
      normalized: `${serial}-${tag}`,
    }
  }

  const uuidMatch = /^DSGC-(U([0-9A-Z]{6,12}))-([0-9A-F]{10})$/.exec(cleaned)
  if (uuidMatch) {
    const serialToken = uuidMatch[1]
    const serialPrefix = uuidMatch[2]
    const tag = uuidMatch[3]
    const serial = `DSGC-${serialToken}`
    return {
      id: serialToken,
      kind: 'uuid',
      serial,
      serialPrefix,
      tag,
      normalized: `${serial}-${tag}`,
    }
  }

  return null
}

export function verifyGiftCardCodeSignature(
  raw: string | null | undefined,
  secret: string = getGiftCardSigningSecret(),
  recordId?: number | string,
): GiftCardSignatureCheck {
  const parsed = parseGiftCardVerificationCode(raw)
  if (!parsed) {
    return {
      validSyntax: false,
      validSignature: false,
      id: null,
      normalized: typeof raw === 'string' ? raw.trim().toUpperCase() : '',
    }
  }

  if (parsed.kind === 'uuid' && recordId === undefined) {
    return {
      validSyntax: true,
      validSignature: false,
      requiresRecordLookup: true,
      kind: 'uuid',
      serialPrefix: parsed.serialPrefix,
      id: parsed.id,
      normalized: parsed.normalized,
    }
  }

  const targetId = recordId !== undefined ? recordId : parsed.id
  if (recordId !== undefined && formatGiftCardSerial(recordId) !== parsed.serial) {
    return {
      validSyntax: true,
      validSignature: false,
      kind: parsed.kind,
      serialPrefix: parsed.serialPrefix,
      id: parsed.id,
      normalized: parsed.normalized,
    }
  }

  const expectedTag = computeGiftCardHmacTag(targetId, secret)
  const expectedBuf = Buffer.from(expectedTag, 'utf8')
  const actualBuf = Buffer.from(parsed.tag, 'utf8')
  const validSignature =
    expectedBuf.length === actualBuf.length &&
    crypto.timingSafeEqual(expectedBuf, actualBuf)

  return {
    validSyntax: true,
    validSignature,
    kind: parsed.kind,
    serialPrefix: parsed.serialPrefix,
    id: recordId !== undefined ? recordId : parsed.id,
    normalized: parsed.normalized,
  }
}

/** When a card was marked as used, Lagos time, e.g. "23 Dec 2026, 4:05 pm". */
export function formatGiftCardUsedAt(usedAt: string | Date): string {
  const value = new Date(usedAt)
  if (Number.isNaN(value.getTime())) return String(usedAt)
  return value.toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: 'Africa/Lagos',
  })
}

export function evaluateGiftCardRedemptionState({
  status,
  paymentStatus,
  usedAt,
  usedByName,
  usedLocation,
}: {
  status?: string | null
  paymentStatus?: string | null
  usedAt?: string | Date | null
  usedByName?: string | null
  usedLocation?: string | null
}): GiftCardRedemptionEvaluation {
  const normalizedStatus = (status || 'pending').trim().toLowerCase()
  const normalizedPayment = (paymentStatus || 'unpaid').trim().toLowerCase()

  if (normalizedStatus === 'rejected' || normalizedStatus === 'cancelled') {
    return {
      state: 'cancelled',
      isValidForRedemption: false,
      headline: 'Gift Card Voided',
      summary:
        'This gift card has been cancelled or rejected and cannot be redeemed.',
    }
  }

  if (usedAt) {
    const by = usedByName?.trim() || 'a team member'
    const where = usedLocation?.trim() ? ` at ${usedLocation.trim()}` : ''
    return {
      state: 'used',
      isValidForRedemption: false,
      headline: 'Already used',
      summary: `Marked as used on ${formatGiftCardUsedAt(usedAt)} WAT by ${by}${where}. Do not accept it again.`,
    }
  }

  if (normalizedStatus === 'approved' || normalizedStatus === 'completed') {
    if (normalizedPayment === 'paid') {
      return {
        state: 'valid',
        isValidForRedemption: true,
        headline: 'Verified & Valid for Redemption',
        summary:
          'Authentic Dermaspace gift card cleared for treatment redemption at Victoria Island or Ikoyi.',
      }
    }

    return {
      state: 'payment_required',
      isValidForRedemption: false,
      headline: 'Payment Confirmation Required',
      summary:
        'Card approval is recorded, but payment is not marked paid yet. Reception should confirm settlement before redeeming.',
    }
  }

  if (normalizedStatus === 'processing') {
    return {
      state: 'pending_activation',
      isValidForRedemption: false,
      headline:
        normalizedPayment === 'paid'
          ? 'Paid — Awaiting Activation'
          : 'Processing Gift Card',
      summary:
        normalizedPayment === 'paid'
          ? 'Payment has been received and the card is awaiting final activation from our customer care team.'
          : 'This gift card request is still being processed.',
    }
  }

  return {
    state: 'pending_activation',
    isValidForRedemption: false,
    headline: 'Pending Activation',
    summary:
      'This gift card has not been activated yet. Contact Dermaspace reception for assistance.',
  }
}

export function maskEmailForVerification(email?: string | null): string | null {
  if (!email || !email.includes('@')) return null
  const [local, domain] = email.split('@')
  if (!local || !domain) return null
  const visible = local.slice(0, Math.min(2, local.length))
  return `${visible}${'*'.repeat(Math.max(2, local.length - visible.length))}@${domain}`
}
