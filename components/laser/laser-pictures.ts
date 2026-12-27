export type LaserPicture = { src: string; alt: string }

const studio = (name: string) => `/images/laser/studio/${name}.webp`

/**
 * The laser page's photo set: people cut out on clear backgrounds, so they
 * stand on flat brand plum. The pictures are generated, so alt text describes
 * what is shown and never names Dermaspace, its staff or its clients.
 */
export const BACK_PICTURE: LaserPicture = {
  src: studio('back'),
  alt: 'Woman seen from behind, one arm resting over her head, looking down past her bare shoulder',
}

export const PEEL_PICTURE: LaserPicture = {
  src: studio('peel-face'),
  alt: 'Woman in a white headband and robe, eyes closed, facing forward for a carbon peel',
}

/** Only the black carbon, clear everywhere else. Lines up with PEEL_PICTURE. */
export const CARBON_LAYER = studio('peel-carbon')

export const HANDPIECE_PICTURE = studio('handpiece')

export const FIGURE_PICTURES = {
  women: { front: studio('woman-front'), back: studio('woman-back'), face: studio('woman-face') },
  men: { front: studio('man-front'), back: studio('man-back'), face: studio('man-face') },
} as const

/** The same figure in plum, shown wherever the light is off. */
export const unlit = (src: string) => src.replace('.webp', '-dim.webp')

/** One round cloud of white smoke. The rest of the set is in smoke.module.css. */
export const SMOKE_PUFF = '/images/laser/smoke-puff.webp'
