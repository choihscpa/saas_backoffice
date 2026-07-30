import { getCurrentUser } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { FiscalPeriodsClient } from './FiscalPeriodsClient'

export const metadata = { title: '회계기간 | 백오피스' }

export default async function FiscalPeriodsPage() {
  const user = await getCurrentUser()
  if (!user) redirect('/login')

  return <FiscalPeriodsClient />
}
