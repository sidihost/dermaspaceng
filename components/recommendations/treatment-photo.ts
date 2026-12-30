/** The site's own photo that best shows a treatment. First match wins. */
const PHOTOS: Array<[RegExp, string, string]> = [
  [/^laser|underarm-laser/, '/images/laser/dermaspace-leg.webp', '50% 35%'],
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

export function treatmentPhoto(id: string): { image: string; position: string } {
  const hit = PHOTOS.find(([pattern]) => pattern.test(id))
  return { image: hit?.[1] ?? '/images/dermaspace-facial-care-hd.jpg', position: hit?.[2] ?? '50% 60%' }
}
