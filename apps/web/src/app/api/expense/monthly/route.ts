import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { db } from '@/lib/db'
import { ExpenseMonthlyTaskStatus } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const COLLECTION_TARGETS = [
  { cardCompany: 'HYUNDAI', cardOwnerType: 'PERSONAL', label: '현대 개인카드' },
  { cardCompany: 'SHINHAN', cardOwnerType: 'CORPORATE', label: '신한 법인카드' },
  { cardCompany: 'SHINHAN', cardOwnerType: 'PERSONAL', label: '신한 개인카드' },
  { cardCompany: 'BC', cardOwnerType: 'PERSONAL', label: 'BC 개인카드' },
] as const

const UpsertSchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/, '기간 형식은 YYYY-MM입니다'),
  status: z.enum(['PENDING', 'COLLECTING', 'CLASSIFYING', 'VOUCHER_DRAFTED', 'ERP_INPUT', 'EVIDENCE_READY', 'REQUESTED', 'COMPLETED']).optional(),
  requestedTo: z.string().email('요청 대상 이메일을 확인하세요').optional().or(z.literal('')),
  memo: z.string().max(500, '메모는 500자 이하여야 합니다').optional(),
})

function defaultPeriod() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const period = searchParams.get('period') ?? defaultPeriod()

  const task = await db.expenseMonthlyTask.upsert({
    where: { period },
    update: {},
    create: { period },
    include: {
      batches: true,
      vouchers: {
        select: { id: true, voucherNo: true, title: true, status: true, totalAmount: true, createdAt: true },
        orderBy: { createdAt: 'desc' },
      },
    },
  })

  const [
    statementCount,
    unclassifiedCount,
    personalExcludedCount,
    classifiedCount,
    voucherableAmount,
    batchSummary,
    statementSummary,
  ] = await Promise.all([
    db.cardStatement.count({ where: { period } }),
    db.cardStatement.count({ where: { period, status: 'UNCLASSIFIED' } }),
    db.cardStatement.count({ where: { period, status: 'PERSONAL_EXCLUDED' } }),
    db.cardStatement.count({ where: { period, status: { in: ['CLASSIFIED', 'VOUCHERED'] } } }),
    db.cardStatement.aggregate({
      where: { period, isPersonalUse: false, expenseCategory: { not: null } },
      _sum: { amount: true },
    }),
    db.expenseImportBatch.groupBy({
      by: ['cardCompany', 'cardOwnerType'],
      where: { period },
      _count: { _all: true },
      _sum: { rowCount: true },
      _max: { createdAt: true },
    }),
    db.cardStatement.groupBy({
      by: ['cardCompany', 'cardOwnerType'],
      where: { period },
      _count: { _all: true },
      _sum: { amount: true, supplyAmount: true, taxAmount: true },
    }),
  ])

  const collectionTargets = COLLECTION_TARGETS.map((target) => {
    const batch = batchSummary.find((row) =>
      row.cardCompany === target.cardCompany && row.cardOwnerType === target.cardOwnerType
    )
    const statements = statementSummary.find((row) =>
      row.cardCompany === target.cardCompany && row.cardOwnerType === target.cardOwnerType
    )
    const rowCount = statements?._count._all ?? 0
    return {
      ...target,
      batchCount: batch?._count._all ?? 0,
      rowCount,
      amountTotal: Number(statements?._sum.amount ?? 0),
      supplyAmountTotal: Number(statements?._sum.supplyAmount ?? 0),
      taxAmountTotal: Number(statements?._sum.taxAmount ?? 0),
      lastCollectedAt: batch?._max.createdAt ?? null,
      collected: rowCount > 0,
    }
  })

  return NextResponse.json({
    data: {
      task,
      collectionTargets,
      summary: {
        statementCount,
        unclassifiedCount,
        classifiedCount,
        personalExcludedCount,
        voucherableAmount: Number(voucherableAmount._sum?.amount ?? 0),
        collectedTargetCount: collectionTargets.filter((target) => target.collected).length,
        totalTargetCount: collectionTargets.length,
      },
    },
  })
}

export async function POST(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = UpsertSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const data = parsed.data
  const status = data.status as ExpenseMonthlyTaskStatus | undefined
  const task = await db.expenseMonthlyTask.upsert({
    where: { period: data.period },
    update: {
      ...(status && { status }),
      ...(data.memo !== undefined && { memo: data.memo || null }),
      ...(data.requestedTo !== undefined && {
        requestedTo: data.requestedTo || null,
        requestedAt: data.requestedTo ? new Date() : null,
      }),
      ...(status === 'COMPLETED' && { completedAt: new Date() }),
    },
    create: {
      period: data.period,
      status: status ?? 'PENDING',
      memo: data.memo || null,
      requestedTo: data.requestedTo || null,
      requestedAt: data.requestedTo ? new Date() : null,
      completedAt: status === 'COMPLETED' ? new Date() : null,
    },
  })

  return NextResponse.json({ data: task })
}
