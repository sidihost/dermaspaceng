import type { GiftCardOccasionMotif } from './gift-card-templates'

export type GiftCardArtId = GiftCardOccasionMotif | 'lotus'

/**
 * Photographic cut-outs on the gift card. Each file is a square, transparent
 * WebP in /public/images/gift-card-art. The screen card, print files and receipts
 * all place it from here, so they match.
 *
 * `cx` and `size` are fractions of the card width, `cy` of the card height.
 */
export const GIFT_CARD_ART: Record<GiftCardArtId, { cx: number; cy: number; size: number }> = {
  classic: { cx: 0.775, cy: 0.53, size: 0.4 },
  birthday: { cx: 0.77, cy: 0.52, size: 0.4 },
  anniversary: { cx: 0.77, cy: 0.52, size: 0.34 },
  'thank-you': { cx: 0.77, cy: 0.52, size: 0.38 },
  'self-care': { cx: 0.77, cy: 0.52, size: 0.35 },
  wedding: { cx: 0.77, cy: 0.52, size: 0.36 },
  'mothers-day': { cx: 0.77, cy: 0.52, size: 0.36 },
  valentines: { cx: 0.77, cy: 0.52, size: 0.34 },
  'just-because': { cx: 0.77, cy: 0.51, size: 0.33 },
  christmas: { cx: 0.77, cy: 0.52, size: 0.37 },
  /** Card back: centred on the QR tile. */
  lotus: { cx: 0.77, cy: 0.5, size: 0.4 },
}

export function giftCardArtSrc(id: GiftCardArtId): string {
  return `/images/gift-card-art/${id}.webp`
}

/** Top-left corner and side of the art square inside a card of w by h. */
export function giftCardArtBox(id: GiftCardArtId, w: number, h: number) {
  const { cx, cy, size } = GIFT_CARD_ART[id]
  const side = size * w
  return { x: cx * w - side / 2, y: cy * h - side / 2, side }
}

/** Recipient name size in percent of the card width, so long names stay whole. */
export function giftCardNameSize(name: string): number {
  const length = name.trim().length
  return length > 24 ? 4.4 : length > 16 ? 5.2 : 6.6
}

/**
 * The curved right wing, as fractions of the card: start point, then two
 * bezier segments down the left edge. Shared by the PDF and canvas cards.
 */
export const GIFT_CARD_WING = {
  top: 0.578,
  bulge: 0.528,
  upper: 0.225,
  lower: 0.775,
} as const

/**
 * Fine-line lotus engraved behind the photo. The petal is in the card's
 * 360-unit space with its base at the centre of the flower.
 */
export const GIFT_CARD_ROSETTE = {
  petal: 'M0 0 C-19 -34 -13 -66 0 -82 C13 -66 19 -34 0 0 Z',
  count: 16,
  cx: 0.77,
  cy: 0.51,
  opacity: 0.34,
  strokeWidth: 0.6,
} as const

/** Decodes an artwork for canvas and PDF use. Null when it cannot be loaded. */
export async function loadGiftCardArt(
  id: GiftCardArtId,
  maxSide = 760,
): Promise<{ canvas: HTMLCanvasElement; dataUrl: string } | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4000)
  try {
    if (typeof document === 'undefined' || typeof createImageBitmap !== 'function') return null
    const res = await fetch(giftCardArtSrc(id), { mode: 'same-origin', signal: controller.signal })
    if (!res.ok) return null
    const bitmap = await createImageBitmap(await res.blob())
    const side = Math.min(maxSide, bitmap.width)
    const canvas = document.createElement('canvas')
    canvas.width = side
    canvas.height = side
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(bitmap, 0, 0, side, side)
    return { canvas, dataUrl: canvas.toDataURL('image/png') }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}
