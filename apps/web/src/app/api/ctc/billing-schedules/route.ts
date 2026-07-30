import { getUserFromHeaders } from '@/lib/auth'
import { db } from '@/lib/db'
import { getFiscalPeriodFilter } from '@/lib/fiscal-periods'
import { BillingStatus } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'

// 전체 청구 일정 목록 조회 (청구 관리 페이지)
export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get('page') ?? 1))
  const limit = 30
  const status = searchParams.get('status')
  const search = searchParams.get('search') ?? ''
  const from = searchParams.get('from')
  const to = searchParams.get('to')
  const fiscalPeriodId = searchParams.get('fiscalPeriodId')
  const view = searchParams.get('view')
  const excludeCompleted = searchParams.get('excludeCompleted') === 'true'
  const fiscalPeriodFilter = await getFiscalPeriodFilter(fiscalPeriodId, 'billingDate')
  const billingDate = {
    ...(from && { gte: new Date(from) }),
    ...(to && { lte: new Date(to) }),
  }

  // 상태 필터: 특정 상태 지정 > 완료 제외 > 전체
  const statusWhere = status
    ? { status: status as BillingStatus }
    : excludeCompleted
      ? { status: { notIn: ['PAID', 'CANCELLED'] as BillingStatus[] } }
      : {}

  const where = {
    ...statusWhere,
    ...(Object.keys(billingDate).length > 0 && { billingDate }),
    ...(fiscalPeriodFilter ?? {}),
    ...(search && {
      contract: {
        OR: [
          { contractNo: { contains: search, mode: 'insensitive' as const } },
          { customer: { name: { contains: search, mode: 'insensitive' as const } } },
        ],
      },
    }),
  }

  const [total, schedules] = await Promise.all([
    db.billingSchedule.count({ where }),
    db.billingSchedule.findMany({
      where,
      select: {
        id: true,
        note: true,
        billingDate: true,
        amount: true,
        status: true,
        invoiceNo: true,
        invoiceSentAt: true,
        taxInvoiceNo: true,
        taxInvoiceRequestedAt: true,
        paidAmount: true,
        paidAt: true,
        createdAt: true,
        fiscalPeriod: { select: { id: true, code: true, name: true } },
        contract: {
          select: {
            id: true,
            contractNo: true,
            contractType: true,
            billingCycle: true,
            startDate: true,
            customer: { select: { id: true, name: true, contactEmail: true, contactName: true } },
          },
        },
      },
      orderBy: view === 'customer'
        ? [{ contract: { customer: { name: 'asc' } } }, { billingDate: 'asc' }]
        : { billingDate: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ])

  return NextResponse.json({
    data: schedules,
    meta: { total, page, totalPages: Math.ceil(total / limit) },
  })
}
