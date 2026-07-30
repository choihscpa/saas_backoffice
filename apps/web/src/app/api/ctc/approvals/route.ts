import { getUserFromHeaders } from '@/lib/auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'

// 관리자/매니저용 결재 대기 계약 목록
export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const myPendingOnly = searchParams.get('myPending') === 'true'
  const page = Math.max(1, Number(searchParams.get('page') ?? 1))
  const limit = 20

  const where = {
    status: 'PENDING_APPROVAL' as const,
    ...(myPendingOnly && {
      approvals: { some: { approverId: user.sub, status: 'PENDING' as const } },
    }),
  }

  const [total, contracts] = await Promise.all([
    db.contract.count({ where }),
    db.contract.findMany({
      where,
      select: {
        id: true,
        contractNo: true,
        contractType: true,
        amount: true,
        startDate: true,
        endDate: true,
        createdAt: true,
        customer: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true } },
        approvals: {
          select: {
            id: true,
            step: true,
            status: true,
            approver: { select: { id: true, name: true } },
            decidedAt: true,
          },
          orderBy: { step: 'asc' },
        },
      },
      orderBy: { updatedAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ])

  return NextResponse.json({
    data: contracts,
    meta: { total, page, totalPages: Math.ceil(total / limit) },
  })
}
