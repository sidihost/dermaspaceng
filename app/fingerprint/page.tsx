import type { Metadata } from 'next'

import Header from '@/components/layout/header'
import Footer from '@/components/layout/footer'
import FingerprintVerification from '@/components/fingerprint/fingerprint-verification'

export const metadata: Metadata = {
  title: 'Fingerprint Integration Check',
  description: 'Live check that the Fingerprint JS agent loads and identifies visitors through the configured custom subdomain.',
  robots: {
    index: false,
    follow: false,
  },
}

export default function FingerprintPage() {
  return (
    <>
      <Header />
      <main className="bg-white">
        <FingerprintVerification />
      </main>
      <Footer />
    </>
  )
}
