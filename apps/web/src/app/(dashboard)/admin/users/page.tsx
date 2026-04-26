import { getCurrentUser, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { redirect } from 'next/navigation'
import { UsersClient } from './UsersClient'

export const metadata = { title: '사용자 관리' }

export default async function UsersPage() {
  const user = await getCurrentUser()
  if (!user || !hasRole(user.role, 'MANAGER')) redirect('/')

  const departments = await db.department.findMany({
    where: { isActive: true },
    select: { id: true, name: true, code: true },
    orderBy: { name: 'asc' },
  })

  const isAdmin = hasRole(user.role, 'ADMIN')

  return <UsersClient departments={departments} isAdmin={isAdmin} />
}
