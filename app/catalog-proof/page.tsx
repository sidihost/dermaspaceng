import { PicksForYou } from '@/components/recommendations/picks-for-you'

/** Temporary local visual fixture; never deployed or committed. */
export default function CatalogProof() {
  return <main>
    <PicksForYou preferences={{ skinType: '', concerns: [], preferredServices: ['Laser'], preferredLocation: '' }} />
  </main>
}
