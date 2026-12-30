'use client'

import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import useSWR from 'swr'
import { CardRail, PhotoCard } from '@/components/recommendations/photo-card'
import { canPickFor, PicksForYou } from '@/components/recommendations/picks-for-you'
import { TellUsCard } from '@/components/recommendations/tell-us-card'
import { useAuth } from '@/hooks/use-auth'
import { SERVICES_CATALOG } from '@/lib/services-catalog'

interface PopularCategory {
  slug: string
  title: string
  description: string
  image: string
  href: string
}

const fetcher = async (url: string): Promise<{ mostVisited?: PopularCategory[] }> => {
  const res = await fetch(url, { credentials: 'same-origin' })
  if (!res.ok) throw new Error('Failed to load recommendations')
  return res.json()
}

const everyCategory: PopularCategory[] = SERVICES_CATALOG.map((c) => ({
  slug: c.slug, title: c.title, description: c.tagline, image: c.image, href: `/services/${c.slug}`,
}))

/** Members who told us about their skin see treatments picked for them. Everyone else sees what is popular. */
export default function RecommendationsSection() {
  const { isAuthenticated, preferences } = useAuth()
  if (isAuthenticated && preferences && canPickFor(preferences)) return <PicksForYou preferences={preferences} />
  return <Popular isMember={isAuthenticated} />
}

function Popular({ isMember }: { isMember: boolean }) {
  const { data } = useSWR('/api/recommendations', fetcher, { revalidateOnFocus: false })
  // Most visited first, then the rest, so the row is full whatever the numbers say.
  const ordered = [...(data?.mostVisited ?? []), ...everyCategory]
    .filter((c, i, list) => list.findIndex((other) => other.slug === c.slug) === i)
    .slice(0, 6)

  return (
    <section aria-labelledby="popular-treatments" className="bg-white py-8 md:py-12">
      <div className="mx-auto max-w-7xl px-4">
        {isMember && <TellUsCard className="mb-7" />}
        <div className="mb-4 flex items-end justify-between gap-4 md:mb-6">
          <h2 id="popular-treatments" className="text-2xl font-bold leading-tight tracking-tight text-gray-900 md:text-3xl">
            Popular treatments
          </h2>
          <Link
            href="/services"
            className="-my-2 inline-flex min-h-11 flex-shrink-0 items-center gap-1 text-sm font-semibold text-derma-600 hover:underline"
          >
            View all
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </div>
        <CardRail label="Popular treatments">
          {ordered.map((c) => (
            <PhotoCard key={c.slug} href={c.href} image={c.image} title={c.title} note={c.description} />
          ))}
        </CardRail>
      </div>
    </section>
  )
}
