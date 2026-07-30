import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { db } from '@/lib/db'
import { writeAuditLog } from '@/lib/audit'
import { EXPENSE_CATEGORY_VALUES } from '@/lib/expense/categories'
import { HOUSEHOLD_CATEGORY_VALUES, inferHouseholdCategory } from '@/lib/expense/personal-categories'
import { HouseholdCategory } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

type Params = { params: { id: string } }

const PatchSchema = z.object({
  amount: z.number().positive('금액은 0보다 커야 합니다').optional(),
  supplyAmount: z.number().nonnegative('공급가액은 0 이상이어야 합니다').nullable().optional(),
  taxAmount: z.number().nonnegative('부가세는 0 이상이어야 합니다').nullable().optional(),
  expenseCategory: z.enum(EXPENSE_CATEGORY_VALUES).nullable().optional(),
  personalCategory: z.enum(HOUSEHOLD_CATEGORY_VALUES).nullable().optional(),
  isPersonalUse: z.boolean().optional(),
  expenseMemo: z.string().max(500, '적요는 500자 이하여야 합니다').nullable().optional(),
  memo: z.string().nullable().optional(),
})

export async function PATCH(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = PatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const data = parsed.data
  const existing = await db.cardStatement.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      amount: true,
      supplyAmount: true,
      taxAmount: true,
      merchantName: true,
      memo: true,
      expenseCategory: true,
      expenseItemId: true,
      travelClaimItemId: true,
      status: true,
    },
  })
  if (!existing) {
    return NextResponse.json({ error: '카드내역을 찾을 수 없습니다' }, { status: 404 })
  }
  if (existing.expenseItemId || existing.travelClaimItemId || existing.status === 'VOUCHERED') {
    return NextResponse.json({ error: '이미 결의서 또는 출장비 청구에 반영된 카드내역은 수정할 수 없습니다' }, { status: 409 })
  }

  const current = data.isPersonalUse && data.personalCategory === undefined
    ? existing
    : null
  const nextExpenseCategory = data.isPersonalUse ? null : data.expenseCategory
  const nextStatus = data.isPersonalUse
    ? 'PERSONAL_EXCLUDED'
    : data.isPersonalUse === false
      ? nextExpenseCategory ?? existing.expenseCategory
        ? 'CLASSIFIED'
        : 'UNCLASSIFIED'
      : data.expenseCategory !== undefined
        ? data.expenseCategory
          ? 'CLASSIFIED'
          : 'UNCLASSIFIED'
        : undefined
  const nextPersonalCategory = data.isPersonalUse
    ? data.personalCategory ?? (current ? inferHouseholdCategory(current.merchantName, current.memo) : 'OTHER')
    : data.isPersonalUse === false || data.expenseCategory !== undefined
      ? null
      : data.personalCategory

  const statement = await db.cardStatement.update({
    where: { id: params.id },
    data: {
      ...(data.expenseCategory !== undefined && { expenseCategory: data.expenseCategory }),
      ...(data.amount !== undefined && { amount: data.amount }),
      ...(data.supplyAmount !== undefined && { supplyAmount: data.supplyAmount }),
      ...(data.taxAmount !== undefined && { taxAmount: data.taxAmount }),
      ...(data.isPersonalUse === true && { expenseCategory: null }),
      ...(data.isPersonalUse !== undefined && { isPersonalUse: data.isPersonalUse }),
      ...(nextPersonalCategory !== undefined && { personalCategory: nextPersonalCategory as HouseholdCategory | null }),
      ...(data.expenseMemo !== undefined && { expenseMemo: data.expenseMemo }),
      ...(data.memo !== undefined && { memo: data.memo }),
      ...(nextStatus && { status: nextStatus }),
    },
  })

  await db.expenseMonthlyTask.updateMany({
    where: { period: statement.period },
    data: { status: 'CLASSIFYING' },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'CardStatement',
    resourceId: statement.id,
    before: {
      amount: String(existing.amount),
      supplyAmount: existing.supplyAmount ? String(existing.supplyAmount) : null,
      taxAmount: existing.taxAmount ? String(existing.taxAmount) : null,
      expenseCategory: existing.expenseCategory,
      status: existing.status,
    },
    after: {
      amount: String(statement.amount),
      supplyAmount: statement.supplyAmount ? String(statement.supplyAmount) : null,
      taxAmount: statement.taxAmount ? String(statement.taxAmount) : null,
      expenseCategory: statement.expenseCategory,
      status: statement.status,
    },
  })

  return NextResponse.json({ data: statement })
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const statement = await db.cardStatement.findUnique({
    where: { id: params.id },
    select: {
      id: true,
      period: true,
      merchantName: true,
      amount: true,
      status: true,
      expenseItemId: true,
    },
  })
  if (!statement) {
    return NextResponse.json({ error: '카드내역을 찾을 수 없습니다' }, { status: 404 })
  }
  if (statement.expenseItemId || statement.status === 'VOUCHERED') {
    return NextResponse.json({ error: '지출결의서에 반영된 카드내역은 삭제할 수 없습니다' }, { status: 409 })
  }

  await db.cardStatement.delete({ where: { id: params.id } })
  await db.expenseMonthlyTask.updateMany({
    where: { period: statement.period },
    data: { status: 'CLASSIFYING' },
  })
  await writeAuditLog({
    userId: user.sub,
    action: 'DELETE',
    resourceType: 'CardStatement',
    resourceId: statement.id,
    before: {
      period: statement.period,
      merchantName: statement.merchantName,
      amount: String(statement.amount),
      status: statement.status,
    },
  })

  return NextResponse.json({ data: { id: statement.id } })
}
