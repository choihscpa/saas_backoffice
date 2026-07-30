import { getUserFromHeaders } from '@/lib/auth'
import { db } from '@/lib/db'
import { getFiscalPeriodFilter } from '@/lib/fiscal-periods'
import { BillingStatus } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'

const RECEIVABLE_STATUSES: BillingStatus[] = ['SCHEDULED', 'INVOICED', 'PARTIALLY_PAID', 'OVERDUE']

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get('page') ?? 1))
  const limit = 30
  const search = searchParams.get('search') ?? ''
  const fiscalPeriodId = searchParams.get('fiscalPeriodId')
  const includePaid = searchParams.get('includePaid') === 'true'
  const fiscalPeriodFilter = await getFiscalPeriodFilter(fiscalPeriodId, 'billingDate')

  const statuses: BillingStatus[] = includePaid
    ? [...RECEIVABLE_STATUSES, 'PAID']
    : RECEIVABLE_STATUSES

  const where = {
    status: { in: statuses },
    ...(fiscalPeriodFilter ?? {}),
    ...(search && {
      contract: {
        OR: [
          { contractNo: { contains: search, mode: 'insensitive' as const } },
          { customer: { name: { contains: search, mode: 'insensitive' as const } } },
          { settlementCustomerName: { contains: search, mode: 'insensitive' as const } },
          { settlementAccountantName: { contains: search, mode: 'insensitive' as const } },
          { settlementCompanyContactName: { contains: search, mode: 'insensitive' as const } },
          { settlementCompanyContactEmail: { contains: search, mode: 'insensitive' as const } },
          { settlementServiceName: { contains: search, mode: 'insensitive' as const } },
        ],
      },
    }),
  }

  const [total, rows, aggregate] = await Promise.all([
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
        paidAmount: true,
        paidAt: true,
        fiscalPeriod: { select: { id: true, code: true, name: true } },
        contract: {
          select: {
            id: true,
            contractNo: true,
            isInternalSettlementTarget: true,
            settlementCustomerName: true,
            settlementAccountantName: true,
            settlementCompanyContactName: true,
            settlementCompanyContactEmail: true,
            settlementServiceName: true,
            customer: { select: { id: true, name: true, contactName: true, contactEmail: true } },
          },
        },
      },
      orderBy: [{ status: 'desc' }, { billingDate: 'asc' }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    db.billingSchedule.aggregate({
      where,
      _sum: {
        amount: true,
        paidAmount: true,
      },
    }),
  ])

  const data = rows.map((row) => {
    const amount = Number(row.amount)
    const paidAmount = Number(row.paidAmount ?? 0)
    const outstandingAmount = Math.max(amount - paidAmount, 0)
    const daysPastDue = row.status === 'OVERDUE'
      ? Math.max(Math.floor((Date.now() - row.billingDate.getTime()) / 86_400_000), 0)
      : 0

    return {
      ...row,
      outstandingAmount,
      daysPastDue,
    }
  })

  const totalAmount = Number(aggregate._sum?.amount ?? 0)
  const totalPaidAmount = Number(aggregate._sum?.paidAmount ?? 0)

  return NextResponse.json({
    data,
    summary: {
      totalAmount,
      totalPaidAmount,
      outstandingAmount: Math.max(totalAmount - totalPaidAmount, 0),
      count: total,
    },
    meta: { total, page, totalPages: Math.ceil(total / limit) },
  })
}
