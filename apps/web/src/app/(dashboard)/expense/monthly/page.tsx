import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { ExpenseMonthlyClient } from './ExpenseMonthlyClient'

export const metadata = { title: '연간경비요약 | 백오피스' }

export default async function ExpenseMonthlyPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <ExpenseMonthlyClient />
}
