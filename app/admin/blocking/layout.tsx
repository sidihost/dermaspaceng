import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'

export const metadata = { title: 'Blocked visitors | Dermaspace Admin' }

export default async function BlockingLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser()
  if (!user) redirect('/signin?redirect=/admin/blocking')
  if (user.role !== 'admin') redirect('/dashboard')
  return <>{children}</>
}
