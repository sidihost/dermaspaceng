import {
  GIFT_CARD_ROSETTE,
  GIFT_CARD_WING,
  giftCardArtBox,
  giftCardNameSize,
  loadGiftCardArt,
  type GiftCardArtId,
} from './gift-card-art'

export interface GiftCardCanvasInput {
  surfaceHex: string
  accentHex: string
  motif: GiftCardArtId
  recipientName: string
  senderName?: string | null
  amountText: string
  editionLabel: string
  /** CSS font families already resolved from the page. */
  cardFont: string
  sansFont: string
  whiteLogo: CanvasImageSource | null
  logoAspect: number
}

/** Receipts write "NGN 50,000"; the card on screen shows the naira sign. */
export function cardAmountText(formatted: string): string {
  return formatted.replace(/^NGN\s*/, '\u20A6')
}

/**
 * Canvas ignores font-variant-numeric, so its serif amounts would use old-style
 * figures. This loads the page's own font again with lining figures switched
 * on. Falls back to the given family when the browser cannot do it.
 */
async function withLiningFigures(family: string, sample: string): Promise<string> {
  try {
    const name = family.split(',')[0].replace(/['"]/g, '').trim()
    const alias = `${name} Card Figures`
    if (![...document.fonts].some((face) => face.family.replace(/['"]/g, '') === alias)) {
      for (const sheet of document.styleSheets) {
        let rules: CSSRuleList
        try {
          rules = sheet.cssRules
        } catch {
          continue // cross-origin stylesheet
        }
        for (const rule of rules) {
          if (!(rule instanceof CSSFontFaceRule)) continue
          const get = (key: string) => rule.style.getPropertyValue(key)
          if (get('font-family').replace(/['"]/g, '').trim() !== name || get('font-style') === 'italic') continue
          const base = sheet.href ?? document.baseURI
          const src = get('src').replace(/url\("?([^")]+)"?\)/g, (_, url: string) => `url("${new URL(url, base).href}")`)
          document.fonts.add(
            new FontFace(alias, src, {
              weight: get('font-weight') || 'normal',
              unicodeRange: get('unicode-range') || 'U+0-10FFFF',
              featureSettings: '"lnum" 1',
            }),
          )
        }
      }
    }
    await document.fonts.load(`700 40px "${alias}"`, sample)
    return `"${alias}", ${family}`
  } catch {
    return family
  }
}

/** Greedy wrap to at most two lines, the way the card's line clamp does it. */
export function wrapCardName(name: string, measure: (text: string) => number, maxWidth: number): string[] {
  const lines: string[] = []
  let line = ''
  for (const word of name.trim().split(/\s+/)) {
    const next = line ? `${line} ${word}` : word
    if (line && measure(next) > maxWidth) {
      lines.push(line)
      line = word
    } else {
      line = next
    }
  }
  lines.push(line)
  if (lines.length > 2) lines.splice(1, lines.length - 1, lines.slice(1).join(' '))
  return lines.map((text) => {
    if (measure(text) <= maxWidth) return text
    let cut = text
    while (cut.length > 1 && measure(`${cut}\u2026`) > maxWidth) cut = cut.slice(0, -1)
    return `${cut.trimEnd()}\u2026`
  })
}

/**
 * Draws the front of the gift card exactly as GiftCardPreview shows it: same
 * colours, engraving, photo and site fonts. Receipts place this picture, so a
 * download never falls back to a different card.
 */
export async function renderGiftCardCanvas(input: GiftCardCanvasInput, width = 1600): Promise<HTMLCanvasElement | null> {
  const canvas = document.createElement('canvas')
  const w = width
  const h = Math.round(width / 1.586)
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const cq = w / 100 // 1cqw in GiftCardPreview
  const lavender = '#E9D5FF'

  if (document.fonts) {
    await Promise.allSettled([
      document.fonts.load(`600 40px ${input.cardFont}`, input.recipientName),
      document.fonts.load(`700 40px ${input.cardFont}`, input.amountText),
      document.fonts.load(`400 20px ${input.sansFont}`),
      document.fonts.load(`600 20px ${input.sansFont}`),
    ])
  }

  const roundedCard = (inset: number, radius: number) => {
    ctx.beginPath()
    ctx.roundRect(inset, inset, w - inset * 2, h - inset * 2, radius)
  }

  ctx.save()
  roundedCard(0, 3.4 * cq)
  ctx.clip()
  ctx.fillStyle = input.surfaceHex
  ctx.fillRect(0, 0, w, h)

  // Wing and its engraved echoes
  const wing = (offset: number) => {
    const top = GIFT_CARD_WING.top * w - offset
    const bulge = GIFT_CARD_WING.bulge * w - offset
    ctx.beginPath()
    ctx.moveTo(top, 0)
    ctx.bezierCurveTo(bulge, GIFT_CARD_WING.upper * h, bulge, GIFT_CARD_WING.lower * h, top, h)
  }
  wing(0)
  ctx.lineTo(w, h)
  ctx.lineTo(w, 0)
  ctx.closePath()
  ctx.fillStyle = input.accentHex
  ctx.fill()
  ctx.strokeStyle = lavender
  ctx.lineWidth = w * (0.6 / 360)
  for (let i = 0; i < 5; i++) {
    ctx.globalAlpha = i === 0 ? 0.6 : 0.24 - i * 0.04
    wing((i * 5 * w) / 360)
    ctx.stroke()
  }

  // Engraved lotus behind the photo
  const petal = new Path2D(GIFT_CARD_ROSETTE.petal)
  ctx.globalAlpha = GIFT_CARD_ROSETTE.opacity
  for (let i = 0; i < GIFT_CARD_ROSETTE.count; i++) {
    ctx.save()
    ctx.translate(GIFT_CARD_ROSETTE.cx * w, GIFT_CARD_ROSETTE.cy * h)
    ctx.rotate((i * 2 * Math.PI) / GIFT_CARD_ROSETTE.count)
    ctx.scale(w / 360, w / 360)
    ctx.lineWidth = GIFT_CARD_ROSETTE.strokeWidth
    ctx.stroke(petal)
    ctx.restore()
  }

  // Hairline frame
  ctx.globalAlpha = 0.32
  ctx.lineWidth = w * (0.8 / 360)
  roundedCard((7 / 360) * w, (10 / 360) * w)
  ctx.stroke()
  ctx.globalAlpha = 1

  const art = await loadGiftCardArt(input.motif, 880)
  if (art) {
    const box = giftCardArtBox(input.motif, w, h)
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(art.canvas, box.x, box.y, box.side, box.side)
  }

  // Text column
  const left = 5.8 * cq
  const maxW = 45 * cq
  if (input.whiteLogo) {
    const logoH = 6 * cq
    ctx.drawImage(input.whiteLogo, left - 0.6 * cq, 5.6 * cq, logoH * input.logoAspect, logoH)
  } else {
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `600 ${4 * cq}px ${input.cardFont}`
    ctx.fillText('DERMASPACE', left, 10 * cq)
  }

  ctx.fillStyle = lavender
  ctx.font = `400 ${2.3 * cq}px ${input.sansFont}`
  ctx.fillText('GIFT CARD', left, 14 * cq)

  const nameSize = giftCardNameSize(input.recipientName) * cq
  const nameLeading = nameSize * 1.12
  ctx.font = `600 ${nameSize}px ${input.cardFont}`
  const lines = wrapCardName(input.recipientName, (t) => ctx.measureText(t).width, maxW)
  const sender = input.senderName?.trim()
  // Centre the block between the logo and the amount, as the flex column does
  const blockH = 2.9 * cq + 1.6 * cq + lines.length * nameLeading + (sender ? 1.6 * cq + 3.8 * cq : 0)
  let y = (11.6 * cq + (h - 18.8 * cq)) / 2 - blockH / 2

  ctx.fillStyle = lavender
  ctx.font = `400 ${2.9 * cq}px ${input.sansFont}`
  ctx.fillText('PRESENTED TO', left, y + 2.5 * cq)
  y += 4.5 * cq
  ctx.fillStyle = '#FFFFFF'
  ctx.font = `600 ${nameSize}px ${input.cardFont}`
  for (const line of lines) {
    ctx.fillText(line, left, y + nameLeading * 0.8)
    y += nameLeading
  }
  if (sender) {
    y += 1.6 * cq + 2.8 * cq
    ctx.fillStyle = lavender
    ctx.font = `400 ${2.9 * cq}px ${input.sansFont}`
    ctx.fillText('From: ', left, y)
    const fromW = ctx.measureText('From: ').width
    ctx.fillStyle = '#FFFFFF'
    ctx.font = `600 ${2.9 * cq}px ${input.sansFont}`
    ctx.fillText(wrapCardName(sender.replace(/\s+/g, '\u00A0'), (t) => ctx.measureText(t).width, maxW - fromW)[0], left + fromW, y)
  }

  const amount = cardAmountText(input.amountText)
  let amountSize = (amount.length > 10 ? 6.2 : 7.8) * cq
  const figures = await withLiningFigures(input.cardFont, amount)
  const amountFont = () => {
    ctx.font = `700 ${amountSize}px ${figures}`
  }
  ctx.fillStyle = lavender
  ctx.font = `400 ${2.3 * cq}px ${input.sansFont}`
  ctx.fillText('CARD VALUE', left, h - 20.6 * cq)
  ctx.fillStyle = '#FFFFFF'
  amountFont()
  const amountW = ctx.measureText(amount).width
  if (amountW > maxW) {
    amountSize *= maxW / amountW
    amountFont()
  }
  ctx.fillText(amount, left, h - 11.6 * cq)
  ctx.fillStyle = lavender
  ctx.font = `400 ${2.7 * cq}px ${input.sansFont}`
  ctx.fillText(input.editionLabel, left, h - 6.3 * cq)
  ctx.restore()

  // Card edge
  ctx.strokeStyle = 'rgba(233,213,255,0.4)'
  ctx.lineWidth = w * (1 / 440)
  roundedCard(ctx.lineWidth / 2, 3.4 * cq)
  ctx.stroke()
  return canvas
}
