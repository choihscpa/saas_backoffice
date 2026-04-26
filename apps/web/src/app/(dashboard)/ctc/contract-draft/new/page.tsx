import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { NewContractClient } from './NewContractClient'

export const metadata = { title: '신규 계약서 작성' }

export default async function NewContractPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <NewContractClient />
}
