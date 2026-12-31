'use client'

import useSWR from 'swr'
import { canPickFor, PicksForYou } from '@/components/recommendations/picks-for-you'
import { TellUsCard } from '@/components/recommendations/tell-us-card'
import { TreatmentShowcase } from '@/components/recommendations/treatment-showcase'
import { useAuth } from '@/hooks/use-auth'
import { sectionUrl } from '@/lib/service-search'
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
  slug: c.slug, title: c.title, description: c.tagline, image: c.image, href: sectionUrl(c.slug),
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
    <TreatmentShowcase
      headingId="popular-treatments"
      heading={<>Popular <span className="text-derma-600">treatments</span></>}
      intro="Facials, massages, nails and more, in Victoria Island and Ikoyi."
      action={{ label: 'View all treatments', href: '/services' }}
      listLabel="More popular treatments"
      leadLabel={data?.mostVisited?.length ? 'Most viewed this month' : undefined}
      items={ordered.map((c) => ({ id: c.slug, href: sectionUrl(c.slug), image: c.image, title: c.title, note: c.description }))}
    >
      {isMember && <TellUsCard className="mb-9" />}
    </TreatmentShowcase>
  )
}
