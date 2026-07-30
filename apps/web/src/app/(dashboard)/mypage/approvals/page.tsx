import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { ApprovalsClient } from './ApprovalsClient'

export const metadata = { title: '결재 수신함' }

export default async function ApprovalsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <ApprovalsClient currentUserId={user.sub} />
}
