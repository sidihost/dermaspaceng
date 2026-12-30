import Link from 'next/link'
import Image from 'next/image'

interface PhotoCardProps {
  href: string
  image: string
  position?: string
  title: string
  /** Why this is here, or what it is. */
  note: string
  detail?: string
}

/** One card for every recommendation rail: the photo does the talking, the words stay on white. */
export function PhotoCard({ href, image, position = '50% 30%', title, note, detail }: PhotoCardProps) {
  return (
    <Link
      href={href}
      className="group flex h-full flex-col rounded-2xl outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-derma-600"
    >
      <span className="relative block aspect-[4/5] w-full overflow-hidden rounded-2xl bg-derma-100">
        <Image
          src={image}
          alt=""
          fill
          quality={90}
          sizes="(max-width: 640px) 60vw, 300px"
          className="object-cover transition-transform duration-500 motion-safe:group-hover:scale-[1.03]"
          style={{ objectPosition: position }}
        />
      </span>
      <span className="mt-3 text-[15px] font-semibold leading-snug text-gray-900 group-hover:underline group-hover:underline-offset-4">
        {title}
      </span>
      <span className="mt-0.5 text-[13px] font-medium leading-snug text-derma-600">{note}</span>
      {detail && <span className="mt-0.5 text-[13px] tabular-nums text-gray-600">{detail}</span>}
    </Link>
  )
}

/** Swipes on a phone, wraps into a plain row of columns on a wide screen. */
export function CardRail({ label, children }: { label: string; children: React.ReactNode[] }) {
  return (
    <ul
      aria-label={label}
      className="-mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3.5 overflow-x-auto px-4 pb-2 pt-1 [scrollbar-width:none] sm:gap-5 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0 xl:grid-cols-6 [&::-webkit-scrollbar]:hidden"
    >
      {children.map((child, i) => (
        <li key={i} className="w-[58vw] max-w-[230px] flex-shrink-0 snap-start lg:w-auto lg:max-w-none">{child}</li>
      ))}
    </ul>
  )
}
