/**
 * What the share card says, on screen and as a picture. The amount spent is
 * left out on purpose: this card is made to be posted.
 */
import type { RecapPayload } from '@/lib/birthday'
import type { CelebrationOccasion, OccasionThemeCopy } from '@/lib/celebrations'

export const SHARE_CARD_WIDTH = 1080
export const SHARE_CARD_HEIGHT = 1920
export const SHARE_CARD_SITE = 'dermaspaceng.com'

export interface ShareCardContent {
  owner: string
  title: string
  tag: string
  facts: Array<{ value: string; label: string }>
  favourite: string | null
}

export function getShareCardContent(
  recap: RecapPayload,
  theme: OccasionThemeCopy,
): ShareCardContent {
  const name = recap.user.firstName?.trim()
  const visits = recap.stats.totalBookings
  return {
    owner: name ? `${name}'s` : 'My',
    title: theme.share.centerTitle,
    tag: theme.share.centerTag,
    facts: [
      {
        value: recap.daysWithUs.toLocaleString('en-NG'),
        label: recap.daysWithUs === 1 ? 'Day with us' : 'Days with us',
      },
      {
        value: visits.toLocaleString('en-NG'),
        label: visits === 1 ? 'Visit' : 'Visits',
      },
    ],
    favourite: recap.stats.topTreatment,
  }
}

/** Card colours per occasion, shared by the screen and the picture. */
export function getShareCardColors(occasion: CelebrationOccasion) {
  if (occasion === 'birthday') {
    return { ground: '#FFFFFF', text: '#5A1D6A', soft: '#7B2D8E', line: '#E9D5FF', frame: '#7B2D8E' }
  }
  if (occasion === 'christmas') {
    return { ground: '#5A1D6A', text: '#FFFFFF', soft: '#E9D5FF', line: '#9B4DB0', frame: '#FFFFFF' }
  }
  return { ground: '#3E104B', text: '#FFFFFF', soft: '#E9D5FF', line: '#7B2D8E', frame: '#E9D5FF' }
}

export function shareCardFileName(occasion: CelebrationOccasion): string {
  return `dermaspace-${occasion}.png`
}

export function shareCardImageUrl(
  occasion: CelebrationOccasion,
  token: string | null,
): string {
  const params = new URLSearchParams({ occasion })
  if (token) params.set('token', token)
  return `/api/celebrations/share-card?${params.toString()}`
}

/**
 * What goes to the phone's share sheet. With a picture it is the picture
 * alone: next to text or a link, WhatsApp on iPhone keeps the text and drops
 * the picture, and Instagram Stories leaves the sheet. The card already
 * carries the name and the site.
 */
export function buildShareData(
  picture: File | null,
  message: { title: string; text: string; url: string },
): ShareData {
  return picture ? { files: [picture] } : message
}

/** Picture text sizes: long names and treatments step down, never overflow. */
export function shareCardOwnerSize(owner: string): number {
  const length = Array.from(owner).length
  if (length <= 9) return 128
  if (length <= 13) return 104
  if (length <= 18) return 80
  return 60
}
