'use client'

import type { CSSProperties } from 'react'
import { useMemo } from 'react'
import { generateFestiveSnowflakes } from '@/lib/christmas-hero-math'

interface ChristmasHeroIllustrationProps {
  active?: boolean
}

const TONE_FILL: Record<'white' | 'lilac' | 'orchid', string> = {
  white: 'rgba(255, 255, 255, 0.88)',
  lilac: 'rgba(233, 213, 255, 0.84)',
  orchid: 'rgba(216, 180, 254, 0.75)',
}

/**
 * Geometric 6-arm snow crystal (pure flat SVG strokes, no Zap/Sparkles glyphs).
 */
function CrystalGlyph({ size, color }: { size: number; color: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <g stroke={color} strokeWidth="1.6" strokeLinecap="round">
        <line x1="12" y1="2" x2="12" y2="22" />
        <line x1="3.34" y1="7" x2="20.66" y2="17" />
        <line x1="20.66" y1="7" x2="3.34" y2="17" />
        <polyline points="9.5,5 12,7.5 14.5,5" />
        <polyline points="9.5,19 12,16.5 14.5,19" />
      </g>
    </svg>
  )
}

/**
 * ChristmasHeroIllustration
 * -------------------------
 * Luxury editorial Dermaspace Christmas Sanctuary showcase.
 * Strictly uses Dermaspace's signature brand palette (#7B2D8E, #5A1D6A, #3E104B,
 * #9B4DB0, #D8B4FE, #E9D5FF, #F5ECF8, #FFFFFF), zero gradients, zero shadows,
 * zero dashed lines, and zero Sparkles/Zap icons.
 */
export function ChristmasHeroIllustration({ active = true }: ChristmasHeroIllustrationProps) {
  const snowflakes = useMemo(() => generateFestiveSnowflakes(8, 20261225), [])

  return (
    <div
      data-testid="christmas-hero-illustration"
      aria-hidden="true"
      className="relative w-full h-full overflow-hidden bg-[#7B2D8E] select-none"
    >
      {/* Desktop & Tablet Right-Side Architectural Holiday Sanctuary Flyer Tableau */}
      <div className="hidden md:flex absolute inset-x-0 top-0 bottom-[74px] right-[5%] lg:right-[7.5%] xl:right-[8.5%] pt-3 pb-2 items-end justify-end pointer-events-none">
        <svg
          viewBox="0 0 460 456"
          className="h-full max-h-[442px] w-auto block"
          fill="none"
        >
          {/* Outer editorial framing card border with chamfered corner ticks */}
          <rect
            x="24"
            y="14"
            width="412"
            height="426"
            rx="20"
            stroke="#E9D5FF"
            strokeOpacity="0.24"
            strokeWidth="1.2"
          />
          <path d="M40 30 H58 M40 30 V48" stroke="#F5ECF8" strokeOpacity="0.55" strokeWidth="1.3" strokeLinecap="round" />
          <path d="M420 30 H402 M420 30 V48" stroke="#F5ECF8" strokeOpacity="0.55" strokeWidth="1.3" strokeLinecap="round" />

          {/* Grand Cathedral Sanctuary Double Arch */}
          <path
            d="M52 440 V204 C52 94 134 24 230 24 C326 24 408 94 408 204 V440"
            fill="#5A1D6A"
            fillOpacity="0.34"
            stroke="#E9D5FF"
            strokeOpacity="0.68"
            strokeWidth="1.5"
          />
          <path
            d="M70 440 V208 C70 110 142 42 230 42 C318 42 390 110 390 208 V440"
            stroke="#D8B4FE"
            strokeOpacity="0.4"
            strokeWidth="1.2"
          />

          {/* Crown Winter Compass Star Medallion at Arch Apex */}
          <g>
            <circle cx="230" cy="42" r="14" fill="#5A1D6A" stroke="#F5ECF8" strokeWidth="1.3" />
            <g stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round">
              <line x1="230" y1="32" x2="230" y2="52" />
              <line x1="220" y1="42" x2="240" y2="42" />
              <line x1="223.5" y1="35.5" x2="236.5" y2="48.5" />
              <line x1="236.5" y1="35.5" x2="223.5" y2="48.5" />
            </g>
            <circle cx="230" cy="42" r="2.5" fill="#E9D5FF" />
          </g>

          {/* Calm Winter Constellation Pinpoints */}
          <circle cx="118" cy="112" r="2.6" fill="#FFFFFF" fillOpacity="0.85" />
          <circle cx="346" cy="108" r="2.6" fill="#E9D5FF" fillOpacity="0.85" />
          <circle cx="168" cy="84" r="2" fill="#F5ECF8" fillOpacity="0.7" />
          <circle cx="294" cy="88" r="2" fill="#FFFFFF" fillOpacity="0.7" />

          {/* Left Suspended Deep-Plum Snowflake Bauble */}
          <g className={active ? 'christmas-sway-a' : undefined}>
            <line x1="120" y1="84" x2="120" y2="156" stroke="#E9D5FF" strokeWidth="1.25" />
            <path d="M120 156 C112 148, 104 152, 112 158 Z" fill="#D8B4FE" />
            <path d="M120 156 C128 148, 136 152, 128 158 Z" fill="#D8B4FE" />
            <rect x="113" y="155" width="14" height="6.5" rx="2" fill="#F5ECF8" />
            <circle cx="120" cy="189" r="28" fill="#3E104B" stroke="#E9D5FF" strokeWidth="1.4" />
            <circle cx="120" cy="189" r="22" stroke="#9B4DB0" strokeWidth="1" />
            <g stroke="#FFFFFF" strokeWidth="1.4" strokeLinecap="round">
              <line x1="120" y1="175" x2="120" y2="203" />
              <line x1="107.9" y1="182" x2="132.1" y2="196" />
              <line x1="132.1" y1="182" x2="107.9" y2="196" />
              <polyline points="117,178 120,181 123,178" />
              <polyline points="117,200 120,197 123,200" />
            </g>
            <circle cx="120" cy="189" r="3" fill="#E9D5FF" />
          </g>

          {/* Center-Left Luminous Pearl Botanical Bauble */}
          <g className={active ? 'christmas-sway-b' : undefined}>
            <line x1="184" y1="54" x2="184" y2="114" stroke="#F5ECF8" strokeWidth="1.25" />
            <path d="M184 114 C176 106, 167 110, 176 116 Z" fill="#E9D5FF" />
            <path d="M184 114 C192 106, 201 110, 192 116 Z" fill="#E9D5FF" />
            <rect x="177" y="113" width="14" height="7" rx="2.5" fill="#3E104B" />
            <circle cx="184" cy="152" r="33" fill="#F5ECF8" stroke="#FFFFFF" strokeWidth="1.5" />
            <circle cx="184" cy="152" r="26" stroke="#D8B4FE" strokeWidth="1.15" />
            {/* 4-petal Dermaspace botanical crest */}
            <path d="M184 134 C188.5 143, 188.5 148.5, 184 152 C179.5 148.5, 179.5 143, 184 134 Z" fill="#7B2D8E" />
            <path d="M184 170 C188.5 161, 188.5 155.5, 184 152 C179.5 155.5, 179.5 161, 184 170 Z" fill="#7B2D8E" />
            <path d="M166 152 C175 147.5, 180.5 147.5, 184 152 C180.5 156.5, 175 156.5, 166 152 Z" fill="#9B4DB0" />
            <path d="M202 152 C193 147.5, 187.5 147.5, 184 152 C187.5 156.5, 193 156.5, 202 152 Z" fill="#9B4DB0" />
            <circle cx="184" cy="152" r="3.2" fill="#F5ECF8" />
          </g>

          {/* Right Suspended Couture Holiday Bell Ornament */}
          <g className={active ? 'christmas-sway-a' : undefined} style={{ animationDelay: '0.7s' }}>
            <line x1="342" y1="88" x2="342" y2="152" stroke="#E9D5FF" strokeWidth="1.25" />
            <path d="M342 152 C333 143, 324 148, 334 155 Z" fill="#F5ECF8" />
            <path d="M342 152 C351 143, 360 148, 350 155 Z" fill="#F5ECF8" />
            <circle cx="342" cy="152" r="3.5" fill="#3E104B" stroke="#E9D5FF" strokeWidth="1" />
            {/* Flared Couture Bell */}
            <path
              d="M332 157 C335 153, 349 153, 352 157 C355 172, 364 186, 368 194 H316 C320 186, 329 172, 332 157 Z"
              fill="#F5ECF8"
              stroke="#FFFFFF"
              strokeWidth="1.3"
            />
            <rect x="315" y="191" width="54" height="5" rx="2.5" fill="#D8B4FE" />
            <line x1="326" y1="181" x2="358" y2="181" stroke="#7B2D8E" strokeWidth="1.5" />
            <circle cx="342" cy="199" r="5" fill="#3E104B" stroke="#F5ECF8" strokeWidth="1.2" />
          </g>

          {/* Sculptural 3-Tier Couture Evergreen Christmas Tree (Right-Center Focal Anchor) */}
          <g>
            {/* Tree Trunk */}
            <rect x="271" y="366" width="18" height="22" rx="2" fill="#3E104B" />
            {/* Bottom Evergreen Tier */}
            <path
              d="M280 270 L338 368 H222 Z"
              fill="#3E104B"
              stroke="#D8B4FE"
              strokeOpacity="0.65"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            {/* Middle Evergreen Tier */}
            <path
              d="M280 222 L326 312 H234 Z"
              fill="#5A1D6A"
              stroke="#E9D5FF"
              strokeOpacity="0.75"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            {/* Top Evergreen Tier */}
            <path
              d="M280 178 L314 254 H246 Z"
              fill="#9B4DB0"
              stroke="#F5ECF8"
              strokeOpacity="0.85"
              strokeWidth="1.3"
              strokeLinejoin="round"
            />
            {/* Sweeping Pearl Garland Arcs */}
            <path d="M255 240 Q280 252 305 238" stroke="#F5ECF8" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M242 296 Q280 312 318 294" stroke="#E9D5FF" strokeWidth="1.4" strokeLinecap="round" />
            <path d="M230 350 Q280 368 330 348" stroke="#F5ECF8" strokeWidth="1.4" strokeLinecap="round" />
            {/* Miniature Pearl Ornaments on Tree */}
            <circle cx="268" cy="224" r="3.5" fill="#FFFFFF" />
            <circle cx="292" cy="236" r="3.2" fill="#F5ECF8" />
            <circle cx="256" cy="284" r="4" fill="#E9D5FF" />
            <circle cx="298" cy="280" r="3.8" fill="#FFFFFF" />
            <circle cx="276" cy="328" r="4.2" fill="#FFFFFF" />
            <circle cx="312" cy="336" r="3.8" fill="#E9D5FF" />
            <circle cx="248" cy="340" r="3.6" fill="#F5ECF8" />
            {/* 8-Point Winter Star Tree Topper */}
            <g stroke="#FFFFFF" strokeWidth="1.6" strokeLinecap="round">
              <line x1="280" y1="160" x2="280" y2="180" />
              <line x1="270" y1="170" x2="290" y2="170" />
              <line x1="274" y1="164" x2="286" y2="176" />
              <line x1="286" y1="164" x2="274" y2="176" />
            </g>
            <circle cx="280" cy="170" r="3.2" fill="#F5ECF8" />
          </g>

          {/* Winter Botanical Eucalyptus Sprigs Framing Left & Right */}
          <g className={active ? 'christmas-botanical-breathe' : undefined}>
            <path d="M98 388 Q108 334 128 290" stroke="#E9D5FF" strokeOpacity="0.85" strokeWidth="1.8" strokeLinecap="round" />
            <ellipse cx="104" cy="352" rx="13" ry="6" transform="rotate(-36 104 352)" fill="#3E104B" />
            <ellipse cx="118" cy="336" rx="12" ry="5.8" transform="rotate(24 118 336)" fill="#9B4DB0" />
            <ellipse cx="112" cy="314" rx="11" ry="5.2" transform="rotate(-30 112 314)" fill="#5A1D6A" />
            <ellipse cx="126" cy="300" rx="10" ry="4.8" transform="rotate(26 126 300)" fill="#E9D5FF" />
            <circle cx="130" cy="286" r="4" fill="#FFFFFF" />

            <path d="M366 388 Q356 340 340 302" stroke="#E9D5FF" strokeOpacity="0.85" strokeWidth="1.8" strokeLinecap="round" />
            <ellipse cx="360" cy="354" rx="12" ry="5.8" transform="rotate(34 360 354)" fill="#3E104B" />
            <ellipse cx="346" cy="338" rx="11.5" ry="5.5" transform="rotate(-24 346 338)" fill="#9B4DB0" />
            <ellipse cx="352" cy="318" rx="10.5" ry="5" transform="rotate(28 352 318)" fill="#E9D5FF" />
            <circle cx="338" cy="298" r="3.8" fill="#FFFFFF" />
          </g>

          {/* Apothecary Serum Dropper Bottle (Left on Pedestal) */}
          <g>
            <rect x="114" y="330" width="40" height="58" rx="9" fill="#F5ECF8" stroke="#FFFFFF" strokeWidth="1" />
            <rect x="120" y="346" width="28" height="25" rx="3.5" fill="#FFFFFF" stroke="#D8B4FE" strokeWidth="1" />
            <line x1="126" y1="356" x2="142" y2="356" stroke="#7B2D8E" strokeWidth="2" strokeLinecap="round" />
            <line x1="129" y1="363" x2="139" y2="363" stroke="#9B4DB0" strokeWidth="1.4" strokeLinecap="round" />
            <rect x="126" y="320" width="16" height="10" rx="2.5" fill="#9B4DB0" />
            <rect x="130" y="308" width="8" height="13" rx="4" fill="#3E104B" />
          </g>

          {/* Stacked Two-Tier Couture Dermaspace Gift Boxes (Center Focal Anchor) */}
          <g>
            {/* Base Couture Gift Box */}
            <rect x="164" y="322" width="88" height="66" rx="4" fill="#FFFFFF" />
            <rect x="228" y="322" width="24" height="66" rx="2" fill="#E9D5FF" />
            <rect x="160" y="311" width="96" height="13" rx="3.5" fill="#F5ECF8" />
            <rect x="228" y="311" width="28" height="13" rx="2" fill="#D8B4FE" />
            {/* Base Satin Ribbon */}
            <rect x="200" y="311" width="15" height="77" fill="#7B2D8E" />
            <rect x="164" y="350" width="88" height="11" fill="#7B2D8E" />
            <rect x="228" y="350" width="24" height="11" fill="#5A1D6A" />

            {/* Upper Boutique Gift Box */}
            <rect x="178" y="276" width="58" height="35" rx="3.5" fill="#F5ECF8" stroke="#FFFFFF" strokeWidth="1" />
            <rect x="220" y="276" width="16" height="35" rx="2" fill="#D8B4FE" />
            <rect x="175" y="267" width="64" height="10" rx="3" fill="#FFFFFF" />
            <rect x="201" y="267" width="12" height="44" fill="#5A1D6A" />
            {/* Sculpted Double-Loop Satin Bow */}
            <path d="M207 267 C191 247, 174 258, 193 267 Z" fill="#3E104B" />
            <path d="M207 267 C223 247, 240 258, 221 267 Z" fill="#E9D5FF" />
            <circle cx="207" cy="265" r="5" fill="#5A1D6A" stroke="#FFFFFF" strokeWidth="1" />
            {/* Gift Tag */}
            <polygon points="214,274 226,280 222,290 210,284" fill="#FFFFFF" stroke="#7B2D8E" strokeWidth="1" />
          </g>

          {/* Serene Sanctuary Pillar Candle (Right on Pedestal) */}
          <g>
            <circle
              cx="336"
              cy="322"
              r="18"
              fill="#FFFFFF"
              fillOpacity="0.2"
              className={active ? 'christmas-flame-flicker' : undefined}
            />
            <circle
              cx="336"
              cy="322"
              r="11"
              fill="#F5ECF8"
              fillOpacity="0.28"
              className={active ? 'christmas-flame-flicker' : undefined}
            />
            <rect x="318" y="340" width="36" height="48" rx="6" fill="#F5ECF8" stroke="#FFFFFF" strokeWidth="1" />
            <rect x="324" y="352" width="24" height="4" rx="2" fill="#7B2D8E" />
            <line x1="336" y1="333" x2="336" y2="340" stroke="#3E104B" strokeWidth="1.8" />
            <path
              d="M336 312 C341.5 321, 341.5 330, 336 332 C330.5 330, 330.5 321, 336 312 Z"
              fill="#FFFFFF"
              className={active ? 'christmas-flame-flicker' : undefined}
            />
          </g>

          {/* Stepped Architectural Holiday Plinth Base */}
          <rect x="64" y="388" width="332" height="10" rx="3" fill="#9B4DB0" />
          <rect x="52" y="396" width="356" height="36" rx="6" fill="#3E104B" stroke="#D8B4FE" strokeOpacity="0.45" strokeWidth="1.1" />
          <line x1="76" y1="414" x2="152" y2="414" stroke="#E9D5FF" strokeOpacity="0.35" strokeWidth="1" />
          <circle cx="230" cy="414" r="3" fill="#E9D5FF" fillOpacity="0.7" />
          <line x1="308" y1="414" x2="384" y2="414" stroke="#E9D5FF" strokeOpacity="0.35" strokeWidth="1" />
        </svg>
      </div>

      {/* Mobile Architectural Holiday Showcase (Top-right arch garland + Lower-right holiday tree & gift dome) */}
      <div className="md:hidden absolute inset-0 bottom-[74px] pointer-events-none overflow-hidden">
        {/* Top-right Winter Arch Garland & Suspended Ornaments */}
        <svg
          viewBox="0 0 196 92"
          className="absolute top-0 right-2 w-[180px] h-auto block"
          fill="none"
        >
          <path
            d="M12 10 C56 4, 128 12, 188 56"
            stroke="#E9D5FF"
            strokeOpacity="0.7"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M36 22 C78 16, 136 24, 188 70"
            stroke="#3E104B"
            strokeWidth="1.2"
            strokeLinecap="round"
          />

          <ellipse cx="66" cy="14" rx="7" ry="3.2" transform="rotate(-14 66 14)" fill="#3E104B" />
          <ellipse cx="80" cy="17" rx="6.5" ry="3" transform="rotate(18 80 17)" fill="#9B4DB0" />
          <circle cx="92" cy="12" r="2.2" fill="#FFFFFF" />

          {/* Mini Faceted Diamond Drop */}
          <g className={active ? 'christmas-sway-a' : undefined}>
            <line x1="38" y1="8" x2="38" y2="28" stroke="#E9D5FF" strokeWidth="1.1" />
            <path
              d="M38 28 L44 38 L38 50 L32 38 Z"
              fill="#3E104B"
              stroke="#E9D5FF"
              strokeWidth="1.15"
            />
            <circle cx="38" cy="38" r="2" fill="#FFFFFF" />
          </g>

          {/* Luminous Pearl Orchid Bauble */}
          <g className={active ? 'christmas-sway-b' : undefined}>
            <line x1="114" y1="12" x2="114" y2="28" stroke="#F5ECF8" strokeWidth="1.15" />
            <rect x="109" y="27" width="10" height="4.5" rx="1.8" fill="#3E104B" />
            <path d="M114 27 C109 22, 104 25, 109 29 Z" fill="#D8B4FE" />
            <path d="M114 27 C119 22, 124 25, 119 29 Z" fill="#D8B4FE" />
            <circle cx="114" cy="50" r="19" fill="#F5ECF8" stroke="#FFFFFF" strokeWidth="1" />
            <circle cx="114" cy="50" r="15" stroke="#D8B4FE" strokeWidth="1" />
            <path d="M114 40 C116.5 45, 116.5 47.5, 114 50 C111.5 47.5, 111.5 45, 114 40 Z" fill="#7B2D8E" />
            <path d="M114 60 C116.5 55, 116.5 52.5, 114 50 C111.5 52.5, 111.5 55, 114 60 Z" fill="#7B2D8E" />
            <path d="M104 50 C109 47.5, 111.5 47.5, 114 50 C111.5 52.5, 109 52.5, 104 50 Z" fill="#9B4DB0" />
            <path d="M124 50 C119 47.5, 116.5 47.5, 114 50 C116.5 52.5, 119 52.5, 124 50 Z" fill="#9B4DB0" />
            <circle cx="114" cy="50" r="2" fill="#F5ECF8" />
          </g>

          {/* Suspended Deep Plum Snowflake Bauble */}
          <g className={active ? 'christmas-sway-a' : undefined} style={{ animationDelay: '0.6s' }}>
            <line x1="164" y1="30" x2="164" y2="46" stroke="#E9D5FF" strokeWidth="1.1" />
            <rect x="159.5" y="45" width="9" height="4" rx="1.6" fill="#E9D5FF" />
            <circle cx="164" cy="65" r="16" fill="#3E104B" stroke="#E9D5FF" strokeWidth="1.2" />
            <g stroke="#FFFFFF" strokeWidth="1.15" strokeLinecap="round">
              <line x1="164" y1="56" x2="164" y2="74" />
              <line x1="156.2" y1="60.5" x2="171.8" y2="69.5" />
              <line x1="171.8" y1="60.5" x2="156.2" y2="69.5" />
              <circle cx="164" cy="65" r="1.8" fill="#3E104B" stroke="#FFFFFF" strokeWidth="1" />
            </g>
          </g>
        </svg>

        {/* Lower-right Self-Contained Holiday Evergreen & Gift Plinth */}
        <svg
          viewBox="0 0 184 124"
          className="absolute bottom-1.5 right-2.5 w-[158px] h-auto block"
          fill="none"
        >
          <path
            d="M16 100 A76 76 0 0 1 168 100"
            fill="#5A1D6A"
            fillOpacity="0.34"
            stroke="#E9D5FF"
            strokeOpacity="0.65"
            strokeWidth="1.3"
          />
          <path
            d="M26 100 A66 66 0 0 1 158 100"
            stroke="#D8B4FE"
            strokeOpacity="0.4"
            strokeWidth="1.1"
          />

          {/* Mini 3-tier Holiday Evergreen Tree */}
          <g>
            <path d="M116 44 L144 100 H88 Z" fill="#3E104B" stroke="#D8B4FE" strokeOpacity="0.65" strokeWidth="1" />
            <path d="M116 32 L138 78 H94 Z" fill="#5A1D6A" stroke="#E9D5FF" strokeOpacity="0.75" strokeWidth="1" />
            <path d="M116 20 L132 54 H100 Z" fill="#9B4DB0" stroke="#F5ECF8" strokeOpacity="0.85" strokeWidth="1" />
            <circle cx="116" cy="16" r="2.8" fill="#FFFFFF" />
            <circle cx="110" cy="48" r="2.2" fill="#FFFFFF" />
            <circle cx="123" cy="68" r="2.4" fill="#E9D5FF" />
            <circle cx="106" cy="84" r="2.4" fill="#F5ECF8" />
          </g>

          {/* Signature Dermaspace Couture Gift Box */}
          <g>
            <rect x="42" y="56" width="52" height="44" rx="3" fill="#FFFFFF" />
            <rect x="80" y="56" width="14" height="44" rx="2" fill="#E9D5FF" />
            <rect x="39" y="48.5" width="58" height="9.5" rx="3" fill="#F5ECF8" />
            <rect x="63" y="48.5" width="9.5" height="51.5" fill="#7B2D8E" />
            <rect x="42" y="75" width="52" height="7" fill="#7B2D8E" />
            <path d="M68 48.5 C57 34.5, 47 41.5, 58 48.5 Z" fill="#3E104B" />
            <path d="M68 48.5 C79 34.5, 89 41.5, 78 48.5 Z" fill="#D8B4FE" />
            <circle cx="68" cy="47.5" r="3.2" fill="#5A1D6A" />
          </g>

          {/* Serene Candle */}
          <g>
            <circle
              cx="148"
              cy="64"
              r="9"
              fill="#FFFFFF"
              fillOpacity="0.22"
              className={active ? 'christmas-flame-flicker' : undefined}
            />
            <rect x="138" y="74" width="20" height="26" rx="3.5" fill="#F5ECF8" />
            <path
              d="M148 58 C151.5 64, 151.5 69.5, 148 70.5 C144.5 69.5, 144.5 64, 148 58 Z"
              fill="#FFFFFF"
              className={active ? 'christmas-flame-flicker' : undefined}
            />
          </g>

          {/* Stepped Plinth */}
          <rect x="16" y="100" width="152" height="4" rx="2" fill="#9B4DB0" />
          <rect x="10" y="103" width="164" height="17" rx="4" fill="#3E104B" />
        </svg>
      </div>

      {/* Deterministic Drifting Geometric Snowflakes */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden">
        {snowflakes.map((flake, i) => {
          const fill = TONE_FILL[flake.tone]
          const style = {
            left: `${flake.xPercent}%`,
            top: `${flake.topOffsetPercent}%`,
            '--flake-dur': `${flake.durationSec}s`,
            '--flake-delay': `${flake.delaySec}s`,
            '--flake-drift': `${flake.driftPx}px`,
          } as CSSProperties

          return (
            <span
              key={i}
              style={style}
              className={`absolute block ${active ? 'christmas-flake-fall' : 'opacity-0'} ${
                i > 7 ? 'hidden md:block' : ''
              }`}
            >
              {flake.variant === 'crystal' ? (
                <CrystalGlyph size={flake.sizePx} color={fill} />
              ) : (
                <span
                  className="block rounded-full"
                  style={{
                    width: flake.sizePx,
                    height: flake.sizePx,
                    backgroundColor: fill,
                  }}
                />
              )}
            </span>
          )
        })}
      </div>
    </div>
  )
}

export default ChristmasHeroIllustration
