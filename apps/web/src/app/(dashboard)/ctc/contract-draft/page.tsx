import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { ContractsClient } from './ContractsClient'

export const metadata = { title: '계약서 초안' }

export default async function ContractDraftPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <ContractsClient />
}
