import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { CollectionClient } from './CollectionClient'

export const metadata = { title: '미수금 관리 | 백오피스' }

export default async function CollectionPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <CollectionClient />
}
