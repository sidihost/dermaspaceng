import Image from 'next/image'

export type FlyerName = 'skin' | 'body' | 'therapy'

interface Cutout {
  src: string
  width: number
  height: number
}

/** The people and the still life of each flyer, cut out so they sit on flat plum. */
const FLYERS: Record<FlyerName, { people: Cutout; props: Cutout }> = {
  skin: {
    people: { src: '/images/slides/flyer-skin.webp', width: 911, height: 991 },
    props: { src: '/images/slides/flyer-skin-props.webp', width: 760, height: 455 },
  },
  body: {
    people: { src: '/images/slides/flyer-body.webp', width: 1442, height: 1010 },
    props: { src: '/images/slides/flyer-body-props.webp', width: 760, height: 308 },
  },
  therapy: {
    people: { src: '/images/slides/flyer-therapy.webp', width: 1134, height: 993 },
    props: { src: '/images/slides/flyer-therapy-props.webp', width: 760, height: 386 },
  },
}

const VEINS = [24, 42, 60, 78, 96]

/** A broad leaf standing on its stem, 100 wide and 150 tall. */
function Leaf({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 100 150" className={`flyer-leaf absolute ${className}`}>
      <path d="M50 0C92 30 104 84 50 136C-4 84 8 30 50 0Z" fill="currentColor" />
      <path
        d={`M50 14V150${VEINS.map((y) => `M50 ${y + 14}L${50 - 25} ${y}M50 ${y + 14}L${50 + 25} ${y}`).join('')}`}
        fill="none"
        stroke="#D2A8DC"
        strokeWidth="1.6"
        strokeLinecap="round"
      />
    </svg>
  )
}

/** Leaflets in pairs, shorter towards the tip, on one stem. */
const FROND = Array.from({ length: 9 }, (_, i) => {
  const y = 142 - i * 15
  const reach = 46 - i * 3.6
  return [-1, 1]
    .map((side) => {
      const x = 60 + side * reach
      return `M60 ${y}Q${60 + side * reach * 0.42} ${y - 20} ${x} ${y - 19}Q${60 + side * reach * 0.62} ${y + 1} 60 ${y}Z`
    })
    .join('')
}).join('')

function Frond({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 120 160" className={`flyer-leaf absolute ${className}`}>
      <path d={`${FROND}M60 24Q52 8 60 0Q68 8 60 24Z`} fill="currentColor" />
      <path d="M60 14V160" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  )
}

/**
 * One photo slide, designed like the Dermaspace birthday flyer: people in full
 * natural colour in front of a lilac circle on flat plum, with leaves and a
 * small still life of the treatment. Flat colour only: no shadow, gradient or tint.
 * Placement lives with the other hero rules in app/globals.css.
 */
export function FlyerSlideArt({ name, active, priority }: { name: FlyerName; active: boolean; priority: boolean }) {
  const { people, props } = FLYERS[name]
  return (
    <div
      data-flyer={name}
      className={`flyer absolute inset-0 transition-opacity duration-500 motion-reduce:transition-none ${active ? 'flyer-active' : 'opacity-0'}`}
    >
      <div className="flyer-canvas absolute">
        <Frond className="flyer-frond text-derma-800" />
        <svg viewBox="0 0 100 100" className="flyer-circle absolute text-derma-300">
          <circle cx="50" cy="50" r="50" fill="currentColor" />
        </svg>
        <Leaf className="flyer-leaf-back text-derma-800" />
        <Image
          src={people.src}
          alt=""
          width={people.width}
          height={people.height}
          quality={90}
          sizes="(min-width: 1024px) 660px, (min-width: 768px) 50vw, 100vw"
          referrerPolicy="no-referrer"
          priority={priority}
          className="flyer-people absolute"
        />
        <Leaf className="flyer-leaf-front text-derma-500" />
        <Image
          src={props.src}
          alt=""
          width={props.width}
          height={props.height}
          quality={90}
          sizes="(min-width: 768px) 280px, 160px"
          referrerPolicy="no-referrer"
          priority={priority}
          className="flyer-props absolute"
        />
      </div>
    </div>
  )
}
