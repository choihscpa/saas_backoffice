import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { ExpenseStatementsClient } from '../statements/ExpenseStatementsClient'

export const metadata = { title: '개인사용분 | 백오피스' }

export default async function ExpensePersonalStatementsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <ExpenseStatementsClient mode="personal" />
}
