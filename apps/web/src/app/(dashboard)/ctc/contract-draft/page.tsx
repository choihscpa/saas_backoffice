import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { ContractsClient } from './ContractsClient'

export const metadata = { title: '계약서 초안' }

type PageProps = {
  searchParams?: {
    status?: string
  }
}

const CONTRACT_STATUSES = [
  'DRAFT',
  'PENDING_APPROVAL',
  'APPROVED',
  'PENDING_SIGN',
  'ACTIVE',
  'EXPIRED',
  'TERMINATED',
] as const

function getInitialStatus(status?: string) {
  return CONTRACT_STATUSES.find((item) => item === status) ?? ''
}

export default async function ContractDraftPage({ searchParams }: PageProps) {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  const initialStatus = getInitialStatus(searchParams?.status)

  return <ContractsClient key={initialStatus || 'all'} userRole={user.role} initialStatus={initialStatus} />
}
