'use client'

import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, Check, Layers } from 'lucide-react'
import { FaceMaskIcon, HandpieceIcon, type LaserIcon } from '@/components/laser/laser-icons'
import SectionHeader from '@/components/shared/section-header'
import { useGeo } from '@/lib/geo-context'

const laserTreatments: Array<{
  title: string
  icon: LaserIcon
  desc: string
  image: string
  position?: string
  price: number
}> = [
  {
    title: 'Laser Hair Removal',
    icon: HandpieceIcon,
    desc: 'Six sessions, gone for good (mostly)',
    image: '/images/laser/dermaspace-underarm.webp',
    position: 'object-[45%_40%]',
    price: 20000,
  },
  {
    title: 'Laser Package Deals',
    icon: Layers,
    desc: 'Bundle areas and save on every session',
    image: '/images/laser/dermaspace-areas.webp',
    position: 'object-center',
    price: 50000,
  },
  {
    title: 'Carbon Peel',
    icon: FaceMaskIcon,
    desc: 'The one celebrities ask for — glass skin, fast',
    image: '/images/laser/peel-brush.jpg',
    position: 'object-[50%_65%]',
    price: 30000,
  },
]

const benefits = [
  'FDA-cleared machines',
  'For women and men',
  'Results hold for months',
  'Run by certified therapists',
]

export default function LaserSection() {
  const { formatPrice, country } = useGeo()

  return (
    <section className="py-12 md:py-16 bg-gray-50">
      <div className="max-w-7xl mx-auto px-4">
        <SectionHeader
          badge="Laser"
          title="Laser"
          highlight="technology"
          description="Hair removal, package deals, and the Hollywood Carbon Peel — all run by certified therapists."
        />

        {/* Main Content */}
        <div className="grid lg:grid-cols-2 gap-8 items-center">
          {/* Left - Dermaspace leg laser treatment with Flat Info Card */}
          <div className="relative">
            <div className="relative aspect-[4/5] sm:aspect-[4/3] rounded-2xl overflow-hidden border border-[#7B2D8E]/15 bg-[#7B2D8E]">
              <Image
                src="/images/laser/dermaspace-leg.webp"
                alt="Laser hair removal on a client’s leg at Dermaspace"
                fill
                quality={90}
                sizes="(max-width: 1024px) 190vw, 900px"
                className="object-cover object-[50%_35%] sm:object-[50%_44%]"
              />

              {/* Floating Card (flat solid fill, zero shadow, zero gradient) */}
              <div className="absolute bottom-3 left-3 right-3 sm:bottom-4 sm:left-4 sm:right-4 bg-white rounded-xl p-3 sm:p-4 border border-[#7B2D8E]/15">
                <div className="flex items-center gap-3 mb-3">
                  <div className="w-10 h-10 shrink-0 rounded-full bg-[#7B2D8E] flex items-center justify-center">
                    <span className="text-white text-base sm:text-lg font-bold leading-none whitespace-nowrap">{country.symbol}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-gray-500">Starting from</p>
                    <p className="text-lg font-bold text-gray-900 tabular-nums whitespace-nowrap">{formatPrice(20000)}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {benefits.map((benefit, i) => (
                    <div key={i} className="flex items-center gap-1.5 min-w-0">
                      <div className="w-4 h-4 rounded-full bg-[#7B2D8E]/10 flex items-center justify-center flex-shrink-0">
                        <Check className="w-2.5 h-2.5 text-[#7B2D8E]" />
                      </div>
                      <span className="text-xs leading-snug text-gray-600">{benefit}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Right - Treatment Cards */}
          <div className="space-y-4">
            {laserTreatments.map((treatment) => (
              <Link
                key={treatment.title}
                href="/laser-tech"
                className="group flex items-center gap-4 bg-white rounded-xl p-4 border border-gray-100 hover:border-[#7B2D8E]/40 hover:bg-[#F5ECF8]/25 transition-colors duration-300"
              >
                {/* Thumbnail */}
                <div className="relative flex-shrink-0">
                <div className="relative w-20 h-20 rounded-xl overflow-hidden bg-[#EBDCF2]">
                  <Image
                    src={treatment.image}
                    alt=""
                    fill
                    quality={90}
                    sizes="160px"
                    className={`object-cover ${treatment.position ?? 'object-center'}`}
                  />
                </div>
                  <span className="absolute -bottom-2 -right-2 grid size-9 place-items-center rounded-full border-[3px] border-white bg-[#7B2D8E] text-white">
                    <treatment.icon className="size-[18px]" aria-hidden />
                  </span>
                </div>

                {/* Content */}
                <div className="flex-1 min-w-0">
                  <h3 className="text-sm font-bold text-gray-900 group-hover:text-[#7B2D8E] transition-colors mb-0.5">
                    {treatment.title}
                  </h3>
                  <p className="text-xs text-gray-500 mb-1">{treatment.desc}</p>
                  <p className="text-xs font-semibold text-[#7B2D8E] tabular-nums whitespace-nowrap">From {formatPrice(treatment.price)}</p>
                </div>

                {/* Arrow */}
                <ArrowRight className="w-5 h-5 text-gray-300 group-hover:text-[#7B2D8E] group-hover:translate-x-1 transition-all flex-shrink-0" />
              </Link>
            ))}

            {/* CTA Button */}
            <Link
              href="/laser-tech"
              className="flex items-center justify-center gap-2 w-full py-3 bg-[#7B2D8E] text-white text-sm font-semibold rounded-xl hover:bg-[#5A1D6A] transition-colors"
            >
              View All Laser Treatments
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      </div>
    </section>
  )
}
