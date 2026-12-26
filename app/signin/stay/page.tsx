import type { Metadata } from 'next'
import { cookies } from 'next/headers'
import { redirect } from 'next/navigation'
import { getCurrentUser } from '@/lib/auth'
import {
  formatAccountSubtitle,
  resolvePostAuthRedirect,
  sanitizeSafeInternalPath,
} from '@/lib/auth-onboarding'
import { stayLifetimeDays } from '@/lib/stay-signed-in'
import { canAnswerStayPrompt } from '@/lib/stay-signed-in-session'
import { StaySignedIn } from '@/components/auth/stay-signed-in'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Stay signed in?',
  robots: { index: false, follow: false },
}

export default async function StaySignedInPage({
  searchParams,
}: {
  searchParams: Promise<{ redirect?: string | string[] }>
}) {
  const { redirect: raw } = await searchParams
  const requested = typeof raw === 'string' ? sanitizeSafeInternalPath(raw, '') : ''

  const user = await getCurrentUser()
  if (!user) {
    redirect(requested ? `/signin?redirect=${encodeURIComponent(requested)}` : '/signin')
  }

  const target = resolvePostAuthRedirect(requested || null, {
    role: user.role,
    profileComplete: user.profile_complete === true,
    hasSocialAuth: user.has_social_auth === true,
    email: user.email,
  })

  const sessionId = (await cookies()).get('session_id')?.value
  if (!sessionId || !(await canAnswerStayPrompt(sessionId))) redirect(target)

  const name = [user.first_name, user.last_name].filter(Boolean).join(' ')
  return (
    <StaySignedIn
      target={target}
      account={formatAccountSubtitle({ email: user.email, username: user.username }) || name}
      days={stayLifetimeDays(user.role)}
    />
  )
}
