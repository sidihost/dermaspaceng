import { Metadata } from 'next'
import Image from 'next/image'
import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'
// `Award` replaces `Sparkles`. Design rules forbid sparkle / zap /
// lightning-bolt ornaments. Award reads as a tangible reward and
// stays inside the professional icon vocabulary (Crown, Check, Star).
import { Check, Percent, Award, Calendar, Users } from 'lucide-react'
import { MEMBERSHIP_PLANS } from '@/lib/membership-plans'
import MembershipPlansInteractive from '@/components/membership/membership-plans-interactive'
import {
  OrnamentRule,
  Rosette,
  TierSeal,
  crownPattern,
  latticePattern,
  scallopEdge,
} from '@/components/membership/membership-ornaments'

export const metadata: Metadata = {
  title: 'Memberships | Dermaspace',
  description:
    'Choose a Dermaspace membership plan to earn Glow Points, unlock priority booking, and access member-only offers. Silver, Gold and Platinum tiers available.',
}

// Cross-cutting perks shown in the "What every member gets" strip below
// the plan grid. These apply to all three tiers — anything tier-specific
// lives on the plan itself in `lib/membership-plans.ts`.
// "What every member gets" — kept generic so it reads true for both
// the site-wide tiers (Silver, Gold) and the Platinum spa
// membership. Anything tier-specific (e.g. spa treatment discounts)
// lives on the plan card itself.
const sharedBenefits = [
  {
    icon: Award,
    title: 'Earn Glow Points',
    description:
      'Every plan grants Glow Points on signup that unlock more of the Dermaspace site. Points are a reward, never a refund — they don\u2019t go to your wallet and aren\u2019t tied to bookings.',
  },
  {
    icon: Calendar,
    title: 'Priority booking',
    description:
      'Skip the queue with priority access — weekday priority on Gold, every-day priority on Platinum.',
  },
  {
    icon: Percent,
    title: 'Member-only offers',
    description:
      'Seasonal discounts and partner promos that only members can see, refreshed throughout the year.',
  },
  {
    icon: Users,
    title: 'Real people, real service',
    description:
      'Members are recognised at every booking, with dedicated booking support on Gold and Platinum.',
  },
]

const terms = [
  'We reserve the right to change or modify our rates and benefits',
  'Memberships are non-refundable, non-exchangeable, and cannot be used to purchase gift vouchers',
  'Pre-booking is required at all times — priority is given to higher tiers first',
  'Funded account cannot be used to purchase beauty products',
  'Reservations are required. All appointments are subject to availability',
]

export default function MembershipPage() {
  return (
    <main>
      <Header />

      {/* Hero
          Brand-purple hero dressed in flat ornament: a white diamond
          lattice, two slow rosettes and the three tier seals (colours
          straight from the plan catalog). No gradient, no shadow, no
          sparkle. */}
      <section
        className="relative pt-12 pb-16 md:pt-16 md:pb-24 bg-[#7B2D8E] overflow-hidden"
        style={latticePattern('#FFFFFF', 0.07, 32)}
      >
        <Rosette
          spin
          opacity={0.16}
          className="absolute -top-24 -right-24 w-64 h-64 md:w-[26rem] md:h-[26rem] md:-top-40 md:-right-32"
        />
        <Rosette
          spin
          opacity={0.12}
          className="absolute -bottom-20 -left-20 w-52 h-52 md:w-80 md:h-80 md:-bottom-28 md:-left-24"
        />

        <div className="relative max-w-4xl mx-auto px-4 text-center">
          <div aria-hidden="true" className="flex items-end justify-center -space-x-3 mb-5">
            {MEMBERSHIP_PLANS.map((plan, idx) => (
              <TierSeal
                key={plan.id}
                accent={plan.siteWideOnly ? plan.accent : '#3F1349'}
                rimColor="#7B2D8E"
                size={idx === 1 ? 68 : 52}
                className={idx === 1 ? 'relative z-10 -translate-y-1' : ''}
              />
            ))}
          </div>

          <p className="text-xs font-semibold text-white uppercase tracking-[0.28em]">
            Memberships
          </p>
          <OrnamentRule color="#FFFFFF" className="mt-2 mb-4" />
          <h1 className="text-[1.7rem] leading-tight md:text-4xl font-bold text-white mb-3 text-balance">
            Memberships that go further across Dermaspace
          </h1>
          <p className="text-sm md:text-base text-white/90 max-w-xl mx-auto leading-relaxed">
            Two site-wide tiers for everyone who books on Dermaspace —
            plus our flagship Platinum membership at the Dermaspace spa.
          </p>
        </div>

        <div className="absolute bottom-0 left-0 right-0">
          <svg
            viewBox="0 0 1440 40"
            fill="none"
            preserveAspectRatio="none"
            className="w-full h-6 md:h-10"
            aria-hidden="true"
          >
            <path d="M0,40 C360,0 1080,0 1440,40 L1440,40 L0,40 Z" fill="white" />
          </svg>
        </div>
      </section>

      {/* Plan grid
          Three plan cards side-by-side on md+ and stacked on mobile.
          Each card opens with a patterned band in its tier colour and
          a crown seal; the recommended plan keeps the brand-purple
          border. */}
      <section className="py-10 md:py-14 bg-white">
        <div className="max-w-6xl mx-auto px-4">
          <div className="text-center mb-8 md:mb-10">
            <p className="text-xs font-medium text-[#7B2D8E] uppercase tracking-widest mb-1.5">
              Membership plans
            </p>
            <h2 className="text-xl md:text-2xl font-bold text-gray-900 text-balance">
              Site memberships, plus a flagship spa tier
            </h2>
            <OrnamentRule className="mt-3" />
            <p className="mt-3 text-sm text-gray-600 max-w-xl mx-auto">
              Silver and Gold work everywhere on Dermaspace. Platinum is
              our in-house spa membership at Dermaspace, Lagos.
            </p>
          </div>

          {/* Interactive plan stack + upgrade sheet. Tapping a plan
              opens the full detail panel with feature cards, the
              expandable benefits row, the subscribe button and the
              fine-print terms. */}
          <MembershipPlansInteractive plans={MEMBERSHIP_PLANS} />
        </div>
      </section>

      {/* Shared benefits */}
      <section className="relative py-10 md:py-14 bg-[#F7F2FA] overflow-hidden">
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-2.5"
          style={{ ...scallopEdge('#FFFFFF', 20), backgroundPosition: 'top center', transform: 'rotate(180deg)' }}
        />
        <div className="relative max-w-5xl mx-auto px-4">
          <div className="text-center mb-7">
            <p className="text-xs font-medium text-[#7B2D8E] uppercase tracking-widest mb-1">
              What every member gets
            </p>
            <h2 className="text-lg md:text-2xl font-bold text-gray-900">
              The Dermaspace difference
            </h2>
            <OrnamentRule className="mt-3" />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 md:gap-4">
            {sharedBenefits.map((benefit) => (
              <div
                key={benefit.title}
                className="relative overflow-hidden bg-white rounded-2xl p-4 md:p-5 border border-[#7B2D8E]/15 hover:border-[#7B2D8E]/40 transition-colors flex gap-3.5 sm:block"
              >
                {/* Quarter rosette in the corner — decorative, kept
                    clear of the copy. */}
                <Rosette
                  color="#7B2D8E"
                  opacity={0.16}
                  className="absolute -top-12 -right-12 w-28 h-28"
                />
                <div className="relative w-11 h-11 rounded-xl bg-[#7B2D8E] flex items-center justify-center flex-shrink-0 sm:mb-3">
                  <benefit.icon className="w-5 h-5 text-white" />
                </div>
                <div className="relative min-w-0 pr-8 sm:pr-0">
                  <h3 className="text-sm font-semibold text-gray-900 mb-1">
                    {benefit.title}
                  </h3>
                  <p className="text-xs text-gray-600 leading-relaxed">
                    {benefit.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="py-10 md:py-14 bg-white">
        <div className="max-w-4xl mx-auto px-4">
          <div className="grid lg:grid-cols-2 gap-10 items-center">
            <div>
              <p className="text-xs font-medium text-[#7B2D8E] uppercase tracking-widest mb-1">
                How it works
              </p>
              <h2 className="text-lg md:text-xl font-bold text-gray-900 mb-3">
                Start your journey
              </h2>
              <p className="text-sm text-gray-600 mb-6">
                Pick a Dermaspace membership and unlock perks across the
                whole site — or step up to Platinum for our flagship spa
                experience in Lagos.
              </p>

              {/* Steps hang off a dashed thread, like stitches. */}
              <ol className="relative space-y-5">
                <span
                  aria-hidden="true"
                  className="absolute left-[17px] top-4 bottom-4 border-l-2 border-dashed border-[#7B2D8E]/30"
                />
                {[
                  {
                    title: 'Pick a plan',
                    text: 'Silver or Gold for site-wide perks, Platinum for the Dermaspace spa',
                  },
                  {
                    title: 'Earn Glow Points',
                    text: 'Your plan grants Glow Points that unlock more of the site. Platinum also funds your wallet for the spa.',
                  },
                  {
                    title: 'Enjoy benefits',
                    text: 'Book on the site with priority access — and member rates at the Dermaspace spa',
                  },
                ].map((step, idx) => (
                  <li key={step.title} className="relative flex gap-3.5">
                    <div className="w-9 h-9 rounded-full bg-[#7B2D8E] text-white flex items-center justify-center font-bold text-sm flex-shrink-0 border-[3px] border-white">
                      {idx + 1}
                    </div>
                    <div className="pt-1">
                      <h3 className="text-sm font-semibold text-gray-900">{step.title}</h3>
                      <p className="text-xs text-gray-600 mt-0.5 leading-relaxed">
                        {step.text}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>

            <div className="relative px-2 pt-2 pb-6">
              {/* Patterned plate behind the photos. */}
              <div
                aria-hidden="true"
                className="absolute inset-x-6 top-8 bottom-0 rounded-3xl bg-[#F7F2FA]"
                style={latticePattern('#7B2D8E', 0.16, 24)}
              />
              <div className="relative grid grid-cols-2 gap-3">
                <div className="relative aspect-[3/4] rounded-2xl overflow-hidden border-4 border-white">
                  <Image
                    src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/IMG_6401-1024x731.jpg-2JIwk298ibQ6byxSACK1nUh6Fnqjcw.webp"
                    alt="Spa interior at Dermaspace"
                    fill
                    sizes="(max-width: 1024px) 50vw, 280px"
                    referrerPolicy="no-referrer"
                    className="object-cover"
                  />
                </div>
                <div className="relative aspect-[3/4] rounded-2xl overflow-hidden mt-6 border-4 border-white">
                  <Image
                    src="https://hebbkx1anhila5yf.public.blob.vercel-storage.com/IMG_6462-2048x1463.jpg-768x549-2-aOLyIQYjwEGezoOTEw78F0jLOjfkia.webp"
                    alt="Facial treatment in progress"
                    fill
                    sizes="(max-width: 1024px) 50vw, 280px"
                    referrerPolicy="no-referrer"
                    className="object-cover"
                  />
                </div>
              </div>
              <TierSeal
                accent="#7B2D8E"
                size={56}
                className="absolute left-1/2 -translate-x-1/2 bottom-1"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Terms */}
      <section className="py-8 md:py-12 bg-white">
        <div className="max-w-2xl mx-auto px-4">
          <div className="text-center mb-4">
            <h2 className="text-base font-bold text-gray-900">Terms &amp; conditions</h2>
          </div>

          <div className="bg-white rounded-2xl border border-[#7B2D8E]/15 overflow-hidden">
            <div
              aria-hidden="true"
              className="relative h-10 bg-[#F7F2FA]"
              style={crownPattern('#7B2D8E', 0.3)}
            >
              <div
                className="absolute inset-x-0 bottom-0 h-1.5"
                style={scallopEdge('#FFFFFF', 12)}
              />
            </div>
            <div className="p-4 md:p-5">
              <ul className="space-y-2">
                {terms.map((term, index) => (
                  <li key={index} className="flex items-start gap-2">
                    <div className="w-4 h-4 rounded-full bg-[#7B2D8E]/10 flex items-center justify-center flex-shrink-0 mt-0.5">
                      <Check className="w-2.5 h-2.5 text-[#7B2D8E]" />
                    </div>
                    <span className="text-xs text-gray-600">{term}</span>
                  </li>
                ))}
              </ul>

              <div className="mt-4 pt-3 border-t border-gray-200">
                <p className="text-xs text-gray-600">
                  Questions? Contact{' '}
                  <a
                    href="mailto:info@dermaspaceng.com"
                    className="text-[#7B2D8E] font-medium hover:underline"
                  >
                    info@dermaspaceng.com
                  </a>
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <Footer />
    </main>
  )
}
