'use client'

import { useState, useEffect, useMemo, useCallback, useRef } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowRight, MapPin, ChevronLeft, ChevronRight, X, Expand, Home } from 'lucide-react'
import SectionHeader from '@/components/shared/section-header'
import { useUserPersonalization } from '@/hooks/use-user-personalization'

// Normalise any `preferredLocation` value (stored either as a pretty name like
// "Victoria Island" or a slug like "vi") to the exact string we use in
// galleryItems.location so we can filter on it.
function normalisePreferredLocation(value?: string | null): 'Ikoyi' | 'Victoria Island' | null {
  if (!value) return null
  const v = value.toLowerCase()
  if (v.includes('ikoyi')) return 'Ikoyi'
  if (v.includes('vi') || v.includes('victoria')) return 'Victoria Island'
  return null
}

type GallerySpaceItem = {
  src: string
  alt: string
  location: 'Victoria Island' | 'Ikoyi'
  caption: string
  imagePosition?: string
}

const allGalleryItems: GallerySpaceItem[] = [
  {
    src: '/images/spaces/vi-reception-area.jpg',
    alt: 'Reception Area',
    location: 'Victoria Island',
    caption: 'Warm lighting and illuminated reception welcome at our VI spa.',
  },
  {
    src: '/images/spaces/ikoyi-reception.jpg',
    alt: 'Reception',
    location: 'Ikoyi',
    caption: 'Calm arrival desk at Dermaspace Ikoyi.',
  },
  {
    src: '/images/spaces/vi-main-lobby.jpg',
    alt: 'Main Lobby',
    location: 'Victoria Island',
    caption: 'Serene arrival lobby where every appointment begins.',
    imagePosition: 'object-[center_62%]',
  },
  {
    src: '/images/spaces/ikoyi-reception-lounge.jpg',
    alt: 'Reception Lounge',
    location: 'Ikoyi',
    caption: 'Plush guest seating designed to help you unwind on arrival.',
  },
  {
    src: '/images/spaces/vi-nail-station.jpg',
    alt: 'Nail Station',
    location: 'Victoria Island',
    caption: 'Dedicated manicure and pedicure suite.',
    imagePosition: 'object-[center_68%]',
  },
  {
    src: '/images/spaces/ikoyi-treatment-suite.jpg',
    alt: 'Private Treatment Suite',
    location: 'Ikoyi',
    caption: 'Quiet private suite for restorative facials and massage therapy.',
  },
]

export default function GalleryPreview() {
  const { preferences, user } = useUserPersonalization()
  const preferred = normalisePreferredLocation(preferences?.preferredLocation)

  // Show ONLY spaces of the preferred branch when the user has set one.
  // Falls back to the curated 6-room overview for guests / no-preference users.
  const galleryItems = useMemo(() => {
    if (!preferred) return allGalleryItems
    const filtered = allGalleryItems.filter((i) => i.location === preferred)
    return filtered.length > 0 ? filtered : allGalleryItems
  }, [preferred])

  const [modalOpen, setModalOpen] = useState(false)
  const [modalIndex, setModalIndex] = useState(0)
  const touchStartRef = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    setModalIndex(0)
  }, [galleryItems.length])

  const openModal = useCallback((index: number) => {
    setModalIndex(index)
    setModalOpen(true)
  }, [])

  const closeModal = useCallback(() => {
    setModalOpen(false)
  }, [])

  const modalPrev = useCallback(() => {
    setModalIndex((prev) => (prev === 0 ? galleryItems.length - 1 : prev - 1))
  }, [galleryItems.length])

  const modalNext = useCallback(() => {
    setModalIndex((prev) => (prev + 1) % galleryItems.length)
  }, [galleryItems.length])

  useEffect(() => {
    if (!modalOpen || typeof document === 'undefined') return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [modalOpen])

  useEffect(() => {
    if (!modalOpen) return
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeModal()
      else if (e.key === 'ArrowLeft') modalPrev()
      else if (e.key === 'ArrowRight') modalNext()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [modalOpen, closeModal, modalPrev, modalNext])

  const activeItem = galleryItems[modalIndex] ?? galleryItems[0]

  return (
    <section className="py-12 md:py-16 bg-white">
      <div className="max-w-6xl mx-auto px-4">
        <SectionHeader
          badge={preferred ? 'Your Home Spa' : 'Our Spaces'}
          title="Step Inside"
          highlight={preferred ? preferred : 'Dermaspace'}
          description={
            preferred
              ? `${user?.firstName ? user.firstName + ', take' : 'Take'} a look around your preferred Dermaspace branch in ${preferred}.`
              : 'Explore our calm reception lounges and private treatment rooms in Victoria Island and Ikoyi.'
          }
        />

        {preferred && (
          <div className="mt-3 flex justify-center">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#7B2D8E]/10 text-[#7B2D8E] text-[10px] font-semibold uppercase tracking-wider">
              <Home className="w-3 h-3" />
              Showing only {preferred}
            </div>
          </div>
        )}

        {/* Neat Architectural Room Grid */}
        <div className="mt-8 grid grid-cols-2 lg:grid-cols-3 gap-3.5 sm:gap-5">
          {galleryItems.map((item, index) => (
            <button
              key={item.src}
              type="button"
              onClick={() => openModal(index)}
              className="group flex flex-col text-left rounded-xl sm:rounded-2xl overflow-hidden bg-white border border-gray-200 hover:border-[#7B2D8E]/50 transition-colors cursor-pointer"
            >
              <div className="relative w-full aspect-[4/3] overflow-hidden bg-gray-100">
                <Image
                  src={item.src}
                  alt={item.alt}
                  fill
                  quality={95}
                  referrerPolicy="no-referrer"
                  className={`object-cover ${item.imagePosition ?? 'object-center'} transition-transform duration-500 group-hover:scale-[1.03]`}
                  sizes="(max-width: 640px) 48vw, (max-width: 1024px) 48vw, 384px"
                />
                <span className="pointer-events-none absolute top-2.5 right-2.5 inline-flex h-8 w-8 items-center justify-center rounded-full bg-black/55 backdrop-blur-sm text-white border border-white/20 opacity-0 sm:group-hover:opacity-100 transition-opacity">
                  <Expand className="w-3.5 h-3.5" />
                </span>
              </div>

              <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-4 border-t border-gray-100 bg-white">
                <div className="flex items-center justify-between gap-1.5">
                  <h3 className="text-xs sm:text-sm font-bold text-gray-900 truncate">
                    {item.alt}
                  </h3>
                  <span className="shrink-0 inline-flex items-center gap-0.5 sm:gap-1 text-[10px] sm:text-[11px] font-medium text-[#7B2D8E]">
                    <MapPin className="w-2.5 h-2.5 sm:w-3 sm:h-3" aria-hidden="true" />
                    <span className="hidden xs:inline sm:inline">{item.location}</span>
                    <span className="xs:hidden sm:hidden">
                      {item.location === 'Victoria Island' ? 'VI' : 'Ikoyi'}
                    </span>
                  </span>
                </div>
                <p className="hidden sm:block mt-1 text-xs text-gray-500 leading-relaxed line-clamp-1">
                  {item.caption}
                </p>
              </div>
            </button>
          ))}
        </div>

        {/* CTA */}
        <div className="text-center mt-8">
          <Link
            href="/gallery"
            className="inline-flex items-center gap-2 px-6 py-3 bg-[#7B2D8E] text-white text-sm font-semibold rounded-full hover:bg-[#5A1D6A] transition-colors"
          >
            View Full Gallery
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>

      {/* Crisp Bounded Lightbox Modal */}
      {modalOpen && activeItem && (
        <div
          className="fixed inset-0 z-[100] bg-[#09060D]/95 flex flex-col justify-between p-3 sm:p-6 select-none"
          role="dialog"
          aria-modal="true"
          aria-label={`${activeItem.alt} — ${activeItem.location}`}
          onClick={closeModal}
        >
          {/* Top Bar */}
          <div
            className="max-w-5xl w-full mx-auto flex items-center justify-between"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs text-white">
              <span className="font-semibold tabular-nums">
                {modalIndex + 1} / {galleryItems.length}
              </span>
              <span className="text-white/40" aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 text-white/90">
                <MapPin className="w-3 h-3 text-[#D69CE3]" aria-hidden="true" />
                {activeItem.location}
              </span>
            </div>

            <button
              type="button"
              onClick={closeModal}
              className="w-9 h-9 rounded-full bg-white/10 hover:bg-[#7B2D8E] border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
              aria-label="Close gallery viewer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Center Crisp Photo Stage */}
          <div
            className="relative max-w-4xl w-full mx-auto flex-1 my-3 flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
            onTouchStart={(e) => {
              const t = e.touches[0]
              if (t) touchStartRef.current = { x: t.clientX, y: t.clientY }
            }}
            onTouchEnd={(e) => {
              const start = touchStartRef.current
              touchStartRef.current = null
              const t = e.changedTouches[0]
              if (!start || !t) return
              const dx = t.clientX - start.x
              const dy = t.clientY - start.y
              if (Math.abs(dx) > 44 && Math.abs(dx) > Math.abs(dy)) {
                if (dx < 0) modalNext()
                else modalPrev()
              }
            }}
          >
            {galleryItems.length > 1 && (
              <button
                type="button"
                onClick={modalPrev}
                className="absolute left-1 sm:left-2 z-10 w-10 h-10 rounded-full bg-black/60 hover:bg-[#7B2D8E] border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
                aria-label="Previous space"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}

            <div className="relative w-full max-w-3xl h-[56vh] sm:h-[66vh] rounded-xl overflow-hidden">
              <Image
                src={activeItem.src}
                alt={activeItem.alt}
                fill
                quality={95}
                referrerPolicy="no-referrer"
                className="object-contain"
                sizes="(max-width: 1024px) 95vw, 896px"
                priority
              />
            </div>

            {galleryItems.length > 1 && (
              <button
                type="button"
                onClick={modalNext}
                className="absolute right-1 sm:right-2 z-10 w-10 h-10 rounded-full bg-black/60 hover:bg-[#7B2D8E] border border-white/15 flex items-center justify-center text-white transition-colors cursor-pointer"
                aria-label="Next space"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            )}
          </div>

          {/* Bottom Info + Thumbnails */}
          <div
            className="max-w-4xl w-full mx-auto text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-sm sm:text-base font-bold text-white">
              {activeItem.alt}
            </h3>
            <p className="text-xs text-white/75 mt-0.5">
              {activeItem.caption}
            </p>

            {galleryItems.length > 1 && (
              <div className="flex items-center justify-center gap-2 mt-3 overflow-x-auto pb-1">
                {galleryItems.map((item, index) => (
                  <button
                    key={item.src}
                    type="button"
                    onClick={() => setModalIndex(index)}
                    aria-label={`View ${item.alt}`}
                    className={`relative w-12 h-10 sm:w-14 sm:h-11 rounded-lg overflow-hidden flex-shrink-0 transition-all cursor-pointer ${
                      index === modalIndex
                        ? 'ring-2 ring-white border border-[#7B2D8E] opacity-100'
                        : 'opacity-45 hover:opacity-80 border border-white/15'
                    }`}
                  >
                    <Image
                      src={item.src}
                      alt={item.alt}
                      fill
                      quality={90}
                      referrerPolicy="no-referrer"
                      className={`object-cover ${item.imagePosition ?? 'object-center'}`}
                      sizes="64px"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  )
}
