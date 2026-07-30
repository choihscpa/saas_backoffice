import { getUserFromHeaders } from '@/lib/auth'
import { db } from '@/lib/db'
import { ApprovalStatus } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'

// 내 결재 수신함 — 현재 사용자가 결재자로 지정된 건
export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const tab = searchParams.get('tab') ?? 'pending' // pending | processed
  const page = Math.max(1, Number(searchParams.get('page') ?? 1))
  const limit = 20

  const where =
    tab === 'pending'
      ? { approverId: user.sub, status: 'PENDING' as ApprovalStatus }
      : { approverId: user.sub, status: { in: ['APPROVED', 'REJECTED'] as ApprovalStatus[] } }

  const [total, approvals] = await Promise.all([
    db.contractApproval.count({ where }),
    db.contractApproval.findMany({
      where,
      select: {
        id: true,
        step: true,
        status: true,
        comment: true,
        decidedAt: true,
        createdAt: true,
        contract: {
          select: {
            id: true,
            contractNo: true,
            contractType: true,
            amount: true,
            startDate: true,
            endDate: true,
            customer: { select: { id: true, name: true } },
            createdBy: { select: { id: true, name: true } },
          },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ])

  return NextResponse.json({
    data: approvals,
    meta: { total, page, totalPages: Math.ceil(total / limit) },
  })
}
