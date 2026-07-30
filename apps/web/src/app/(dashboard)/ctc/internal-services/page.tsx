import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { InternalServicesClient } from './InternalServicesClient'

export const metadata = { title: '내부용역리스트' }

export default async function InternalServicesPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <InternalServicesClient userRole={user.role} />
}
