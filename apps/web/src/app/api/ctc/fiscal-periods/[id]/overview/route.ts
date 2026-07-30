import { getUserFromHeaders } from '@/lib/auth'
import { db } from '@/lib/db'
import { buildFiscalPeriodDateWhere } from '@/lib/fiscal-periods'
import { BillingStatus, ContractStatus } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'

type Params = { params: { id: string } }

const RECEIVABLE_STATUSES: BillingStatus[] = ['INVOICED', 'PARTIALLY_PAID', 'OVERDUE']

function sumDecimal(rows: Array<{ amount: unknown }>) {
  return rows.reduce((sum, row) => sum + Number(row.amount ?? 0), 0)
}

export async function GET(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const period = await db.fiscalPeriod.findUnique({ where: { id: params.id } })
  if (!period) return NextResponse.json({ error: '회계기간을 찾을 수 없습니다' }, { status: 404 })

  const contractWhere = {
    OR: [
      { fiscalPeriodId: period.id },
      { fiscalPeriodId: null, ...buildFiscalPeriodDateWhere(period, 'startDate') },
    ],
  }
  const billingWhere = {
    OR: [
      { fiscalPeriodId: period.id },
      { fiscalPeriodId: null, ...buildFiscalPeriodDateWhere(period, 'billingDate') },
    ],
  }

  const [contracts, billings] = await Promise.all([
    db.contract.findMany({
      where: contractWhere,
      select: {
        id: true,
        status: true,
        amount: true,
        customer: { select: { id: true, name: true } },
      },
    }),
    db.billingSchedule.findMany({
      where: billingWhere,
      select: {
        id: true,
        status: true,
        amount: true,
        paidAmount: true,
        contract: {
          select: {
            customer: { select: { id: true, name: true } },
          },
        },
      },
    }),
  ])

  const contractStatusCounts = Object.fromEntries(
    Object.values(ContractStatus).map((status) => [status, 0]),
  ) as Record<ContractStatus, number>
  for (const contract of contracts) {
    contractStatusCounts[contract.status] += 1
  }

  const billingStatusCounts = Object.fromEntries(
    Object.values(BillingStatus).map((status) => [status, 0]),
  ) as Record<BillingStatus, number>
  for (const billing of billings) {
    billingStatusCounts[billing.status] += 1
  }

  const billedAmount = sumDecimal(billings)
  const paidAmount = billings.reduce((sum, row) => sum + Number(row.paidAmount ?? 0), 0)
  const receivableAmount = billings
    .filter((row) => RECEIVABLE_STATUSES.includes(row.status))
    .reduce((sum, row) => sum + Math.max(Number(row.amount) - Number(row.paidAmount ?? 0), 0), 0)

  const customerMap = new Map<string, {
    customerId: string
    customerName: string
    contractCount: number
    contractAmount: number
    billingAmount: number
    paidAmount: number
    receivableAmount: number
  }>()

  for (const contract of contracts) {
    const key = contract.customer.id
    const current = customerMap.get(key) ?? {
      customerId: key,
      customerName: contract.customer.name,
      contractCount: 0,
      contractAmount: 0,
      billingAmount: 0,
      paidAmount: 0,
      receivableAmount: 0,
    }
    current.contractCount += 1
    current.contractAmount += Number(contract.amount)
    customerMap.set(key, current)
  }

  for (const billing of billings) {
    const key = billing.contract.customer.id
    const current = customerMap.get(key) ?? {
      customerId: key,
      customerName: billing.contract.customer.name,
      contractCount: 0,
      contractAmount: 0,
      billingAmount: 0,
      paidAmount: 0,
      receivableAmount: 0,
    }
    current.billingAmount += Number(billing.amount)
    current.paidAmount += Number(billing.paidAmount ?? 0)
    if (RECEIVABLE_STATUSES.includes(billing.status)) {
      current.receivableAmount += Math.max(Number(billing.amount) - Number(billing.paidAmount ?? 0), 0)
    }
    customerMap.set(key, current)
  }

  return NextResponse.json({
    data: {
      period: { id: period.id, code: period.code, name: period.name },
      summary: {
        contractCount: contracts.length,
        contractAmount: sumDecimal(contracts),
        billingCount: billings.length,
        billedAmount,
        paidAmount,
        receivableAmount,
      },
      contractStatusCounts,
      billingStatusCounts,
      customerSummaries: Array.from(customerMap.values())
        .sort((a, b) => b.contractAmount + b.billingAmount - (a.contractAmount + a.billingAmount))
        .slice(0, 20),
    },
  })
}
