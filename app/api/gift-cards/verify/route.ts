import { NextRequest, NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { isDatabaseConfigured, query } from '@/lib/db'
import { ensureGiftCardSchema, type GiftCardRequestRecord } from '@/lib/gift-cards'
import {
  canRoleVerifyGiftCard,
  evaluateGiftCardRedemptionState,
  extractGiftCardCodeFromScan,
  formatGiftCardSerial,
  maskEmailForVerification,
  verifyGiftCardCodeSignature,
} from '@/lib/gift-card-verification'
import {
  findGiftCardDesignById,
  findGiftCardFontById,
} from '@/lib/gift-card-templates'

export const dynamic = 'force-dynamic'

const NO_STORE_HEADERS = {
  'Cache-Control': 'private, no-store, max-age=0',
}

export async function GET(req: NextRequest) {
  try {
    const user = await getCurrentUser()
    if (!user) {
      return NextResponse.json(
        {
          valid: false,
          state: 'unauthorized',
          headline: 'Sign In Required',
          summary:
            'Only authorized Dermaspace administrators and reception staff can verify gift cards.',
        },
        { status: 401, headers: NO_STORE_HEADERS },
      )
    }

    if (!canRoleVerifyGiftCard(user.role, user.is_active)) {
      return NextResponse.json(
        {
          valid: false,
          state: 'forbidden',
          headline: 'Admin & Staff Access Only',
          summary:
            'Gift card verification is restricted to authorized Dermaspace administrators and staff.',
        },
        { status: 403, headers: NO_STORE_HEADERS },
      )
    }

    const rawParam = req.nextUrl.searchParams.get('code') || ''
    const rawCode = extractGiftCardCodeFromScan(rawParam)
    if (!rawCode) {
      return NextResponse.json(
        {
          valid: false,
          state: 'invalid_code',
          headline: 'No Gift Card Code Provided',
          summary: 'Enter or scan a Dermaspace gift card code (for example DSGC-00012-XXXXXXXXXX).',
        },
        { status: 400 },
      )
    }

    const sigCheck = verifyGiftCardCodeSignature(rawCode)
    if (
      !sigCheck.validSyntax ||
      (!sigCheck.requiresRecordLookup && (!sigCheck.validSignature || !sigCheck.id))
    ) {
      return NextResponse.json(
        {
          valid: false,
          state: 'invalid_code',
          code: sigCheck.normalized || rawCode.trim().toUpperCase(),
          headline: 'Unverified Gift Card Code',
          summary:
            'This code does not match a valid Dermaspace gift card security signature. Check the code on the back of the card or contact reception.',
        },
        { status: 400 },
      )
    }

    if (!isDatabaseConfigured()) {
      return NextResponse.json(
        {
          valid: false,
          state: 'not_found',
          code: sigCheck.normalized,
          headline: 'Verification Service Unavailable',
          summary:
            'Live gift card verification database is not connected in this preview environment.',
        },
        { status: 503 },
      )
    }

    await ensureGiftCardSchema()

    let record: (GiftCardRequestRecord & { used_by_name?: string | null }) | undefined
    if (sigCheck.kind === 'uuid' && sigCheck.serialPrefix) {
      const candidates = await query<GiftCardRequestRecord & { used_by_name?: string | null }>(
        `SELECT g.id, g.amount, g.design, g.design_name, g.occasion, g.font, g.font_name,
                g.recipient_name, g.recipient_email, g.sender_name,
                g.status, g.payment_status, g.invoice_number, g.created_at,
                g.used_at, g.used_location,
                NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), '') AS used_by_name
           FROM gift_card_requests g
           LEFT JOIN users u ON CAST(u.id AS TEXT) = CAST(g.used_by AS TEXT)
          WHERE REPLACE(UPPER(g.id::text), '-', '') LIKE $1
          LIMIT 10`,
        [`${sigCheck.serialPrefix}%`],
      )
      if (candidates.rows.length > 0) {
        record = candidates.rows.find(
          (row) => verifyGiftCardCodeSignature(rawCode, undefined, row.id).validSignature,
        )
        if (!record) {
          return NextResponse.json(
            {
              valid: false,
              state: 'invalid_code',
              code: sigCheck.normalized,
              headline: 'Unverified Gift Card Code',
              summary:
                'This code does not match a valid Dermaspace gift card security signature. Check the code on the back of the card or contact reception.',
            },
            { status: 400 },
          )
        }
      }
    } else {
      const result = await query<GiftCardRequestRecord & { used_by_name?: string | null }>(
        `SELECT g.id, g.amount, g.design, g.design_name, g.occasion, g.font, g.font_name,
                g.recipient_name, g.recipient_email, g.sender_name,
                g.status, g.payment_status, g.invoice_number, g.created_at,
                g.used_at, g.used_location,
                NULLIF(TRIM(CONCAT(u.first_name, ' ', u.last_name)), '') AS used_by_name
           FROM gift_card_requests g
           LEFT JOIN users u ON CAST(u.id AS TEXT) = CAST(g.used_by AS TEXT)
          WHERE g.id::text = $1::text
          LIMIT 1`,
        [String(sigCheck.id)],
      )
      record = result.rows[0]
    }

    if (!record) {
      return NextResponse.json(
        {
          valid: false,
          state: 'not_found',
          code: sigCheck.normalized,
          headline: 'Gift Card Not Found',
          summary:
            'No active gift card order was found matching this code. Please confirm with Dermaspace reception.',
        },
        { status: 404 },
      )
    }

    const evaluation = evaluateGiftCardRedemptionState({
      status: record.status,
      paymentStatus: record.payment_status,
      usedAt: record.used_at,
      usedByName: record.used_by_name,
      usedLocation: record.used_location,
    })
    const resolvedDesign = findGiftCardDesignById(record.design || record.design_name)
    const resolvedFont = findGiftCardFontById(record.font || record.font_name)

    return NextResponse.json({
      valid: evaluation.isValidForRedemption,
      state: evaluation.state,
      headline: evaluation.headline,
      summary: evaluation.summary,
      card: {
        id: record.id,
        serial: formatGiftCardSerial(record.id),
        verificationCode: sigCheck.normalized,
        amount: Number(record.amount) || 0,
        recipientName: record.recipient_name,
        recipientEmailMasked: maskEmailForVerification(record.recipient_email),
        senderName: record.sender_name || null,
        occasion: record.occasion || 'Gift Card',
        design: resolvedDesign.id,
        designName: record.design_name || resolvedDesign.name,
        font: resolvedFont.id,
        fontName: record.font_name || resolvedFont.name,
        status: record.status || 'pending',
        paymentStatus: record.payment_status || 'unpaid',
        invoiceNumber: record.invoice_number || null,
        issuedAt: record.created_at,
        usedAt: record.used_at || null,
        usedByName: record.used_at ? record.used_by_name || null : null,
        usedLocation: record.used_at ? record.used_location || null : null,
        validLocations: [
          'Victoria Island — 237B Muri Okunola Street',
          'Ikoyi — 9 Agbeke Rotinwa Close',
        ],
      },
    })
  } catch (error) {
    console.error('[GET /api/gift-cards/verify] error:', error)
    return NextResponse.json(
      {
        valid: false,
        state: 'not_found',
        headline: 'Verification Error',
        summary: 'Unable to verify this gift card right now. Please try again in a moment.',
      },
      { status: 500 },
    )
  }
}
