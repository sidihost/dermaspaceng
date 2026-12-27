'use client'

import Link from 'next/link'
import { ArrowRight, Phone } from 'lucide-react'
import { LogoButterfly } from '@/components/previews/preview-parts'
import { useAuth } from '@/hooks/use-auth'

export default function ServiceCTA() {
  const { user, isLoading } = useAuth()

  // Signed-in visitors already have personalised sections above.
  if (isLoading || user) return null

  return (
    <section className="bg-white px-4 pb-12 pt-10 md:pb-16">
      <div className="relative mx-auto max-w-4xl overflow-hidden rounded-2xl bg-[#7B2D8E] p-6 text-white md:flex md:items-center md:justify-between md:gap-10 md:p-8">
        <LogoButterfly className="pointer-events-none absolute -bottom-8 -right-8 w-36 text-[#8A3F9C] md:right-1/3 md:w-44" />
        <div className="relative">
          <h2 className="text-balance text-xl font-bold leading-tight md:text-2xl">
            Not sure which service is <span className="font-serif italic text-[#EBDCF2]">right for you?</span>
          </h2>
          <p className="mt-2 max-w-[44ch] text-pretty text-sm leading-relaxed text-[#F1E8F5]">
            Tell us about your skin. Our team will help you choose.
          </p>
        </div>
        <div className="relative mt-5 flex shrink-0 gap-3 md:mt-0">
          <Link
            href="/contact"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-[#7B2D8E] outline-none transition-colors hover:bg-[#F6EEF9] focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-[#7B2D8E]"
          >
            Contact us
            <ArrowRight className="size-4" aria-hidden />
          </Link>
          <a
            href="tel:+2349061836625"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-full border border-[#D9B8E6] px-5 text-sm font-semibold text-white outline-none transition-colors hover:border-white focus-visible:ring-2 focus-visible:ring-white"
          >
            <Phone className="size-4" aria-hidden />
            Call us
          </a>
        </div>
      </div>
    </section>
  )
}
