import Image from 'next/image'
import { LogoButterfly } from '@/components/previews/preview-parts'

interface PersonalizedHeroProps {
  isLoggedIn: boolean
  isLoading: boolean
  greeting: string
  subtitle: string
  skinType?: string
}

const ARCHES = [
  {
    src: 'https://hebbkx1anhila5yf.public.blob.vercel-storage.com/beautiful-african-woman-resting-relaxing-with-sea-salt-back-spa-salon-5-768x512-1.jpg-qzDnc9aVQiTjypUgkMMu2l5wqwyRZG.webp',
    alt: 'Client resting during a salt body scrub',
    size: 'h-[72%]',
    position: 'object-[20%_50%]',
  },
  {
    src: '/images/dermaspace-facial-care-hd.jpg',
    alt: 'Dermaspace therapist giving a client a facial',
    size: 'h-full',
    position: 'object-[50%_30%]',
  },
  {
    src: '/images/dermaspace-nail-care-hd.jpg',
    alt: 'Dermaspace therapist giving a client a pedicure',
    size: 'h-[72%]',
    position: 'object-[72%_50%]',
  },
]

/** Services page opening: three arched photos standing on the page edge. */
export default function PersonalizedHero({
  isLoggedIn,
  isLoading,
  greeting,
  subtitle,
  skinType,
}: PersonalizedHeroProps) {
  const personal = !isLoading && isLoggedIn

  return (
    <section className="relative overflow-hidden bg-[#7B2D8E] text-white">
      <LogoButterfly className="pointer-events-none absolute -right-10 -top-8 w-40 text-[#8A3F9C] md:-left-10 md:right-auto md:top-6 md:w-64" />
      <div className="relative mx-auto grid max-w-4xl gap-6 px-4 pt-8 md:grid-cols-2 md:items-end md:gap-8 md:pt-10">
        <div className="text-center md:self-center md:pb-10 md:text-left">
          {personal ? (
            <h1 className="text-balance text-2xl font-bold leading-tight tracking-tight md:text-3xl">
              {greeting}
            </h1>
          ) : (
            <h1 className="text-2xl font-bold leading-tight tracking-tight md:text-3xl">
              Our services,
              <span className="block font-serif italic text-[#EBDCF2]">your time.</span>
            </h1>
          )}
          <p className="mx-auto mt-2 max-w-[36ch] text-pretty text-sm leading-relaxed text-[#F1E8F5] md:mx-0">
            {personal ? subtitle : 'Facials, massage, nails, waxing and laser, in Victoria Island and Ikoyi.'}
          </p>
          {personal && skinType && (
            <p className="mx-auto mt-3 w-fit rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#7B2D8E] md:mx-0">
              {skinType} skin
            </p>
          )}
        </div>
        <div className="mx-auto grid h-44 w-full max-w-[290px] grid-cols-[1fr_1.2fr_1fr] items-end gap-2.5 md:h-60 md:max-w-[380px] md:gap-3">
          {ARCHES.map((a) => (
            <div key={a.src} className={`relative overflow-hidden rounded-t-full bg-[#EBDCF2] ${a.size}`}>
              <Image
                src={a.src}
                alt={a.alt}
                fill
                priority
                quality={90}
                sizes="(max-width: 768px) 60vw, 420px"
                referrerPolicy="no-referrer"
                className={`object-cover ${a.position}`}
              />
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
