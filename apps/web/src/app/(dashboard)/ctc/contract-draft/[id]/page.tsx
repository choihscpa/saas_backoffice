import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { ContractDetailClient } from './ContractDetailClient'

export const metadata = { title: '계약서 상세' }

export default async function ContractDetailPage({
  params,
}: {
  params: { id: string }
}) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <ContractDetailClient id={params.id} userRole={user.role} currentUserName={user.name} />
}
