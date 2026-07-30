import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { ExpenseClaimRequestClient } from './ExpenseClaimRequestClient'

export const metadata = { title: '경비청구 요청메일 | 백오피스' }

export default async function ExpenseClaimRequestPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <ExpenseClaimRequestClient />
}
