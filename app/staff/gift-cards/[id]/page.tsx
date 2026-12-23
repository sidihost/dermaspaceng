import { GiftCardDetailPage } from '@/components/gift-cards/gift-card-detail'

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <GiftCardDetailPage id={id} role="staff" />
}
