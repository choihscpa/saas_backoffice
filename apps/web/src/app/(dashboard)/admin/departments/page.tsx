import { getCurrentUser, hasRole } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { DepartmentsClient } from './DepartmentsClient'

export const metadata = { title: '부서 관리' }

export default async function DepartmentsPage() {
  const user = await getCurrentUser()
  if (!user || !hasRole(user.role, 'MANAGER')) redirect('/')

  return <DepartmentsClient isAdmin={hasRole(user.role, 'ADMIN')} />
}
