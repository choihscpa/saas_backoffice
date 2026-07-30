import { getCurrentUser, hasRole } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { ExpenseCategoriesClient } from './ExpenseCategoriesClient'

export const metadata = { title: '분류목록 | 백오피스' }

export default async function ExpenseCategoriesPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <ExpenseCategoriesClient canEdit={hasRole(user.role, 'MANAGER')} />
}
