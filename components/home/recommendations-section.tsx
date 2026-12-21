'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import Image from 'next/image'
import useSWR from 'swr'
import {
  TrendingUp,
  ArrowRight,
  Eye,
  Crown,
  Flame,
  Award,
  Star,
} from 'lucide-react'
import { SERVICES_CATALOG } from '@/lib/services-catalog'
import { useAuth } from '@/hooks/use-auth'
import { getRecommendationsEyebrow } from '@/lib/recommendations-label'

interface VisitedItem {
  kind: 'category'
  slug: string
  title: string
  description: string
  image: string
  href: string
  count: number
}

interface ApiResponse {
  mostVisited: VisitedItem[]
  mostBooked?: unknown
  generatedAt: string
}

const fetcher = async <T,>(url: string): Promise<T> => {
  const res = await fetch(url, { credentials: 'same-origin' })
  if (!res.ok) throw new Error('Failed to load recommendations')
  return (await res.json()) as T
}

function buildFallbackVisited(): VisitedItem[] {
  return SERVICES_CATALOG.map((category) => ({
    kind: 'category' as const,
    slug: category.slug,
    title: category.title,
    description: category.tagline,
    image: category.image,
    href: `/services/${category.slug}`,
    count: 0,
  }))
}

function formatCount(count: number, label: 'view' | 'booking'): string {
  const n = count >= 1000 ? `${(count / 1000).toFixed(1)}k` : `${count}`
  return `${n} ${count === 1 ? label : label + 's'}`
}

function RankBadge({ rank }: { rank: number }) {
  const Icon =
    rank === 1 ? Crown : rank === 2 ? Flame : rank === 3 ? Award : Star

  return (
    <div
      className="inline-flex items-center gap-1 h-7 pl-1.5 pr-2.5 rounded-full bg-[#7B2D8E] text-white ring-1 ring-white/25"
      aria-label={`Rank ${rank}`}
    >
      <Icon className="w-3.5 h-3.5" aria-hidden />
      <span className="text-[12px] font-bold tabular-nums leading-none">
        {rank}
      </span>
    </div>
  )
}

interface CarouselCardProps {
  href: string
  image: string
  title: string
  subtitle: string
  metaLine?: string | null
  rank: number
  countLabel?: string | null
  onSelect?: () => void
}

function CarouselCard({
  href,
  image,
  title,
  subtitle,
  metaLine,
  rank,
  countLabel,
  onSelect,
}: CarouselCardProps) {
  const [imgFailed, setImgFailed] = useState(false)

  return (
    <Link
      href={href}
      onClick={onSelect}
      className="group block w-[160px] min-w-[160px] sm:w-[184px] sm:min-w-[184px] flex-shrink-0 snap-start outline-none focus-visible:ring-2 focus-visible:ring-[#7B2D8E] focus-visible:ring-offset-2 rounded-2xl"
    >
      <div className="relative aspect-square w-full overflow-hidden rounded-2xl bg-[#FAF6FB] ring-1 ring-[#7B2D8E]/10 transition-colors duration-300 group-hover:ring-[#7B2D8E]/30">
        {imgFailed ? (
          <div className="w-full h-full flex flex-col items-center justify-center px-3 text-center bg-[#F5EAF8] text-[#7B2D8E]">
            <span className="text-[10px] font-semibold uppercase tracking-[0.14em] opacity-75">
              Dermaspace
            </span>
            <span className="mt-1 text-xs font-bold text-[#1a0d1f] line-clamp-2">
              {title}
            </span>
          </div>
        ) : (
          <Image
            src={image}
            alt={title}
            fill
            quality={95}
            sizes="480px"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className="object-cover object-[center_24%] transition-transform duration-500 group-hover:scale-[1.04] group-active:scale-[0.99]"
          />
        )}

        <div className="absolute top-2.5 left-2.5">
          <RankBadge rank={rank} />
        </div>

        {countLabel && (
          <div className="absolute top-2.5 right-2.5 inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-white text-[#7B2D8E] ring-1 ring-[#7B2D8E]/15">
            <Eye className="w-3 h-3" aria-hidden />
            <span className="text-[10px] font-bold tabular-nums leading-none">
              {countLabel}
            </span>
          </div>
        )}
      </div>

      <div className="mt-2.5 px-0.5 font-sans">
        <h3 className="font-sans text-sm font-bold text-[#1a0d1f] leading-snug line-clamp-1 text-balance">
          {title}
        </h3>
        <p className="font-sans mt-0.5 text-xs text-[#1a0d1f]/60 leading-snug line-clamp-2 min-h-[2.6em]">
          {subtitle}
        </p>
        {metaLine && (
          <p className="font-sans mt-1 text-[11px] font-semibold text-[#7B2D8E] tabular-nums line-clamp-1">
            {metaLine}
          </p>
        )}
      </div>
    </Link>
  )
}

interface RailProps {
  eyebrow: string
  title: string
  subtitle: string
  viewAllHref: string
  viewAllLabel?: string
  isLoading: boolean
  hasItems: boolean
  children: React.ReactNode
}

function Rail({
  eyebrow,
  title,
  subtitle,
  viewAllHref,
  viewAllLabel = 'View all',
  isLoading,
  hasItems,
  children,
}: RailProps) {
  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const pausedRef = useRef(false)
  const inViewRef = useRef(false)

  useEffect(() => {
    if (!hasItems) return

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    if (prefersReducedMotion) return

    const el = scrollerRef.current
    let observer: IntersectionObserver | null = null
    if (el && typeof IntersectionObserver !== 'undefined') {
      observer = new IntersectionObserver(
        ([entry]) => {
          inViewRef.current = entry.isIntersecting
        },
        { threshold: 0.1 },
      )
      observer.observe(el)
    } else {
      inViewRef.current = true
    }

    const id = window.setInterval(() => {
      const target = scrollerRef.current
      if (!target || pausedRef.current || !inViewRef.current || document.hidden) return

      const firstCard = target.querySelector<HTMLElement>('[data-rec-card]')
      const gap = 16
      const step = firstCard ? firstCard.offsetWidth + gap : 200

      const atEnd =
        target.scrollLeft + target.clientWidth >= target.scrollWidth - 4
      if (atEnd) {
        target.scrollTo({ left: 0, behavior: 'smooth' })
      } else {
        target.scrollBy({ left: step, behavior: 'smooth' })
      }
    }, 4000)

    return () => {
      window.clearInterval(id)
      observer?.disconnect()
    }
  }, [hasItems])

  const pauseAutoplay = () => {
    pausedRef.current = true
  }

  return (
    <section className="pt-6 sm:pt-8 font-sans">
      <div className="max-w-7xl mx-auto px-4">
        <div className="flex items-end justify-between gap-3 mb-3">
          <div className="min-w-0">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#7B2D8E] mb-2">
              <TrendingUp className="w-3.5 h-3.5 text-white" />
              <span className="font-sans text-[10px] font-bold tracking-[0.14em] uppercase text-white">
                {eyebrow}
              </span>
            </div>
            <h2 className="font-sans text-lg sm:text-xl font-bold text-[#1a0d1f] leading-tight tracking-tight text-balance">
              {title}
            </h2>
            <p className="font-sans mt-0.5 text-xs sm:text-[13px] text-[#1a0d1f]/60 leading-relaxed text-pretty">
              {subtitle}
            </p>
          </div>

          <Link
            href={viewAllHref}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#7B2D8E] hover:gap-1.5 transition-all whitespace-nowrap shrink-0"
          >
            {viewAllLabel}
            <ArrowRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      <div className="relative">
        <div
          ref={scrollerRef}
          className="flex gap-3 sm:gap-4 overflow-x-auto snap-x snap-mandatory scroll-smooth pb-3 max-w-7xl mx-auto recommendations-rail"
          role="list"
          onMouseEnter={pauseAutoplay}
          onTouchStart={pauseAutoplay}
          onPointerDown={pauseAutoplay}
          onFocus={pauseAutoplay}
          onWheel={pauseAutoplay}
        >
          <div className="shrink-0 w-4" aria-hidden />
          {isLoading ? <RailSkeleton /> : children}
          <div className="shrink-0 w-4" aria-hidden />
        </div>
        <style jsx>{`
          .recommendations-rail {
            scrollbar-width: none;
            -ms-overflow-style: none;
          }
          .recommendations-rail::-webkit-scrollbar {
            display: none;
          }
        `}</style>
      </div>
    </section>
  )
}

function RailSkeleton() {
  return (
    <>
      {Array.from({ length: 5 }).map((_, i) => (
        <div
          key={i}
          className="block w-[160px] min-w-[160px] sm:w-[184px] sm:min-w-[184px] flex-shrink-0 snap-start"
        >
          <div className="aspect-square w-full rounded-2xl bg-[#F4ECF6] animate-pulse" />
          <div className="mt-3 h-3.5 rounded bg-[#F4ECF6] animate-pulse w-3/4" />
          <div className="mt-1.5 h-3 rounded bg-[#F4ECF6] animate-pulse w-1/2" />
        </div>
      ))}
    </>
  )
}

export default function RecommendationsSection() {
  const { isAuthenticated } = useAuth()

  const { data, isLoading } = useSWR<ApiResponse>(
    '/api/recommendations',
    fetcher,
    {
      revalidateOnFocus: true,
      revalidateIfStale: true,
      dedupingInterval: 30 * 1000,
    },
  )

  const visited =
    data?.mostVisited && data.mostVisited.length > 0
      ? data.mostVisited.slice(0, 10)
      : buildFallbackVisited()
  const visitedHasData = !!data?.mostVisited?.length

  return (
    <div className="bg-white pb-2">
      <Rail
        eyebrow={getRecommendationsEyebrow(isAuthenticated)}
        title="Popular treatments"
        subtitle="Explore what Dermaspace clients visit and love most."
        viewAllHref="/services"
        viewAllLabel="View all"
        isLoading={isLoading}
        hasItems={visited.length > 0}
      >
        {visited.map((item, i) => (
          <div key={`v-${item.slug}-${i}`} data-rec-card>
            <CarouselCard
              href={item.href}
              image={item.image}
              title={item.title}
              subtitle={item.description}
              rank={i + 1}
              countLabel={
                visitedHasData ? formatCount(item.count, 'view') : null
              }
            />
          </div>
        ))}
      </Rail>
    </div>
  )
}
