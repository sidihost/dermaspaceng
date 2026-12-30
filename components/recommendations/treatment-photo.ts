/** A treatment image from the site's collection. First match wins. */
const PHOTOS: Array<[RegExp, string, string]> = [
  [/^laser|underarm-laser/, '/images/laser/studio/laser-care.webp', '50% 35%'],
  [/extraction|rejuvenation-plus/, '/images/dermaspace-peels.png', '50% 30%'],
  [/peel/, '/images/laser/laser-glow-portrait.jpg', '50% 25%'],
  [/acne/, '/images/acne-clarifying-care.jpg', '55% 40%'],
  [/hydra-facial/, '/images/hydrafacial-glow-clinic.jpg', '70% 40%'],
  [/hydro-jelly/, '/images/services/treatment-mask.jpg', '50% 40%'],
  [/microneedling|babytox/, '/images/laser/peel-brush.jpg', '50% 60%'],
  [/deep-cleansing/, '/images/laser/glowing-skin-woman.jpg', '50% 55%'],
  [/hammam|scrub|glow|^steam$/, '/images/hammam-body-scrub.jpg', '65% 40%'],
  [/four-hands/, '/images/services/couple-massage.jpg', '30% 50%'],
  [/massage|reflexology|lymphatic/, '/images/deep-massage-spa.jpg', '70% 50%'],
  [/pedicure/, '/images/dermaspace-nail-care-hd.jpg', '75% 40%'],
  [/manicure|polish|mani/, '/images/luxury-pedicure-spa.jpg', '40% 50%'],
  [/wax/, '/images/services/waxing-pot.jpg', '60% 50%'],
]

export function treatmentPhoto(id: string, used: Set<string> = new Set()): { image: string; position: string } {
  const hit = PHOTOS.find(([pattern]) => pattern.test(id))
  const primary = hit?.[1] ?? '/images/dermaspace-facial-care-hd.jpg'
  const laser = /^laser|underarm-laser/.test(id)
  // Keep clinical alternatives relevant. When the site has only one waxing
  // photo, use its own treatment rooms rather than imply a facial is waxing.
  const rooms = [
    '/images/spaces-hd/vi-treatment-room.jpg',
    '/images/spaces-hd/ikoyi-treatment-room.jpg',
    '/images/spaces-hd/vi-treatment-suite.jpg',
    '/images/spaces-hd/ikoyi-lounge-area.jpg',
    '/images/spaces-hd/vi-main-lobby.jpg',
    '/images/spaces-hd/vi-reception-desk.jpg',
  ]
  const alternatives = laser
    ? ['/images/laser/dermaspace-underarm-session.webp', '/images/laser/hair-removal-arm.jpg', '/images/laser/laser-back.jpg', '/images/laser/dermaspace-leg-session.webp', '/images/laser/studio/handpiece.webp']
    : /wax/.test(id) ? rooms
    : /pedicure|manicure|polish|mani/.test(id)
      ? ['/images/dermaspace-nail-care-hd.jpg', '/images/luxury-pedicure-spa.jpg', '/images/spaces-hd/ikoyi-pedicure-lounge.jpg', '/images/spaces-hd/vi-nail-station.jpg', ...rooms]
    : /massage|reflexology|lymphatic|hammam|scrub|steam/.test(id)
      ? ['/images/deep-massage-spa.jpg', '/images/services/couple-massage.jpg', '/images/hammam-body-scrub.jpg', '/images/spaces-hd/vi-massage-room.jpg', ...rooms]
      : ['/images/dermaspace-facial-care-hd.jpg', '/images/services/treatment-mask.jpg', '/images/hydrafacial-glow-clinic.jpg', '/images/laser/laser-glow-portrait.jpg', '/images/acne-clarifying-care.jpg', '/images/dermaspace-peels.png', ...rooms]
  const image = [primary, ...alternatives].find((candidate) => !used.has(candidate))
  if (!image) throw new Error('No distinct treatment photo available for this list')
  used.add(image)
  return { image, position: image === primary ? hit?.[2] ?? '50% 60%' : '50% 40%' }
}
