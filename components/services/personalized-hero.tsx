import Image from 'next/image'

interface PersonalizedHeroProps {
  isLoggedIn: boolean
  isLoading: boolean
  greeting: string
  subtitle: string
  skinType?: string
}

/** Services page opening: solid plum beside a photo of our own team at work. */
export default function PersonalizedHero({
  isLoggedIn,
  isLoading,
  greeting,
  subtitle,
  skinType,
}: PersonalizedHeroProps) {
  const personal = !isLoading && isLoggedIn

  return (
    <section className="bg-[#7B2D8E] text-white">
      <div className="grid md:min-h-[420px] md:grid-cols-2">
        <div className="flex flex-col justify-center px-5 pb-8 pt-10 sm:px-8 md:py-14 md:pl-[max(2rem,calc((100vw-72rem)/2+1rem))]">
          {personal ? (
            <h1 className="text-balance text-[30px] font-bold leading-[1.1] tracking-tight sm:text-4xl lg:text-[44px]">
              {greeting}
            </h1>
          ) : (
            <h1 className="text-[34px] font-bold leading-[1.08] tracking-tight sm:text-[42px] lg:text-[52px]">
              Our services,
              <span className="block font-serif italic text-[#EBDCF2]">your time.</span>
            </h1>
          )}
          <p className="mt-4 max-w-[44ch] text-pretty text-[15px] leading-relaxed text-[#F1E8F5]">
            {personal ? subtitle : 'Facials, massage, nails, waxing and laser, in Victoria Island and Ikoyi.'}
          </p>
          {personal && skinType && (
            <p className="mt-5 w-fit rounded-full bg-white px-4 py-1.5 text-[13px] font-semibold text-[#7B2D8E]">
              {skinType} skin
            </p>
          )}
        </div>
        <div className="relative aspect-[4/5] overflow-hidden sm:aspect-[5/4] md:aspect-auto">
          <Image
            src="/images/dermaspace-facial-care-hd.jpg"
            alt="Dermaspace therapist giving a client a facial"
            fill
            priority
            quality={90}
            sizes="(max-width: 768px) 100vw, 50vw"
            className="object-cover object-[50%_40%] md:object-[50%_12%]"
          />
        </div>
      </div>
    </section>
  )
}
