'use client'

import { useState } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronDown, Clock, Mars, Venus } from 'lucide-react'
import { BodyFigure } from '@/components/laser/body-figure'
import { ZONES, cameraFor, type View } from '@/components/laser/body-zones'
import { getLaserPrices, type Audience } from '@/components/laser/laser-prices'
import { SectionTitle } from '@/components/laser/section-title'

import { useLiveTreatments } from '@/components/previews/use-live-treatments'
/** Biggest first, so a small area drawn on top of a big one can still be tapped. */
const TAP_ORDER = [
  'Full Face', 'Half Face', 'Chin / Cheeks', 'Neck', 'Upper Lip', 'Nostrils', 'Uni Brow',
  'Full Leg', 'Half Leg', 'Full Back', 'Half Back', 'Butt Cheeks',
  'Full Arm', 'Half Arm', 'Chest', 'Nipples', 'Full Belly', 'Half Belly',
  'Hollywood + Bell Line + Butt Hole', 'Brazilian', 'Bikini Line', 'Under Arm',
]
const HEAD = 'M400 0H590V235H400Z'

/** Women / Men prices. One price at a time keeps every name readable. */
export function AudienceToggle({
  value,
  onChange,
  name,
}: {
  value: Audience
  onChange: (next: Audience) => void
  name: string
}) {
  return (
    <fieldset className="mx-auto flex w-full max-w-[260px] rounded-full bg-[#EBDCF2] p-1">
      <legend className="sr-only">Show prices for</legend>
      {(['women', 'men'] as const).map((option) => {
        const Icon = option === 'women' ? Venus : Mars
        return (
          <label
            key={option}
            className={`flex min-h-10 flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 text-[13px] font-semibold transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#C79BDB] has-[:focus-visible]:ring-offset-2 ${
              value === option ? 'bg-[#7B2D8E] text-white' : 'text-[#7B2D8E]'
            }`}
          >
            <input
              type="radio"
              name={name}
              checked={value === option}
              onChange={() => onChange(option)}
              className="sr-only"
            />
            <Icon className="size-4" aria-hidden />
            {option === 'women' ? 'Women' : 'Men'}
          </label>
        )
      })}
    </fieldset>
  )
}

/** Hair removal prices, read off a body instead of a table. */
export function BodyPrices({ audience, onAudience }: { audience: Audience; onAudience: (next: Audience) => void }) {
  const [picked, setPicked] = useState('Under Arm')
  const { catalog } = useLiveTreatments()
  const { zoneGroups } = getLaserPrices(catalog)
  const zones = zoneGroups.flatMap((group) => group.zones.map((zone) => ({ ...zone, group: group.tab })))
  const zone = zones.find((z) => z.name === picked) ?? zones[0]
  if (!zone) return null
  const selectedName = zone.name
  const { view, area, wash } = ZONES[selectedName]
  const group = zoneGroups.find((g) => g.tab === zone.group)!
  const person = audience === 'women' ? 'woman' : 'man'

  const targets = TAP_ORDER.filter((name) => zones.some((z) => z.name === name) && ZONES[name].view === view).map((name) => ({
    name,
    path: ZONES[name].area[audience],
  }))
  if (view === 'front' && zones.some((z) => z.name === 'Full Face')) targets.push({ name: 'Full Face', path: HEAD })
  const turnTo: Record<View, { name: string; label: string }> = {
    front: { name: 'Full Back', label: 'See the back' },
    back: { name: 'Under Arm', label: 'See the front' },
    face: { name: 'Under Arm', label: 'See the body' },
  }

  return (
    <section id="pricing" className="isolate scroll-mt-20 bg-[#4A1458] text-white">
      <div className="mx-auto max-w-5xl pt-10 md:grid md:grid-cols-2 md:gap-x-10 md:px-4 md:py-14">
        <div className="px-4 text-center md:col-start-2 md:px-0 md:text-left">
          <SectionTitle lead="Tap where you want" accent="smooth skin" dark />
          <p className="mx-auto mt-1.5 max-w-[42ch] text-pretty text-sm leading-relaxed text-[#EBDCF2] md:mx-0">
            The price is for one session and includes VAT. Real skin takes a few sessions.
          </p>
          <div className="mt-4 md:flex">
            <div className="w-full md:max-w-[260px]">
              <AudienceToggle name="hair-removal-audience" value={audience} onChange={onAudience} />
            </div>
          </div>
        </div>

        <div className="relative mt-4 md:col-start-1 md:row-span-2 md:row-start-1 md:mt-0 md:self-center md:overflow-hidden md:rounded-2xl md:bg-[#5A1D6A]">
          <BodyFigure
            audience={audience}
            view={view}
            camera={cameraFor(zone.group, view)}
            lit={[{ path: area[audience], wash: !!wash?.includes(audience) }]}
            frame={{ w: 1000, h: 880 }}
            title={`A ${person} with this area lit: ${selectedName}`}
            targets={targets}
            onPick={setPicked}
          />
          <button
            type="button"
            onClick={() => setPicked(turnTo[view].name)}
            className="absolute bottom-4 right-4 min-h-11 rounded-full bg-[#7B2D8E] px-4 text-[13px] font-semibold text-white outline-none transition-colors hover:bg-[#6B2278] focus-visible:ring-2 focus-visible:ring-white"
          >
            {turnTo[view].label}
          </button>
        </div>

        <div className="relative bg-white px-4 pb-6 pt-4 text-gray-900 md:col-start-2 md:mt-6 md:rounded-2xl md:p-6">
          <div className="flex min-h-[60px] items-center justify-between gap-4" aria-live="polite">
            <div className="min-w-0">
              <h3 className="text-balance text-[17px] font-bold leading-tight">
                {selectedName}
                {'promo' in zone && zone.promo && (
                  <span className="ml-2 inline-block rounded-full bg-[#7B2D8E] px-2 py-0.5 align-middle text-[10px] font-semibold leading-snug text-white">
                    Promo
                  </span>
                )}
              </h3>
              <p className="mt-1 flex items-center gap-1 text-xs text-gray-600">
                <Clock className="size-3.5" aria-hidden />
                {zone.time}
              </p>
            </div>
            <p className="shrink-0 text-[28px] font-bold leading-none tracking-tight tabular-nums text-[#7B2D8E]">
              &#8358;{zone[audience]}
            </p>
          </div>

          <fieldset className="mt-4 grid grid-cols-4 border-b border-[#E4D3EC]">
            <legend className="sr-only">Body area</legend>
            {zoneGroups.map((g) => (
              <label
                key={g.tab}
                className={`-mb-px flex min-h-11 cursor-pointer items-center justify-center border-b-2 text-sm font-semibold transition-colors has-[:focus-visible]:bg-[#F6EEF9] ${
                  g === group ? 'border-[#7B2D8E] text-[#7B2D8E]' : 'border-transparent text-gray-600 hover:text-[#7B2D8E]'
                }`}
              >
                <input
                  type="radio"
                  name="laser-area"
                  aria-label={g.title}
                  checked={g === group}
                  onChange={() => setPicked(g.zones[0].name)}
                  className="sr-only"
                />
                {g.tab}
              </label>
            ))}
          </fieldset>

          <fieldset className="mt-4 flex flex-wrap gap-2 md:min-h-[152px] md:content-start">
            <legend className="sr-only">{group.title}</legend>
            {group.zones.map((z) => (
              <label
                key={z.name}
                className={`flex min-h-11 cursor-pointer items-center rounded-full px-4 text-[13px] font-semibold leading-tight transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-[#7B2D8E] has-[:focus-visible]:ring-offset-2 ${
                  z.name === selectedName ? 'bg-[#7B2D8E] text-white' : 'bg-[#F6EEF9] text-[#5A1D6A] hover:bg-[#EBDCF2]'
                }`}
              >
                <input
                  type="radio"
                  name="laser-zone"
                  checked={z.name === selectedName}
                  onChange={() => setPicked(z.name)}
                  className="sr-only"
                />
                {z.name}
              </label>
            ))}
          </fieldset>

          <Link
            href="/booking"
            className="mt-5 flex min-h-11 items-center justify-center gap-2 rounded-full bg-[#7B2D8E] px-6 text-sm font-semibold text-white outline-none transition-colors hover:bg-[#6B2278] focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2"
          >
            Book hair removal
            <ArrowRight className="h-4 w-4" aria-hidden />
          </Link>

          <details className="group mt-3">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-1.5 rounded-full text-sm font-semibold text-[#7B2D8E] outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E] [&::-webkit-details-marker]:hidden">
              See every price
              <ChevronDown className="size-4 transition-transform group-open:rotate-180" aria-hidden />
            </summary>
            <table className="mt-2 w-full text-left text-[13px]">
              <thead>
                <tr className="text-xs text-gray-600">
                  <th className="py-2 font-medium">Area</th>
                  <th className="py-2 pl-2 text-right font-medium">Women</th>
                  <th className="py-2 pl-2 text-right font-medium">Men</th>
                </tr>
              </thead>
              {zoneGroups.map((g) => (
                <tbody key={g.tab}>
                  <tr>
                    <th colSpan={3} className="pb-1 pt-4 text-sm font-bold text-[#7B2D8E]">
                      {g.title}
                    </th>
                  </tr>
                  {g.zones.map((z) => (
                    <tr key={z.name} className="border-t border-[#EBDCF2]">
                      <td className="py-2 font-semibold leading-snug">
                        {z.name}
                        <span className="block text-[11px] font-normal text-gray-600">
                          {z.time}
                          {'promo' in z && z.promo && ', promo price'}
                        </span>
                      </td>
                      <td className="whitespace-nowrap py-2 pl-2 text-right tabular-nums">&#8358;{z.women}</td>
                      <td className="whitespace-nowrap py-2 pl-2 text-right tabular-nums">&#8358;{z.men}</td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          </details>
        </div>
      </div>
    </section>
  )
}
