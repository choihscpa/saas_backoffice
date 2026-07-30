import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { CardCompany, CardOwnerType, CardStatementStatus, ExpenseCategory, HouseholdCategory } from '@prisma/client'
import { EXPENSE_CATEGORY_VALUES } from '@/lib/expense/categories'
import { HOUSEHOLD_CATEGORY_VALUES, inferHouseholdCategory } from '@/lib/expense/personal-categories'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const CreateSchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/, '기간 형식은 YYYY-MM입니다'),
  cardCompany: z.enum(['SHINHAN', 'HYUNDAI', 'BC']),
  cardOwnerType: z.enum(['CORPORATE', 'PERSONAL']),
  cardLast4: z.string().max(4).optional(),
  approvalNo: z.string().optional(),
  merchantBizNo: z.string().optional(),
  usedAt: z.string().min(1, '사용일을 입력하세요'),
  merchantName: z.string().min(1, '사용처를 입력하세요'),
  amount: z.number().positive('금액은 0보다 커야 합니다'),
  supplyAmount: z.number().nonnegative().optional(),
  taxAmount: z.number().nonnegative().optional(),
  expenseCategory: z.enum(EXPENSE_CATEGORY_VALUES).optional(),
  personalCategory: z.enum(HOUSEHOLD_CATEGORY_VALUES).optional(),
  isPersonalUse: z.boolean().default(false),
  expenseMemo: z.string().max(500, '적요는 500자 이하여야 합니다').optional(),
  memo: z.string().optional(),
})

const STATUS_VALUES = ['UNCLASSIFIED', 'CLASSIFIED', 'PERSONAL_EXCLUDED', 'VOUCHERED'] as const
const CARD_COMPANY_VALUES = ['SHINHAN', 'HYUNDAI', 'BC'] as const
const CARD_OWNER_TYPE_VALUES = ['CORPORATE', 'PERSONAL'] as const

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const period = searchParams.get('period') ?? ''
  const statusParam = searchParams.get('status')
  const cardCompanyParam = searchParams.get('cardCompany')
  const cardOwnerTypeParam = searchParams.get('cardOwnerType')
  const expenseCategoryParam = searchParams.get('expenseCategory')
  const personalCategoryParam = searchParams.get('personalCategory')
  const cardLast4 = searchParams.get('cardLast4')?.trim() ?? ''
  const search = searchParams.get('search') ?? ''
  const status = STATUS_VALUES.find((value) => value === statusParam)
  const cardCompany = CARD_COMPANY_VALUES.find((value) => value === cardCompanyParam)
  const cardOwnerType = CARD_OWNER_TYPE_VALUES.find((value) => value === cardOwnerTypeParam)
  const expenseCategory = EXPENSE_CATEGORY_VALUES.find((value) => value === expenseCategoryParam)
  const personalCategory = HOUSEHOLD_CATEGORY_VALUES.find((value) => value === personalCategoryParam)

  const targetUserId = searchParams.get('userId')
  const userFilter = hasRole(user.role, 'MANAGER')
    ? (targetUserId ? { userId: targetUserId } : {})
    : { userId: user.sub }

  const statements = await db.cardStatement.findMany({
    where: {
      ...userFilter,
      ...(period && { period }),
      ...(status && { status: status as CardStatementStatus }),
      ...(cardCompany && { cardCompany: cardCompany as CardCompany }),
      ...(cardOwnerType && { cardOwnerType: cardOwnerType as CardOwnerType }),
      ...(expenseCategory && { expenseCategory: expenseCategory as ExpenseCategory }),
      ...(personalCategory && { personalCategory: personalCategory as HouseholdCategory }),
      ...(cardLast4 && { cardLast4 }),
      ...(search && { merchantName: { contains: search, mode: 'insensitive' } }),
    },
    orderBy: { usedAt: 'desc' },
    take: 200,
  })

  return NextResponse.json({ data: statements })
}

export async function POST(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = CreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const data = parsed.data
  const task = await db.expenseMonthlyTask.upsert({
    where: { period: data.period },
    update: { status: 'COLLECTING' },
    create: { period: data.period, status: 'COLLECTING' },
  })

  const batch = await db.expenseImportBatch.create({
    data: {
      monthlyTaskId: task.id,
      period: data.period,
      cardCompany: data.cardCompany as CardCompany,
      cardOwnerType: data.cardOwnerType as CardOwnerType,
      importedById: user.sub,
      rowCount: 1,
    },
  })

  const isPersonalUse = data.isPersonalUse

  const statement = await db.cardStatement.create({
    data: {
      importBatchId: batch.id,
      userId: user.sub,
      period: data.period,
      cardCompany: data.cardCompany,
      cardOwnerType: data.cardOwnerType,
      cardLast4: data.cardLast4 || null,
      approvalNo: data.approvalNo || null,
      merchantBizNo: data.merchantBizNo || null,
      usedAt: new Date(data.usedAt),
      merchantName: data.merchantName,
      amount: data.amount,
      supplyAmount: data.supplyAmount ?? null,
      taxAmount: data.taxAmount ?? null,
      expenseCategory: isPersonalUse ? null : data.expenseCategory as ExpenseCategory | undefined,
      personalCategory: isPersonalUse ? data.personalCategory ?? inferHouseholdCategory(data.merchantName, data.memo) : null,
      isPersonalUse,
      status: isPersonalUse ? 'PERSONAL_EXCLUDED' : data.expenseCategory ? 'CLASSIFIED' : 'UNCLASSIFIED',
      expenseMemo: data.expenseMemo || null,
      memo: data.memo || null,
    },
  })

  return NextResponse.json({ data: statement }, { status: 201 })
}

export async function DELETE(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const period = searchParams.get('period') ?? ''
  const statusParam = searchParams.get('status')
  const cardCompanyParam = searchParams.get('cardCompany')
  const cardOwnerTypeParam = searchParams.get('cardOwnerType')
  const expenseCategoryParam = searchParams.get('expenseCategory')
  const personalCategoryParam = searchParams.get('personalCategory')
  const cardLast4 = searchParams.get('cardLast4')?.trim() ?? ''
  const status = STATUS_VALUES.find((value) => value === statusParam)
  const cardCompany = CARD_COMPANY_VALUES.find((value) => value === cardCompanyParam)
  const cardOwnerType = CARD_OWNER_TYPE_VALUES.find((value) => value === cardOwnerTypeParam)
  const expenseCategory = EXPENSE_CATEGORY_VALUES.find((value) => value === expenseCategoryParam)
  const personalCategory = HOUSEHOLD_CATEGORY_VALUES.find((value) => value === personalCategoryParam)
  if (!/^\d{4}-\d{2}$/.test(period)) {
    return NextResponse.json({ error: '삭제할 기간을 YYYY-MM 형식으로 지정하세요' }, { status: 400 })
  }
  if (status === 'VOUCHERED') {
    return NextResponse.json({ error: '지출결의서에 반영된 카드내역은 삭제할 수 없습니다' }, { status: 409 })
  }

  const where = {
    period,
    expenseItemId: null,
    ...(status ? { status: status as CardStatementStatus } : { status: { not: 'VOUCHERED' as const } }),
    ...(cardCompany && { cardCompany: cardCompany as CardCompany }),
    ...(cardOwnerType && { cardOwnerType: cardOwnerType as CardOwnerType }),
    ...(expenseCategory && { expenseCategory: expenseCategory as ExpenseCategory }),
    ...(personalCategory && { personalCategory: personalCategory as HouseholdCategory }),
    ...(cardLast4 && { cardLast4 }),
  }
  const deleted = await db.cardStatement.deleteMany({ where })
  await db.expenseMonthlyTask.updateMany({
    where: { period },
    data: { status: 'CLASSIFYING' },
  })
  await writeAuditLog({
    userId: user.sub,
    action: 'DELETE',
    resourceType: 'CardStatement',
    resourceId: `period:${period}`,
    changes: {
      period,
      cardCompany: cardCompany ?? null,
      cardOwnerType: cardOwnerType ?? null,
      expenseCategory: expenseCategory ?? null,
      personalCategory: personalCategory ?? null,
      cardLast4: cardLast4 || null,
      status: status ?? null,
      deletedCount: deleted.count,
    },
  })

  return NextResponse.json({ data: { deletedCount: deleted.count } })
}
