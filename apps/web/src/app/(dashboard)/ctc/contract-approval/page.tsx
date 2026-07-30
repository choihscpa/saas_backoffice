import { getCurrentUser, hasRole } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { ApprovalListClient } from './ApprovalListClient'

export const metadata = { title: '계약 결재' }

export default async function ContractApprovalPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return (
    <ApprovalListClient
      currentUserId={user.sub}
      isManager={hasRole(user.role, 'MANAGER')}
    />
  )
}
