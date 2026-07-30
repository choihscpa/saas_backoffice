import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { ExpenseStatementsClient } from './ExpenseStatementsClient'

export const metadata = { title: '카드내역 집계 | 백오피스' }

export default async function ExpenseStatementsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <ExpenseStatementsClient userRole={user.role} />
}
