'use client'

import CelebrationWrapped from '@/components/celebrations/celebration-wrapped'
import type { RecapPayload } from '@/lib/birthday'
import type { RecapPhotos } from '@/lib/recap-photos'

export type { RecapPayload }

export default function BirthdayWrapped({ recap, photos }: { recap: RecapPayload; photos: RecapPhotos }) {
  return <CelebrationWrapped recap={recap} photos={photos} occasion="birthday" />
}
