import { writeAuditLog } from '@/lib/audit'
import { db } from '@/lib/db'
import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { NextRequest, NextResponse } from 'next/server'

type Params = { params: { id: string } }

const DELETABLE_STATUSES = ['DRAFT', 'REJECTED'] as const

export async function DELETE(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const voucher = await db.expenseVoucher.findUnique({
    where: { id: params.id },
    include: {
      items: {
        select: {
          id: true,
          cardStatements: { select: { id: true } },
        },
      },
    },
  })
  if (!voucher) {
    return NextResponse.json({ error: '지출결의서를 찾을 수 없습니다' }, { status: 404 })
  }
  if (!DELETABLE_STATUSES.includes(voucher.status as (typeof DELETABLE_STATUSES)[number])) {
    return NextResponse.json({ error: '제출, 승인, ERP 전송된 지출결의서는 삭제할 수 없습니다' }, { status: 409 })
  }

  const statementIds = voucher.items.flatMap((item) => item.cardStatements.map((statement) => statement.id))
  await db.$transaction(async (tx) => {
    if (statementIds.length > 0) {
      await tx.cardStatement.updateMany({
        where: { id: { in: statementIds } },
        data: { expenseItemId: null, status: 'CLASSIFIED' },
      })
    }

    await tx.expenseVoucher.delete({ where: { id: voucher.id } })
    await tx.expenseMonthlyTask.updateMany({
      where: { period: voucher.period },
      data: { status: 'CLASSIFYING' },
    })
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'DELETE',
    resourceType: 'ExpenseVoucher',
    resourceId: voucher.id,
    before: {
      voucherNo: voucher.voucherNo,
      period: voucher.period,
      status: voucher.status,
      totalAmount: String(voucher.totalAmount),
      restoredStatementCount: statementIds.length,
    },
  })

  return NextResponse.json({
    data: {
      id: voucher.id,
      restoredStatementCount: statementIds.length,
    },
  })
}
