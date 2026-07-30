import { getCurrentUser, hasRole } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { ExpenseRulesClient } from './ExpenseRulesClient'

export const metadata = { title: '자동분류 규칙 | 백오피스' }

export default async function ExpenseRulesPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <ExpenseRulesClient canEdit={hasRole(user.role, 'MANAGER')} />
}
