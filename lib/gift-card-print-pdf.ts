import QRCode from 'qrcode'
import {
  findGiftCardDesignById,
  getGiftCardOccasionMeta,
  resolveOccasionMotif,
} from './gift-card-templates'
import { GIFT_CARD_ART, GIFT_CARD_ROSETTE, GIFT_CARD_WING, giftCardArtBox, loadGiftCardArt, type GiftCardArtId } from './gift-card-art'
import { buildGiftCardVerificationUrl } from './gift-card-code-helpers'

export const CR80_SPEC = {
  trimWidthMm: 85.6,
  trimHeightMm: 53.98,
  bleedMm: 3,
  safeInsetMm: 5,
  cornerRadiusMm: 3.18,
  get bleedWidthMm() {
    return Number((this.trimWidthMm + this.bleedMm * 2).toFixed(2))
  },
  get bleedHeightMm() {
    return Number((this.trimHeightMm + this.bleedMm * 2).toFixed(2))
  },
} as const

export interface Cr80BleedGeometry {
  pageWidthMm: number
  pageHeightMm: number
  bleedMm: number
  trimX: number
  trimY: number
  trimWidthMm: number
  trimHeightMm: number
  safeX: number
  safeY: number
  safeWidthMm: number
  safeHeightMm: number
}

export interface A4CutSheetGeometry {
  pageWidthMm: number
  pageHeightMm: number
  frontBleedX: number
  frontBleedY: number
  frontTrimX: number
  frontTrimY: number
  backBleedX: number
  backBleedY: number
  backTrimX: number
  backTrimY: number
  bleedWidthMm: number
  bleedHeightMm: number
  trimWidthMm: number
  trimHeightMm: number
}

export function computeCr80BleedGeometry(): Cr80BleedGeometry {
  const { trimWidthMm, trimHeightMm, bleedMm, safeInsetMm } = CR80_SPEC
  return {
    pageWidthMm: Number((trimWidthMm + bleedMm * 2).toFixed(2)),
    pageHeightMm: Number((trimHeightMm + bleedMm * 2).toFixed(2)),
    bleedMm,
    trimX: bleedMm,
    trimY: bleedMm,
    trimWidthMm,
    trimHeightMm,
    safeX: bleedMm + safeInsetMm,
    safeY: bleedMm + safeInsetMm,
    safeWidthMm: Number((trimWidthMm - safeInsetMm * 2).toFixed(2)),
    safeHeightMm: Number((trimHeightMm - safeInsetMm * 2).toFixed(2)),
  }
}

export function computeA4CutSheetGeometry(): A4CutSheetGeometry {
  const pageWidthMm = 210
  const pageHeightMm = 297
  const cr80 = computeCr80BleedGeometry()
  const centeredBleedX = Number(((pageWidthMm - cr80.pageWidthMm) / 2).toFixed(2))
  const frontBleedY = 66
  const backBleedY = 148

  return {
    pageWidthMm,
    pageHeightMm,
    frontBleedX: centeredBleedX,
    frontBleedY,
    frontTrimX: Number((centeredBleedX + cr80.bleedMm).toFixed(2)),
    frontTrimY: Number((frontBleedY + cr80.bleedMm).toFixed(2)),
    backBleedX: centeredBleedX,
    backBleedY,
    backTrimX: Number((centeredBleedX + cr80.bleedMm).toFixed(2)),
    backTrimY: Number((backBleedY + cr80.bleedMm).toFixed(2)),
    bleedWidthMm: cr80.pageWidthMm,
    bleedHeightMm: cr80.pageHeightMm,
    trimWidthMm: cr80.trimWidthMm,
    trimHeightMm: cr80.trimHeightMm,
  }
}

export function formatCardAmountForPdf(amount: number): string {
  const rounded = Math.max(0, Math.round(Number(amount) || 0))
  try {
    return `NGN ${new Intl.NumberFormat('en-NG', {
      minimumFractionDigits: 0,
      maximumFractionDigits: 0,
    }).format(rounded)}`
  } catch {
    return `NGN ${rounded}`
  }
}

export function sanitizeGiftCardPrintFilename(
  serialOrCode: string,
  format: 'press-cr80' | 'a4-sheet',
): string {
  const cleaned = (serialOrCode || 'Dermaspace')
    .trim()
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  const suffix = format === 'press-cr80' ? 'Print-CR80-Bleed' : 'A4-Cut-Sheet'
  return `Dermaspace-GiftCard-${cleaned || 'Card'}-${suffix}.pdf`
}

export interface GiftCardPrintInput {
  id: number | string
  verificationCode: string
  verificationBaseUrl?: string
  amount: number
  designId?: string | null
  designName?: string | null
  occasion?: string | null
  fontId?: string | null
  fontName?: string | null
  recipientName: string
  senderName?: string | null
  personalMessage?: string | null
  issuedAt?: string | null
}

function hexToRgb(
  hex?: string | null,
  fallback: [number, number, number] = [123, 45, 142],
): [number, number, number] {
  if (!hex || typeof hex !== 'string') return fallback
  const cleaned = hex.trim().replace(/^#/, '')
  if (/^[0-9a-fA-F]{6}$/.test(cleaned)) {
    return [
      parseInt(cleaned.slice(0, 2), 16),
      parseInt(cleaned.slice(2, 4), 16),
      parseInt(cleaned.slice(4, 6), 16),
    ]
  }
  return fallback
}

function pdfFontForCard(fontIdOrName?: string | null): 'times' | 'helvetica' | 'courier' {
  const lower = (fontIdOrName || '').toLowerCase()
  if (lower.includes('modern') || lower.includes('sans')) return 'helvetica'
  if (lower.includes('playful') || lower.includes('mono')) return 'courier'
  return 'times'
}

async function loadBrandLogos(): Promise<{
  whiteLogo: string | null
  purpleLogo: string | null
  aspect: number
}> {
  let whiteLogo: string | null = null
  let purpleLogo: string | null = null
  let aspect = 130 / 32

  try {
    const res = await fetch('/images/dermaspace-header-logo.png', {
      mode: 'same-origin',
    })
    if (!res.ok) return { whiteLogo, purpleLogo, aspect }
    const blob = await res.blob()
    if (typeof createImageBitmap !== 'function') {
      return { whiteLogo, purpleLogo, aspect }
    }
    const bitmap = await createImageBitmap(blob)
    const targetW = Math.min(bitmap.width, 720)
    const targetH = Math.max(1, Math.round((bitmap.height / bitmap.width) * targetW))
    aspect = bitmap.width / bitmap.height

    const colorCanvas = document.createElement('canvas')
    colorCanvas.width = targetW
    colorCanvas.height = targetH
    const colorCtx = colorCanvas.getContext('2d')
    if (colorCtx) {
      colorCtx.drawImage(bitmap, 0, 0, targetW, targetH)
      purpleLogo = colorCanvas.toDataURL('image/png')
    }

    const whiteCanvas = document.createElement('canvas')
    whiteCanvas.width = targetW
    whiteCanvas.height = targetH
    const whiteCtx = whiteCanvas.getContext('2d')
    if (whiteCtx) {
      whiteCtx.drawImage(bitmap, 0, 0, targetW, targetH)
      whiteCtx.globalCompositeOperation = 'source-in'
      whiteCtx.fillStyle = '#FFFFFF'
      whiteCtx.fillRect(0, 0, targetW, targetH)
      whiteLogo = whiteCanvas.toDataURL('image/png')
    }
  } catch {
    // Graceful text fallback when image decode is unavailable
  }

  return { whiteLogo, purpleLogo, aspect }
}

type JsPdfInstance = InstanceType<(typeof import('jspdf'))['jsPDF']>

function drawCropMarks(
  doc: JsPdfInstance,
  trimX: number,
  trimY: number,
  trimW: number,
  trimH: number,
  bleedMm: number,
  color: [number, number, number] = [24, 24, 27],
) {
  const offset = 0.6
  const markLen = Math.max(1.8, bleedMm - offset)
  doc.setDrawColor(...color)
  doc.setLineWidth(0.18)

  // Top-left
  doc.line(trimX - bleedMm, trimY, trimX - offset, trimY)
  doc.line(trimX, trimY - bleedMm, trimX, trimY - offset)
  // Top-right
  doc.line(trimX + trimW + offset, trimY, trimX + trimW + bleedMm, trimY)
  doc.line(trimX + trimW, trimY - bleedMm, trimX + trimW, trimY - offset)
  // Bottom-left
  doc.line(trimX - bleedMm, trimY + trimH, trimX - offset, trimY + trimH)
  doc.line(trimX, trimY + trimH + offset, trimX, trimY + trimH + markLen + offset)
  // Bottom-right
  doc.line(
    trimX + trimW + offset,
    trimY + trimH,
    trimX + trimW + bleedMm,
    trimY + trimH,
  )
  doc.line(
    trimX + trimW,
    trimY + trimH + offset,
    trimX + trimW,
    trimY + trimH + markLen + offset,
  )
}

/**
 * Colour, curved wing, engraved lines, frame and photo. Both sides use it.
 * The wing and photo run out to the bleed edge; everything else stays in trim.
 */
function drawCardSurface(
  doc: JsPdfInstance,
  bleedX: number,
  bleedY: number,
  trimX: number,
  trimY: number,
  surfaceRgb: [number, number, number],
  accentRgb: [number, number, number],
  artId: GiftCardArtId,
  art: string | null,
) {
  const { bleedWidthMm: bw, bleedHeightMm: bh, trimWidthMm: tw, trimHeightMm: th } = CR80_SPEC
  doc.setFillColor(...surfaceRgb)
  doc.rect(bleedX, bleedY, bw, bh, 'F')

  const { top, bulge, upper, lower } = GIFT_CARD_WING
  const topX = trimX + top * tw
  const bend = (bulge - top) * tw
  const right = bleedX + bw - topX
  doc.setFillColor(...accentRgb)
  doc.lines(
    [
      [right, 0],
      [0, bh],
      [-right, 0],
      [bend, (lower - 1) * bh, bend, (upper - 1) * bh, 0, -bh],
    ],
    topX,
    bleedY,
    [1, 1],
    'F',
    true,
  )
  const mix = (t: number) =>
    surfaceRgb.map((c, i) => Math.round(c + ([233, 213, 255][i] - c) * t)) as [number, number, number]
  doc.setLineWidth(0.15)
  for (let i = 4; i >= 0; i--) {
    doc.setDrawColor(...mix(i === 0 ? 0.6 : 0.24 - i * 0.04))
    doc.lines([[bend, upper * bh, bend, lower * bh, 0, bh]], topX - i * 1.2, bleedY, [1, 1], 'S')
  }
  // Engraved lotus behind the photo, over the wing colour
  doc.setDrawColor(...(accentRgb.map((c, i) => Math.round(c + ([233, 213, 255][i] - c) * GIFT_CARD_ROSETTE.opacity)) as [number, number, number]))
  const [, , c1x, c1y, c2x, c2y, tipX, tipY, c3x, c3y, c4x, c4y] = (GIFT_CARD_ROSETTE.petal.match(/-?\d+/g) ?? []).map((n) => (Number(n) * tw) / 360)
  for (let i = 0; i < GIFT_CARD_ROSETTE.count; i++) {
    const a = (i * 2 * Math.PI) / GIFT_CARD_ROSETTE.count
    const turn = (x: number, y: number) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)]
    const tip = turn(tipX, tipY)
    const from = (x: number, y: number) => turn(x, y).map((v, k) => v - tip[k])
    doc.lines(
      [
        [...turn(c1x, c1y), ...turn(c2x, c2y), ...tip],
        [...from(c3x, c3y), ...from(c4x, c4y), ...from(0, 0)],
      ],
      trimX + GIFT_CARD_ROSETTE.cx * tw,
      trimY + GIFT_CARD_ROSETTE.cy * th,
      [1, 1],
      'S',
      true,
    )
  }
  doc.setDrawColor(...mix(0.4))
  doc.setLineWidth(0.2)
  doc.roundedRect(trimX + 2, trimY + 2, tw - 4, th - 4, 2.2, 2.2, 'S')

  if (!art) return
  const box = giftCardArtBox(artId, tw, th)
  doc.saveGraphicsState()
  doc.rect(bleedX, bleedY, bw, bh, null)
  doc.clip()
  doc.discardPath()
  doc.addImage(art, 'PNG', trimX + box.x, trimY + box.y, box.side, box.side, artId, 'FAST')
  doc.restoreGraphicsState()
}

/** Largest size up to `size` at which `text` fits on one line of `maxW`. */
function fitFontSize(doc: JsPdfInstance, text: string, size: number, maxW: number): number {
  doc.setFontSize(size)
  const w = doc.getTextWidth(text)
  return w > maxW ? (size * maxW) / w : size
}

function motifForInput(input: GiftCardPrintInput) {
  return resolveOccasionMotif(input.occasion, findGiftCardDesignById(input.designId || input.designName).id)
}

function renderCardFrontAt(
  doc: JsPdfInstance,
  bleedX: number,
  bleedY: number,
  trimX: number,
  trimY: number,
  input: GiftCardPrintInput,
  whiteLogo: string | null,
  logoAspect: number,
  art: string | null,
) {
  const design = findGiftCardDesignById(input.designId || input.designName)
  const occasionMeta = getGiftCardOccasionMeta(input.occasion)
  const motif = motifForInput(input)
  const surfaceRgb = hexToRgb(design.surfaceHex, [123, 45, 142])
  const accentRgb = hexToRgb(design.accentHex, [155, 77, 176])
  const cardFont = pdfFontForCard(input.fontId || input.fontName)
  const lavender: [number, number, number] = [233, 213, 255]
  drawCardSurface(doc, bleedX, bleedY, trimX, trimY, surfaceRgb, accentRgb, motif, art)

  // Text column, inside the safe margin and clear of the photo
  const safeX = trimX + CR80_SPEC.safeInsetMm
  const maxW = CR80_SPEC.trimWidthMm * 0.45
  if (whiteLogo) {
    const logoH = 5.2
    doc.addImage(whiteLogo, 'PNG', safeX, trimY + 5, Math.min(logoH * logoAspect, 27), logoH, undefined, 'FAST')
  } else {
    doc.setFont('times', 'bold')
    doc.setFontSize(9.5)
    doc.setTextColor(255, 255, 255)
    doc.text('DERMASPACE', safeX, trimY + 8.9)
  }

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(6.6)
  doc.setTextColor(...lavender)
  doc.setFontSize(5.5)
  doc.text('GIFT CARD', safeX, trimY + 12)
  doc.setFontSize(6.6)
  doc.text('PRESENTED TO', safeX, trimY + 20)

  const name = (input.recipientName || 'Recipient').trim()
  doc.setFont(cardFont, 'bold')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(name.length > 16 ? 12 : 15)
  const nameLines: string[] = doc.splitTextToSize(name, maxW).slice(0, 2)
  const nameLeading = name.length > 16 ? 4.8 : 5.8
  nameLines.forEach((line, i) => doc.text(line, safeX, trimY + 25.6 + i * nameLeading))
  if (input.senderName?.trim()) {
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(6.6)
    doc.setTextColor(...lavender)
    const sender: string[] = doc.splitTextToSize(`From: ${input.senderName.trim()}`, maxW)
    doc.text(sender[0], safeX, trimY + 25.6 + (nameLines.length - 1) * nameLeading + 4.2)
  }

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(5.2)
  doc.setTextColor(...lavender)
  doc.text('CARD VALUE', safeX, trimY + 38)
  const amount = formatCardAmountForPdf(input.amount)
  doc.setFont(cardFont, 'bold')
  doc.setTextColor(255, 255, 255)
  doc.setFontSize(fitFontSize(doc, amount, 17, maxW))
  doc.text(amount, safeX, trimY + 44.6)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(...lavender)
  const edition = occasionMeta.editionLabel.toUpperCase()
  doc.setFontSize(fitFontSize(doc, edition, 6.2, maxW))
  doc.text(edition, safeX, trimY + 48.6)
}

function renderCardBackAt(
  doc: JsPdfInstance,
  bleedX: number,
  bleedY: number,
  trimX: number,
  trimY: number,
  input: GiftCardPrintInput,
  whiteLogo: string | null,
  logoAspect: number,
  qrDataUrl: string,
  art: string | null,
) {
  const { trimWidthMm, trimHeightMm } = CR80_SPEC
  const design = findGiftCardDesignById(input.designId || input.designName)
  const surfaceRgb = hexToRgb(design.surfaceHex, [123, 45, 142])
  const accentRgb = hexToRgb(design.accentHex, [155, 77, 176])
  const cardFont = pdfFontForCard(input.fontId || input.fontName)
  const lavender: [number, number, number] = [233, 213, 255]
  const softWhite: [number, number, number] = [248, 240, 252]

  // 1. Same surface as the front, with the lotus in place of the occasion photo
  drawCardSurface(doc, bleedX, bleedY, trimX, trimY, surfaceRgb, accentRgb, 'lotus', art)

  const safeX = trimX + CR80_SPEC.safeInsetMm
  const leftColW = trimWidthMm * 0.44

  // 2. QR tile on the lotus, ringed in the card colour so the pale petals stay clear of it
  const qrX = trimX + trimWidthMm * GIFT_CARD_ART.lotus.cx
  const qrY = trimY + trimHeightMm * GIFT_CARD_ART.lotus.cy
  const tile = 20.4
  const ring = tile + 1.6
  const qrSize = 18.8
  doc.setFillColor(...surfaceRgb)
  doc.roundedRect(qrX - ring / 2, qrY - ring / 2, ring, ring, 2.4, 2.4, 'F')
  doc.setFillColor(255, 255, 255)
  doc.roundedRect(qrX - tile / 2, qrY - tile / 2, tile, tile, 1.8, 1.8, 'F')
  doc.addImage(qrDataUrl, 'PNG', qrX - qrSize / 2, qrY - qrSize / 2, qrSize, qrSize, undefined, 'FAST')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(4.7)
  doc.setTextColor(...lavender)
  doc.text('SCAN TO VERIFY', qrX, qrY + ring / 2 + 3, { align: 'center' })

  // 3. Top row
  if (whiteLogo) {
    const logoH = 4.6
    doc.addImage(whiteLogo, 'PNG', safeX, trimY + 4.4, Math.min(logoH * logoAspect, 23), logoH, undefined, 'FAST')
  } else {
    doc.setFont('times', 'bold')
    doc.setFontSize(8.5)
    doc.setTextColor(255, 255, 255)
    doc.text('DERMASPACE', safeX, trimY + 7.9)
  }
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(4.9)
  doc.setTextColor(...lavender)
  doc.text('AUTHORIZED GIFT CARD', safeX, trimY + 10.5)
  if (input.personalMessage?.trim()) {
    doc.setFontSize(4.8)
    doc.text('PERSONAL NOTE', safeX, trimY + 13.5)
  }
  // 4. Personal note, set larger when it is short
  const note =
    input.personalMessage?.trim() ||
    'An invitation to rest, restore, and glow at Dermaspace Esthetic & Wellness Centre.'
  const [notePt, noteLeading, noteLines] =
    note.length <= 60 ? [8, 3.5, 4] : note.length <= 130 ? [6.5, 2.8, 5] : [5.5, 2.3, 6]
  doc.setFont(cardFont, 'normal')
  doc.setFontSize(notePt)
  doc.setTextColor(255, 255, 255)
  const allLines: string[] = doc.splitTextToSize(`"${note}"`, leftColW)
  const lines = allLines.slice(0, noteLines)
  if (allLines.length > noteLines) {
    lines[noteLines - 1] = `${lines[noteLines - 1].replace(/\W*\s*\S+$/, '')}..."`
  }
  const noteY = trimY + 17
  lines.forEach((line, i) => doc.text(line, safeX, noteY + i * noteLeading))
  if (input.senderName?.trim()) {
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(5.8)
    doc.setTextColor(...lavender)
    const sender: string[] = doc.splitTextToSize(`— ${input.senderName.trim()}`, leftColW)
    doc.text(sender[0], safeX, noteY + (lines.length - 1) * noteLeading + 3.6)
  }

  // 5. Code and redemption terms
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7)
  doc.setTextColor(255, 255, 255)
  doc.text(input.verificationCode, safeX, trimY + 36.4)
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(5)
  doc.setTextColor(...softWhite)
  doc.setFontSize(4.7)
  doc.text('HOW TO REDEEM', safeX, trimY + 39)
  doc.setFontSize(4.2)
  doc.text('Present card at Victoria Island or Ikoyi reception.', safeX, trimY + 41.2)
  doc.text('Valid on all spa treatments · Never expires.', safeX, trimY + 43.2)

  // 6. Branch footer
  const ruleY = trimY + trimHeightMm - 10.6
  doc.setDrawColor(...lavender)
  doc.setLineWidth(0.16)
  doc.line(safeX, ruleY, safeX + leftColW, ruleY)
  doc.setFontSize(4.3)
  doc.text('237B Muri Okunola St, VI  ·  9 Agbeke Rotinwa Cl, Ikoyi', safeX, ruleY + 2.7)
  doc.setFont('helvetica', 'bold')
  doc.setTextColor(255, 255, 255)
  doc.text('dermaspaceng.com', safeX, ruleY + 5)
}

async function createHighResQrPng(verificationUrl: string): Promise<string> {
  return QRCode.toDataURL(verificationUrl, {
    width: 512,
    margin: 1,
    errorCorrectionLevel: 'H',
    color: {
      dark: '#1a0d1f',
      light: '#FFFFFF',
    },
  })
}

export async function generateGiftCardPrintShopPdfBlob(
  input: GiftCardPrintInput,
): Promise<{ blob: Blob; filename: string; verificationUrl: string }> {
  const { jsPDF } = await import('jspdf')
  const cr80 = computeCr80BleedGeometry()
  const baseUrl =
    input.verificationBaseUrl ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://dermaspaceng.com')
  const verificationUrl = buildGiftCardVerificationUrl(baseUrl, input.verificationCode)

  const [{ whiteLogo, aspect }, qrDataUrl, frontArt, backArt] = await Promise.all([
    loadBrandLogos(),
    createHighResQrPng(verificationUrl),
    loadGiftCardArt(motifForInput(input), 880),
    loadGiftCardArt('lotus', 880),
  ])

  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [cr80.pageWidthMm, cr80.pageHeightMm],
    compress: true,
  })

  // Page 1: Print-Ready Front (Full Bleed + Corner Trim Marks)
  renderCardFrontAt(
    doc,
    0,
    0,
    cr80.trimX,
    cr80.trimY,
    input,
    whiteLogo,
    aspect,
    frontArt?.dataUrl ?? null,
  )
  drawCropMarks(
    doc,
    cr80.trimX,
    cr80.trimY,
    cr80.trimWidthMm,
    cr80.trimHeightMm,
    cr80.bleedMm,
    [255, 255, 255],
  )

  // Page 2: Print-Ready Back with Scannable QR (Full Bleed + Corner Trim Marks)
  doc.addPage([cr80.pageWidthMm, cr80.pageHeightMm], 'landscape')
  renderCardBackAt(
    doc,
    0,
    0,
    cr80.trimX,
    cr80.trimY,
    input,
    whiteLogo,
    aspect,
    qrDataUrl,
    backArt?.dataUrl ?? null,
  )
  drawCropMarks(
    doc,
    cr80.trimX,
    cr80.trimY,
    cr80.trimWidthMm,
    cr80.trimHeightMm,
    cr80.bleedMm,
    [255, 255, 255],
  )

  const filename = sanitizeGiftCardPrintFilename(input.verificationCode, 'press-cr80')
  return {
    blob: doc.output('blob'),
    filename,
    verificationUrl,
  }
}

export async function generateGiftCardA4CutSheetPdfBlob(
  input: GiftCardPrintInput,
): Promise<{ blob: Blob; filename: string; verificationUrl: string }> {
  const { jsPDF } = await import('jspdf')
  const sheet = computeA4CutSheetGeometry()
  const baseUrl =
    input.verificationBaseUrl ||
    (typeof window !== 'undefined' ? window.location.origin : 'https://dermaspaceng.com')
  const verificationUrl = buildGiftCardVerificationUrl(baseUrl, input.verificationCode)

  const [{ whiteLogo, purpleLogo, aspect }, qrDataUrl, frontArt, backArt] = await Promise.all([
    loadBrandLogos(),
    createHighResQrPng(verificationUrl),
    loadGiftCardArt(motifForInput(input), 880),
    loadGiftCardArt('lotus', 880),
  ])

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  })

  const marginX = 18
  const contentW = sheet.pageWidthMm - marginX * 2
  const brandDeep: [number, number, number] = [74, 21, 88]
  const brandPurple: [number, number, number] = [123, 45, 142]
  const softLavenderLine: [number, number, number] = [233, 213, 255]
  const borderGray: [number, number, number] = [228, 228, 231]
  const softLavender: [number, number, number] = [250, 246, 251]
  const textDark: [number, number, number] = [26, 13, 31]
  const mutedGray: [number, number, number] = [107, 114, 128]

  // Top brand stripe
  doc.setFillColor(...brandDeep)
  doc.rect(0, 0, sheet.pageWidthMm, 2.5, 'F')
  doc.setFillColor(...softLavenderLine)
  doc.rect(0, 2.5, sheet.pageWidthMm, 0.7, 'F')

  // Header masthead
  if (purpleLogo) {
    const logoH = 10
    const logoW = Math.min(logoH * aspect, 52)
    doc.addImage(purpleLogo, 'PNG', marginX, 12, logoW, logoH, undefined, 'FAST')
  } else {
    doc.setFont('times', 'bold')
    doc.setFontSize(16)
    doc.setTextColor(...brandPurple)
    doc.text('Dermaspace', marginX, 20)
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8.5)
  doc.setTextColor(...brandPurple)
  doc.text('PRINT-READY GIFT CARD PRODUCTION SHEET', sheet.pageWidthMm - marginX, 15.5, {
    align: 'right',
  })
  doc.setFont('helvetica', 'normal')
  doc.setFontSize(8)
  doc.setTextColor(...mutedGray)
  doc.text(
    'Print at 100% / Actual Size · CR80 Standard (85.6 × 53.98 mm) · 3 mm Bleed',
    sheet.pageWidthMm - marginX,
    20.5,
    { align: 'right' },
  )

  // Production Spec Card
  doc.setFillColor(...softLavender)
  doc.setDrawColor(...borderGray)
  doc.setLineWidth(0.3)
  doc.roundedRect(marginX, 28, contentW, 24, 2.5, 2.5, 'FD')

  const design = findGiftCardDesignById(input.designId || input.designName)
  const specCols = [
    { label: 'SERIAL / VERIFY CODE', value: input.verificationCode, mono: true },
    { label: 'RECIPIENT', value: input.recipientName || 'Recipient', mono: false },
    { label: 'CARD VALUE', value: formatCardAmountForPdf(input.amount), mono: false },
    { label: 'THEME & STOCK', value: `${design.name} · 350–400gsm Silk`, mono: false },
  ]
  const colW = contentW / 4
  specCols.forEach((col, idx) => {
    const cx = marginX + idx * colW + 4
    if (idx > 0) {
      doc.setDrawColor(...borderGray)
      doc.line(marginX + idx * colW, 32, marginX + idx * colW, 48)
    }
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(6.2)
    doc.setTextColor(...mutedGray)
    doc.text(col.label, cx, 36.5)

    doc.setFont(col.mono ? 'courier' : 'helvetica', 'bold')
    doc.setFontSize(8.2)
    doc.setTextColor(...textDark)
    doc.text(col.value, cx, 43, { maxWidth: colW - 8 })
  })

  // Side 1 Label + Front Card (1:1 Physical Scale with Bleed & Crop Marks)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...brandDeep)
  doc.text('SIDE 1 — FRONT ARTWORK (1:1 ACTUAL PRINT SCALE)', sheet.pageWidthMm / 2, 61, {
    align: 'center',
  })

  renderCardFrontAt(
    doc,
    sheet.frontBleedX,
    sheet.frontBleedY,
    sheet.frontTrimX,
    sheet.frontTrimY,
    input,
    whiteLogo,
    aspect,
    frontArt?.dataUrl ?? null,
  )
  drawCropMarks(
    doc,
    sheet.frontTrimX,
    sheet.frontTrimY,
    sheet.trimWidthMm,
    sheet.trimHeightMm,
    CR80_SPEC.bleedMm,
    [24, 24, 27],
  )
  // Subtle dashed cut-line guide outside card for manual cutting
  doc.setDrawColor(160, 160, 170)
  doc.setLineDashPattern([1.2, 1.2], 0)
  doc.setLineWidth(0.18)
  doc.rect(
    sheet.frontTrimX,
    sheet.frontTrimY,
    sheet.trimWidthMm,
    sheet.trimHeightMm,
    'S',
  )
  doc.setLineDashPattern([], 0)

  // Side 2 Label + Back Card (1:1 Physical Scale with Bleed & Crop Marks)
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(8)
  doc.setTextColor(...brandDeep)
  doc.text(
    'SIDE 2 — BACK ARTWORK & SCANNABLE QR VERIFICATION (1:1 ACTUAL PRINT SCALE)',
    sheet.pageWidthMm / 2,
    143,
    { align: 'center' },
  )

  renderCardBackAt(
    doc,
    sheet.backBleedX,
    sheet.backBleedY,
    sheet.backTrimX,
    sheet.backTrimY,
    input,
    whiteLogo,
    aspect,
    qrDataUrl,
    backArt?.dataUrl ?? null,
  )
  drawCropMarks(
    doc,
    sheet.backTrimX,
    sheet.backTrimY,
    sheet.trimWidthMm,
    sheet.trimHeightMm,
    CR80_SPEC.bleedMm,
    [255, 255, 255],
  )
  doc.setDrawColor(160, 160, 170)
  doc.setLineDashPattern([1.2, 1.2], 0)
  doc.setLineWidth(0.18)
  doc.rect(
    sheet.backTrimX,
    sheet.backTrimY,
    sheet.trimWidthMm,
    sheet.trimHeightMm,
    'S',
  )
  doc.setLineDashPattern([], 0)

  // Print Shop Instructions & QR URL Box
  const footerBoxY = 224
  doc.setFillColor(255, 255, 255)
  doc.setDrawColor(...borderGray)
  doc.setLineWidth(0.3)
  doc.roundedRect(marginX, footerBoxY, contentW, 48, 2.5, 2.5, 'FD')

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(7.5)
  doc.setTextColor(...brandPurple)
  doc.text('PRINT HOUSE SPECIFICATIONS & VERIFICATION AUDIT', marginX + 6, footerBoxY + 8)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7.8)
  doc.setTextColor(...textDark)
  const instructions = [
    '1. Trim Size: Standard CR80 (85.6 × 53.98 mm / 3.375" × 2.125") with 3.18 mm corner radius.',
    '2. Bleed & Safe Zone: 3.0 mm full-bleed background included; all critical text/QR inside 5.0 mm safe zone.',
    '3. Recommended Stock: 350–400 gsm Silk/Matte laminated cardstock (or 760µm PVC card) — print at 100% scale.',
    `4. Live QR Verification Target: ${verificationUrl}`,
  ]
  instructions.forEach((line, idx) => {
    doc.text(line, marginX + 6, footerBoxY + 16 + idx * 6.5, {
      maxWidth: contentW - 12,
    })
  })

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(7)
  doc.setTextColor(...mutedGray)
  doc.text(
    'Dermaspace Esthetic & Wellness Centre · 237B Muri Okunola St, VI · 9 Agbeke Rotinwa Cl, Ikoyi · dermaspaceng.com',
    sheet.pageWidthMm / 2,
    284,
    { align: 'center' },
  )

  const filename = sanitizeGiftCardPrintFilename(input.verificationCode, 'a4-sheet')
  return {
    blob: doc.output('blob'),
    filename,
    verificationUrl,
  }
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  setTimeout(() => URL.revokeObjectURL(url), 1500)
}
