'use client'

import { useEffect, useState } from 'react'
import Image from 'next/image'
import QRCode from 'qrcode'
import {
  Award,
  Cake,
  Flower2,
  Gem,
  Gift,
  Heart,
  Leaf,
  Snowflake,
} from 'lucide-react'
import {
  getGiftCardOccasionMeta,
  resolveOccasionMotif,
  type GiftCardDesign,
  type GiftCardOccasionMotif,
} from '@/lib/gift-card-templates'
import { GIFT_CARD_ART, GIFT_CARD_ROSETTE, giftCardArtSrc, giftCardNameSize, type GiftCardArtId } from '@/lib/gift-card-art'

interface GiftCardPreviewProps {
  design: GiftCardDesign
  amountText: string
  recipientName?: string | null
  senderName?: string | null
  occasion?: string | null
  fontClassName?: string
  showStack?: boolean
  className?: string
}

/** Card surface: the curved wing, a fine engraved echo of it, and a hairline frame. */
function CardSurface({ accentHex }: { accentHex: string }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 360 227"
      fill="none"
      preserveAspectRatio="none"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      <path d="M208 0 H360 V227 H208 C190 176 190 51 208 0 Z" fill={accentHex} />
      <g stroke="#E9D5FF" strokeWidth="0.6">
        {[0, 1, 2, 3, 4].map((i) => (
          <path
            key={i}
            d={`M${208 - i * 5} 0 C${190 - i * 5} 51 ${190 - i * 5} 176 ${208 - i * 5} 227`}
            strokeOpacity={i === 0 ? 0.6 : 0.24 - i * 0.04}
          />
        ))}
      </g>
      <g stroke="#E9D5FF" strokeOpacity={GIFT_CARD_ROSETTE.opacity} strokeWidth={GIFT_CARD_ROSETTE.strokeWidth}>
        {Array.from({ length: GIFT_CARD_ROSETTE.count }, (_, i) => (
          <path
            key={i}
            d={GIFT_CARD_ROSETTE.petal}
            transform={`translate(${GIFT_CARD_ROSETTE.cx * 360} ${GIFT_CARD_ROSETTE.cy * 227}) rotate(${(i * 360) / GIFT_CARD_ROSETTE.count})`}
          />
        ))}
      </g>
      <rect x="7" y="7" width="346" height="213" rx="10" stroke="#E9D5FF" strokeOpacity="0.32" strokeWidth="0.8" />
    </svg>
  )
}

/** Photographic cut-out, placed from the shared table in lib/gift-card-art. */
function CardArt({ id }: { id: GiftCardArtId }) {
  const { cx, cy, size } = GIFT_CARD_ART[id]
  return (
    <Image
      src={giftCardArtSrc(id)}
      alt=""
      width={880}
      height={880}
      sizes="(min-width: 1024px) 420px, 60vw"
      draggable={false}
      className="pointer-events-none absolute aspect-square max-w-none -translate-x-1/2 -translate-y-1/2 select-none"
      style={{ left: `${cx * 100}%`, top: `${cy * 100}%`, width: `${size * 100}%`, height: 'auto' }}
    />
  )
}

function CardLogo() {
  return (
    <Image
      src="/images/dermaspace-header-logo.png"
      alt="Dermaspace"
      width={118}
      height={32}
      referrerPolicy="no-referrer"
      className="-ml-[0.6cqw] h-[6cqw] w-auto self-start object-contain brightness-0 invert"
    />
  )
}

export function getOccasionBadgeIcon(motif: GiftCardOccasionMotif) {
  switch (motif) {
    case 'christmas':
      return Snowflake
    case 'birthday':
      return Cake
    case 'anniversary':
      return Gem
    case 'thank-you':
      return Flower2
    case 'self-care':
      return Leaf
    case 'wedding':
      return Award
    case 'mothers-day':
      return Flower2
    case 'valentines':
      return Heart
    case 'just-because':
      return Gift
    case 'classic':
    default:
      return Gift
  }
}

export function GiftCardPreview({
  design,
  amountText,
  recipientName,
  senderName,
  occasion,
  fontClassName = 'font-serif',
  showStack = true,
  className = '',
}: GiftCardPreviewProps) {
  const motif = resolveOccasionMotif(occasion, design.id)
  const occasionMeta = getGiftCardOccasionMeta(occasion)
  const name = recipientName?.trim() || 'Recipient Name'

  return (
    <div className={`relative ${className}`}>
      {showStack && (
        <>
          <div
            aria-hidden="true"
            className="absolute inset-0 translate-x-3 translate-y-3 rounded-2xl border border-white/15 opacity-45"
            style={{ backgroundColor: design.accentHex }}
          />
          <div
            aria-hidden="true"
            className="absolute inset-0 translate-x-1.5 translate-y-1.5 rounded-2xl border border-white/20 opacity-65"
            style={{ backgroundColor: design.accentHex }}
          />
        </>
      )}

      {/* Sizes are in container units, so the card keeps its proportions at any width. */}
      <div className="@container relative">
        <div
          data-testid="gift-card-preview"
          data-template={design.id}
          data-occasion-motif={motif}
          className="relative aspect-[1.586/1] w-full overflow-hidden rounded-2xl border border-[#E9D5FF]/40 font-sans text-white"
          style={{ backgroundColor: design.surfaceHex }}
        >
          <CardSurface accentHex={design.accentHex} />
          <CardArt id={motif} />

          <div className="absolute inset-y-[5.6cqw] left-[5.8cqw] flex w-[45cqw] flex-col justify-between">
            <div><CardLogo /><p className="mt-[1cqw] text-[2.3cqw] leading-none text-[#E9D5FF]">Gift Card</p></div>

            <div className="min-w-0">
              <p className="text-[2.9cqw] leading-none text-[#E9D5FF]">Presented To</p>
              <p
                className={`mt-[1.6cqw] line-clamp-2 font-semibold leading-[1.12] [overflow-wrap:anywhere] ${fontClassName}`}
                style={{ fontSize: `${giftCardNameSize(name)}cqw` }}
              >
                {/* Whole words per line, as the receipt draws them: no break at a hyphen */}
                {name.split(/\s+/).map((word, i) => (
                  <span key={i}>
                    {i > 0 && ' '}
                    <span className="inline-block max-w-full">{word}</span>
                  </span>
                ))}
              </p>
              <p className="mt-[1.6cqw] truncate text-[2.9cqw] leading-[1.3] text-[#E9D5FF]">
                From: <span className="font-semibold text-white">{senderName?.trim() || 'Your Name'}</span>
              </p>
            </div>

            <div className="min-w-0">
              <p className="mb-[1.2cqw] text-[2.3cqw] leading-none text-[#E9D5FF]">Card Value</p>
              <p
                className={`whitespace-nowrap font-bold leading-none tracking-tight lining-nums ${
                  amountText.length > 10 ? 'text-[6.2cqw]' : 'text-[7.8cqw]'
                } ${fontClassName}`}
              >
                {amountText}
              </p>
              <p className="mt-[2cqw] truncate text-[2.7cqw] leading-[1.2] text-[#E9D5FF]">
                {occasion ? occasionMeta.editionLabel : 'Signature Edition'}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export function GiftCardQrCode({
  value,
  size = 112,
  className = '',
}: {
  value: string
  size?: number
  className?: string
}) {
  const [dataUrl, setDataUrl] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    if (!value) return

    QRCode.toDataURL(value, {
      width: Math.max(240, size * 2),
      margin: 1,
      errorCorrectionLevel: 'H',
      color: {
        dark: '#1a0d1f',
        light: '#FFFFFF',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url)
      })
      .catch(() => {
        if (active) setDataUrl(null)
      })

    return () => {
      active = false
    }
  }, [value, size])

  if (!dataUrl) {
    return (
      <div
        aria-label="Generating QR verification code"
        className={`aspect-square w-full bg-[#FAF6FB] border border-[#7B2D8E]/20 rounded flex items-center justify-center text-[9px] font-mono text-[#7B2D8E] ${className}`}
      >
        QR
      </div>
    )
  }

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={dataUrl}
      alt={`QR verification code for ${value}`}
      width={size}
      height={size}
      className={`aspect-square w-full h-auto block bg-white ${className}`}
    />
  )
}

interface GiftCardBackPreviewProps {
  design: GiftCardDesign
  /** Leave out to show the private back, with no code or QR on it. */
  verificationCode?: string | null
  verificationUrl?: string | null
  senderName?: string | null
  personalMessage?: string | null
  fontClassName?: string
  showBleedGuide?: boolean
  className?: string
}

export function GiftCardBackPreview({
  design,
  verificationCode,
  verificationUrl,
  senderName,
  personalMessage,
  fontClassName = 'font-serif',
  showBleedGuide = false,
  className = '',
}: GiftCardBackPreviewProps) {
  const note =
    personalMessage?.trim() ||
    'An invitation to rest, restore, and glow at Dermaspace Esthetic & Wellness Centre.'
  // Sizes are in container units, so the back keeps its proportions at any width.
  const noteSize =
    note.length <= 60
      ? 'text-[3.3cqw] line-clamp-3'
      : note.length <= 130
        ? 'text-[2.7cqw] line-clamp-3'
        : 'text-[2.2cqw] line-clamp-3'
  const isPrivate = !verificationCode || !verificationUrl

  return (
    <div className={`@container relative ${className}`}>
      <div
        data-testid="gift-card-back-preview"
        data-verification-code={verificationCode || undefined}
        className="relative aspect-[1.586/1] w-full overflow-hidden rounded-2xl border border-[#E9D5FF]/40 font-sans text-white"
        style={{ backgroundColor: design.surfaceHex }}
      >
        <CardSurface accentHex={design.accentHex} />
        <CardArt id="lotus" />
        {showBleedGuide && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-3 rounded-lg border border-dashed border-[#E9D5FF]/80"
          />
        )}

        <div className="absolute left-[5.5cqw] top-[5cqw]">
          <CardLogo />
          {!isPrivate && <p className="mt-[0.8cqw] text-[2cqw] leading-none text-[#E9D5FF]">Authorized Gift Card</p>}
        </div>

        <div className="absolute bottom-[12cqw] left-[5.5cqw] top-[16cqw] flex w-[44cqw] flex-col justify-between">
          <div className="min-w-0">
            {personalMessage?.trim() && <p className="mb-[1cqw] text-[2cqw] leading-none text-[#E9D5FF]">Personal Note</p>}
            <p className={`font-medium leading-[1.35] ${noteSize} ${fontClassName}`}>
              {`\u201C${note}\u201D`}
            </p>
            {senderName?.trim() && (
              <p className="mt-[1.4cqw] truncate text-[2.6cqw] font-semibold text-[#E9D5FF]">
                — {senderName.trim()}
              </p>
            )}
          </div>
          <div className="min-w-0">
            <p className="mb-[1.6cqw] whitespace-nowrap text-[2.9cqw] font-semibold leading-none">
              {isPrivate ? 'For the recipient only' : verificationCode}
            </p>
            <p className="mb-[0.8cqw] text-[2cqw] font-semibold leading-none">How to Redeem</p>
            <p className="whitespace-nowrap text-[2.05cqw] leading-[1.45] text-white/85">
              Present card at VI or Ikoyi reception.
              <br />
              Valid on spa treatments · Never expires.
            </p>
          </div>
        </div>

        {/* Centred on the lotus. The ring keeps the tile clear of its pale petals. */}
        {!isPrivate && (
          <div
            className="absolute w-[25.5cqw] -translate-x-1/2 -translate-y-1/2 rounded-[3cqw] p-[0.9cqw]"
            style={{
              left: `${GIFT_CARD_ART.lotus.cx * 100}%`,
              top: `${GIFT_CARD_ART.lotus.cy * 100}%`,
              backgroundColor: design.surfaceHex,
            }}
          >
            <div className="rounded-[2.2cqw] bg-white p-[1cqw]">
              <GiftCardQrCode value={verificationUrl!} size={160} />
            </div>
            <p className="mt-[1cqw] text-center text-[2cqw] font-semibold leading-none">Scan to Verify</p>
          </div>
        )}

        <div className="absolute bottom-[4.6cqw] left-[5.5cqw] w-[44cqw] border-t border-[#E9D5FF]/30 pt-[1.5cqw] text-[1.7cqw] leading-[1.5] text-white/85">
          <p className="whitespace-nowrap">237B Muri Okunola St, VI · 9 Agbeke Rotinwa Cl, Ikoyi</p>
          <p className="font-semibold text-white">dermaspaceng.com</p>
        </div>
      </div>
    </div>
  )
}
