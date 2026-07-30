import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { BillingClient } from './BillingClient'

export const metadata = { title: '청구 일정 | 백오피스' }

export default async function BillingPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <BillingClient currentUserId={user.sub} />
}
