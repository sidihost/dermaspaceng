export type LaserPicture = { src: string; alt: string }

const picture = (name: string, alt: string): LaserPicture => ({ src: `/images/laser/treatments/${name}.webp`, alt })

/**
 * The laser page's photo set: one clinic look, one picture per treatment or
 * area, each showing that treatment being done. The pictures are generated,
 * so alt text describes the treatment and never names Dermaspace, its staff
 * or its clients.
 */
export const HERO_PICTURE = picture('hero-underarm', 'Woman in protective goggles having laser hair removal on her underarm')

export const TREATMENT_PICTURES = {
  hairRemoval: picture('hair-removal-chest', 'Man in protective goggles having laser hair removal on his chest'),
  carbonPeel: picture('carbon-mask', 'Black carbon mask being brushed onto a woman\u2019s face'),
  packages: picture('packages-arm', 'Woman in protective goggles having laser hair removal on her upper arm'),
}

export const CARBON_LASER_PICTURE = picture(
  'carbon-laser',
  'Laser passing over a black carbon mask, leaving clear skin on the cheek',
)

export const FULL_BODY_PICTURE = picture(
  'packages-full-body',
  'Therapist treating a woman\u2019s leg with a laser as she lies back in protective goggles',
)

/** Keyed by the area tab, then by whose prices are showing. */
export const AREA_PICTURES = {
  Face: {
    women: picture('face-women', 'Laser hair removal along a woman\u2019s chin, her eyes covered by goggles'),
    men: picture('face-men', 'Laser hair removal on a man\u2019s beard line, his eyes covered by goggles'),
  },
  Body: {
    women: picture('body-women', 'Laser hair removal on a woman\u2019s forearm'),
    men: picture('body-men', 'Laser hair removal on a man\u2019s upper back'),
  },
  Bikini: {
    women: picture('bikini-women', 'Laser hair removal along a woman\u2019s hip, at the edge of her shorts'),
    men: picture('bikini-men', 'Laser hair removal on a man\u2019s lower abdomen, above his waistband'),
  },
  Legs: {
    women: picture('legs-women', 'Laser hair removal on a woman\u2019s lower leg'),
    men: picture('legs-men', 'Laser hair removal on a man\u2019s calf'),
  },
} as const
