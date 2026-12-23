import type { GiftCardOccasionMotif } from './gift-card-templates'

export type GiftCardArtId = GiftCardOccasionMotif | 'lotus'

/**
 * Photographic cut-outs on the gift card. Each file is a square, transparent
 * WebP in /public/images/gift-cards. The screen card, print files and receipts
 * all place it from here, so they match.
 *
 * `cx` and `size` are fractions of the card width, `cy` of the card height.
 */
export const GIFT_CARD_ART: Record<GiftCardArtId, { cx: number; cy: number; size: number }> = {
  classic: { cx: 0.8, cy: 0.54, size: 0.56 },
  birthday: { cx: 0.76, cy: 0.52, size: 0.55 },
  anniversary: { cx: 0.752, cy: 0.52, size: 0.45 },
  'thank-you': { cx: 0.752, cy: 0.52, size: 0.5 },
  'self-care': { cx: 0.745, cy: 0.53, size: 0.47 },
  wedding: { cx: 0.84, cy: 0.52, size: 0.63 },
  'mothers-day': { cx: 0.84, cy: 0.52, size: 0.64 },
  valentines: { cx: 0.75, cy: 0.52, size: 0.46 },
  'just-because': { cx: 0.75, cy: 0.51, size: 0.46 },
  christmas: { cx: 0.8, cy: 0.5, size: 0.58 },
  /** Card back: centred on the QR tile. */
  lotus: { cx: 0.755, cy: 0.5, size: 0.47 },
}

export function giftCardArtSrc(id: GiftCardArtId): string {
  return `/images/gift-cards/${id}.webp`
}

/** Top-left corner and side of the art square inside a card of w by h. */
export function giftCardArtBox(id: GiftCardArtId, w: number, h: number) {
  const { cx, cy, size } = GIFT_CARD_ART[id]
  const side = size * w
  return { x: cx * w - side / 2, y: cy * h - side / 2, side }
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
