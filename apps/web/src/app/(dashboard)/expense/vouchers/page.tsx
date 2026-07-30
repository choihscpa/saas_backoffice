import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { ExpenseVouchersClient } from './ExpenseVouchersClient'

export const metadata = { title: '지출결의서 | 백오피스' }

export default async function ExpenseVouchersPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <ExpenseVouchersClient userRole={user.role} />
}
