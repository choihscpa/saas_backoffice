import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const period = searchParams.get('period') ?? ''
  const targetUserId = searchParams.get('userId')

  const userFilter = hasRole(user.role, 'MANAGER')
    ? (targetUserId ? { applicantId: targetUserId } : {})
    : { applicantId: user.sub }

  const vouchers = await db.expenseVoucher.findMany({
    where: { ...userFilter, ...(period && { period }) },
    include: {
      applicant: { select: { id: true, name: true, email: true } },
      department: { select: { id: true, name: true, code: true } },
      items: { select: { id: true, groupLabel: true, amount: true, quantity: true, expenseCategory: true, expenseMemo: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return NextResponse.json({ data: vouchers })
}
