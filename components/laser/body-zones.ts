import type { Audience } from '@/components/laser/laser-prices'

export type View = 'front' | 'back' | 'face'

export type Zone = {
  view: View
  /** SVG path over the figure, in its 1024 by 1536 pixels. */
  area: Record<Audience, string>
  /** Covered by clothing, so it gets a pale wash as well as colour. */
  wash?: Audience[]
}

const oval = (x: number, y: number, rx: number, ry: number) =>
  `M${x - rx} ${y}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`
const both = (area: string) => ({ women: area, men: area })
const all: Audience[] = ['women', 'men']

const SHORTS = {
  women: 'M340 655Q505 742 665 648L712 787 510 832 298 787Z',
  men: 'M350 636Q500 690 638 632L672 800 500 850 312 800Z',
}

/** One lit shape for every priced area, keyed by its name on the price list. */
export const ZONES: Record<string, Zone> = {
  'Chin / Cheeks': {
    view: 'face',
    area: {
      women: 'M200 585 395 640 378 760 366 850Q420 925 520 925T672 850L655 760 632 640 842 585 826 780 770 912 640 1022 510 1056 390 1022 270 912 214 780Z',
      men: 'M182 585 395 640 366 760 346 850Q420 930 525 930T700 850L668 760 645 640 852 585 846 850 790 985 640 1095 520 1128 400 1095 250 985 184 850Z',
    },
  },
  Neck: {
    view: 'face',
    area: {
      women: 'M272 922Q390 1062 510 1060T758 922L765 1110 850 1180Q700 1300 512 1308T178 1188L275 1100Z',
      men: 'M214 955Q370 1124 520 1130T808 950L812 1130 890 1195Q850 1440 520 1450 170 1440 132 1195L214 1130Z',
    },
  },
  'Upper Lip': {
    view: 'face',
    area: {
      women: 'M392 806 420 738Q520 722 618 738L658 806 590 790 525 800 462 790Z',
      men: 'M356 806 392 742Q470 712 535 716T672 742L712 806 600 772 530 780 470 772Z',
    },
  },
  Nostrils: {
    view: 'face',
    area: {
      women: oval(468, 708, 44, 30) + oval(574, 708, 44, 30),
      men: oval(474, 700, 46, 32) + oval(588, 700, 46, 32),
    },
  },
  'Uni Brow': { view: 'face', area: { women: oval(525, 445, 78, 46), men: oval(532, 440, 80, 48) } },
  'Half Face': {
    view: 'face',
    area: {
      women: 'M518 176V1057Q390 1026 270 912L214 780 200 360Q250 205 518 176Z',
      men: 'M525 166V1128L400 1095 250 985 184 850V420L236 330Q280 180 525 166Z',
    },
  },
  'Full Face': {
    view: 'face',
    area: {
      women: 'M518 176Q790 205 838 360L826 780 770 912 640 1022 510 1056 390 1022 270 912 214 780 200 360Q250 205 518 176Z',
      men: 'M525 166Q770 180 804 330L850 420V850L790 985 640 1095 520 1128 400 1095 250 985 184 850V420L236 330Q280 180 525 166Z',
    },
  },
  'Under Arm': { view: 'front', area: { women: oval(664, 285, 54, 76), men: oval(668, 285, 56, 80) } },
  'Half Arm': {
    view: 'front',
    area: { women: 'M190 585H350L300 720 278 812H185Z', men: 'M165 558H320L292 690 254 802H155Z' },
  },
  'Full Arm': {
    view: 'front',
    area: {
      women: 'M260 285H345L352 380 360 470 350 590 300 720 278 812H185L190 585Z',
      men: 'M235 280H328L335 380 340 450 322 560 292 690 254 802H155L165 558Z',
    },
  },
  Chest: {
    view: 'front',
    area: {
      women: 'M352 312Q450 282 510 284T640 322L654 400 628 496Q500 480 378 510L356 400Z',
      men: 'M330 318Q470 268 620 296L656 380 626 452Q500 430 350 466L338 390Z',
    },
    wash: ['women'],
  },
  Nipples: {
    view: 'front',
    area: { women: oval(432, 434, 38, 38) + oval(582, 428, 38, 38), men: oval(403, 413, 34, 34) + oval(592, 384, 34, 34) },
    wash: ['women'],
  },
  'Half Belly': {
    view: 'front',
    area: {
      women: 'M335 592H672L664 650Q505 744 340 657Z',
      men: 'M345 556H645L638 630Q500 696 350 636Z',
    },
  },
  'Full Belly': {
    view: 'front',
    area: {
      women: 'M370 512Q500 484 636 497L672 592 664 650Q505 744 340 657L335 592Z',
      men: 'M345 466Q500 436 636 455L645 556 638 630Q500 696 350 636L345 556Z',
    },
  },
  'Half Back': {
    view: 'back',
    area: {
      women: 'M345 304 462 262H560L684 304 668 440Q510 420 362 440Z',
      men: 'M330 292 470 212H545L700 292 684 400 662 462Q505 430 350 462L336 400Z',
    },
  },
  'Full Back': {
    view: 'back',
    area: {
      women: 'M345 304 462 262H560L684 304 668 440 648 510 652 560 684 668H335L372 560 376 510 362 440Z',
      men: 'M330 292 470 212H545L700 292 684 400 652 480 655 630H358L352 480 336 400Z',
    },
  },
  'Bikini Line': {
    view: 'front',
    area: {
      women: 'M318 706Q392 790 502 806V836Q376 822 298 768ZM694 700Q618 788 508 806V836Q636 818 714 762Z',
      men: 'M330 690Q396 790 496 814V850Q372 830 316 748ZM660 690Q600 790 504 814V850Q630 830 672 748Z',
    },
    wash: all,
  },
  Brazilian: {
    view: 'front',
    area: { women: 'M390 700Q505 728 622 700L530 832H484Z', men: 'M388 672Q500 694 612 672L526 846H474Z' },
    wash: all,
  },
  'Hollywood + Bell Line + Butt Hole': { view: 'front', area: SHORTS, wash: all },
  'Butt Cheeks': {
    view: 'back',
    area: {
      women: 'M340 664H680L716 790Q610 858 508 822 410 858 300 790Z',
      men: 'M362 632H650L692 802Q600 856 506 826 410 856 322 802Z',
    },
    wash: all,
  },
  Insep: { view: 'front', area: SHORTS, wash: all },
  'Half Leg': {
    view: 'front',
    area: both('M255 1125H432L430 1425H255ZM566 1125H740V1425H600Z'),
  },
  'Full Leg': {
    view: 'front',
    area: {
      women: 'M290 784 502 824 500 1000 432 1125 430 1425H255L290 1120ZM506 824 722 784V1120L740 1425H600L566 1125 508 1000Z',
      men: 'M295 926Q390 936 488 910L470 1040 436 1125 430 1425H255L290 1120ZM512 910Q600 936 700 926L704 1120 740 1425H600L560 1125 530 1040Z',
    },
  },
}

export type Camera = { x: number; y: number; zoom: number }

/** Where the figure moves to for each group of areas. */
export function cameraFor(group: string, view: View): Camera {
  if (view === 'face') return { x: 512, y: 645, zoom: 0.76 }
  if (group === 'Legs') return { x: 503, y: 1090, zoom: 0.96 }
  if (group === 'Bikini') return { x: 503, y: 735, zoom: 1.4 }
  return { x: 500, y: 425, zoom: 1.05 }
}

/** What each package lights up. */
export const PACKAGE_ZONES: Record<string, { view: View; camera: Camera; zones?: string[]; area?: Record<Audience, string>; wash?: boolean }> = {
  'Full Body': { view: 'front', camera: { x: 512, y: 768, zoom: 0.7 }, area: both('M0 0H1024V1536H0Z') },
  'Half Body': { view: 'front', camera: { x: 500, y: 470, zoom: 1 }, area: both('M0 225H1024V690H0Z') },
  'Chin + Neck': { view: 'face', camera: { x: 512, y: 770, zoom: 0.9 }, zones: ['Chin / Cheeks', 'Neck'] },
  'Full Leg + Bikini Line': { view: 'front', camera: { x: 503, y: 1060, zoom: 1 }, zones: ['Full Leg', 'Bikini Line'] },
  'Full Arm + Under Arm': { view: 'front', camera: { x: 480, y: 440, zoom: 1.05 }, zones: ['Full Arm', 'Under Arm'] },
  'Bikini Line + Belly Line': {
    view: 'front',
    camera: { x: 503, y: 680, zoom: 1.8 },
    zones: ['Bikini Line'],
    area: { women: 'M480 612H532V712H480Z', men: 'M474 582H526V676H474Z' },
  },
  'Underarm + Hollywood': {
    view: 'front',
    camera: { x: 503, y: 520, zoom: 1.12 },
    zones: ['Under Arm', 'Hollywood + Bell Line + Butt Hole'],
  },
}
