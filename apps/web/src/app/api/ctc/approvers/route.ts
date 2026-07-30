import { getUserFromHeaders } from '@/lib/auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'

// 결재자 후보 목록 (MANAGER/ADMIN 활성 사용자) — 결재 요청 모달에서 사용
export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const approvers = await db.user.findMany({
    where: {
      isActive: true,
      role: { in: ['MANAGER', 'ADMIN'] },
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      department: { select: { id: true, name: true } },
    },
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
  })

  return NextResponse.json({ data: approvers })
}
