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
  const [total, users] = await Promise.all([
    db.user.count(),
    db.user.findMany({
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        isExpenseRequestRecipient: true,
        lastLoginAt: true,
        createdAt: true,
        department: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 20,
    }),
  ])
  const initialUsers = users.map((row) => ({
    ...row,
    lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
  }))

  const isAdmin = hasRole(user.role, 'ADMIN')

  return (
    <UsersClient
      departments={departments}
      isAdmin={isAdmin}
      initialUsers={initialUsers}
      initialMeta={{ total, page: 1, totalPages: Math.ceil(total / 20) }}
    />
  )
}
