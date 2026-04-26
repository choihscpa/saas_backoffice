import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { MasterDataClient } from './MasterDataClient'

export const metadata = { title: '마스터 데이터' }

export default async function MasterDataPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <MasterDataClient />
}
