import { getCurrentUser, hasRole } from '@/lib/auth'
import { redirect } from 'next/navigation'
import { SettingsClient } from './SettingsClient'

export const metadata = { title: '시스템 설정' }

export default async function SettingsPage() {
  const user = await getCurrentUser()
  if (!user || !hasRole(user.role, 'MANAGER')) redirect('/')

  return <SettingsClient isAdmin={hasRole(user.role, 'ADMIN')} />
}
