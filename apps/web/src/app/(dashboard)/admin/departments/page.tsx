import { getCurrentUser, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { redirect } from 'next/navigation'
import { DepartmentsClient } from './DepartmentsClient'

export const metadata = { title: '부서 관리' }

export default async function DepartmentsPage() {
  const user = await getCurrentUser()
  if (!user || !hasRole(user.role, 'MANAGER')) redirect('/')

  const departments = await db.department.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { users: { where: { isActive: true } } } } },
  })
  const initialDepartments = departments.map((row) => ({
    ...row,
    createdAt: row.createdAt.toISOString(),
  }))

  return <DepartmentsClient isAdmin={hasRole(user.role, 'ADMIN')} initialDepartments={initialDepartments} />
}
