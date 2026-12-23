import { GiftCardDetailPage } from '@/components/gift-cards/gift-card-detail'

export const metadata = {
  title: 'Gift Card Details | Dermaspace',
  robots: { index: false, follow: false },
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return (
    <main className="min-h-screen bg-gray-50 px-4 pt-4 pb-24 sm:px-6 sm:py-6">
      <GiftCardDetailPage id={id} role="customer" />
    </main>
  )
}
