import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { db } from '@/lib/db'
import { getExpenseCategoryLabelMap } from '@/lib/expense/category-settings'
import { generateExpenseVoucherNo } from '@/lib/expense/numbering'
import type { ExpenseCategory, Prisma } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const GenerateSchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/, '기간 형식은 YYYY-MM입니다'),
  title: z.string().min(1, '제목을 입력하세요').optional(),
  reason: z.string().optional(),
})

const OWNER_LABEL: Record<string, string> = {
  CORPORATE: '법인카드',
  PERSONAL: '개인카드',
}

type StatementForRule = {
  merchantName: string
  expenseCategory: ExpenseCategory | null
}

export async function POST(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = GenerateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const { period, title, reason } = parsed.data
  const categoryLabels = await getExpenseCategoryLabelMap()
  const statements = await db.cardStatement.findMany({
    where: {
      period,
      isPersonalUse: false,
      expenseCategory: { notIn: ['TRAVEL'] },
      expenseItemId: null,
      travelClaimItemId: null,
    },
    orderBy: { usedAt: 'asc' },
  })

  if (statements.length === 0) {
    return NextResponse.json({ error: '결의서로 묶을 분류 완료 카드내역이 없습니다' }, { status: 409 })
  }

  const task = await db.expenseMonthlyTask.upsert({
    where: { period },
    update: { status: 'VOUCHER_DRAFTED' },
    create: { period, status: 'VOUCHER_DRAFTED' },
  })

  const grouped = new Map<string, typeof statements>()
  for (const statement of statements) {
    const key = `${statement.cardOwnerType}:${statement.expenseCategory ?? 'OTHER'}`
    grouped.set(key, [...(grouped.get(key) ?? []), statement])
  }

  const voucherNo = await generateExpenseVoucherNo(period)
  const { voucher, learnedRuleCount } = await db.$transaction(async (tx) => {
    const created = await tx.expenseVoucher.create({
      data: {
        monthlyTaskId: task.id,
        voucherNo,
        applicantId: user.sub,
        departmentId: user.departmentId,
        period,
        title: title ?? `${period} 경비청구`,
        reason: reason || null,
        totalAmount: statements.reduce((sum, row) => sum + Number(row.amount), 0),
      },
    })

    for (const groupRows of grouped.values()) {
      const first = groupRows[0]
      const amount = groupRows.reduce((sum, row) => sum + Number(row.amount), 0)
      const supplyAmount = groupRows.reduce((sum, row) => sum + Number(row.supplyAmount ?? row.amount), 0)
      const taxAmount = groupRows.reduce((sum, row) => sum + Number(row.taxAmount ?? 0), 0)
      const categoryLabel = first.expenseCategory ? categoryLabels[first.expenseCategory] : '기타'
      const ownerLabel = OWNER_LABEL[first.cardOwnerType] ?? '카드'
      const expenseMemo = groupRows
        .map((row) => row.expenseMemo)
        .filter((memo): memo is string => Boolean(memo))
        .join(' / ')
      const item = await tx.expenseItem.create({
        data: {
          voucherId: created.id,
          date: first.usedAt,
          description: `[${ownerLabel}] ${categoryLabel} ${groupRows.length}건`,
          groupLabel: `[${ownerLabel}] ${categoryLabel} ${groupRows.length}건`,
          expenseCategory: first.expenseCategory,
          quantity: groupRows.length,
          unit: '건',
          unitPrice: amount,
          amount,
          supplyAmount,
          taxAmount,
          expenseMemo: expenseMemo || null,
          isPersonalUse: false,
        },
      })
      await tx.cardStatement.updateMany({
        where: { id: { in: groupRows.map((row) => row.id) } },
        data: { expenseItemId: item.id, status: 'VOUCHERED' },
      })
    }

    const learnedCount = await learnMerchantClassificationRules(tx, statements, period)
    const voucher = await tx.expenseVoucher.findUniqueOrThrow({
      where: { id: created.id },
      include: { items: true },
    })

    return { voucher, learnedRuleCount: learnedCount }
  })

  return NextResponse.json({ data: { ...voucher, learnedRuleCount } }, { status: 201 })
}

async function learnMerchantClassificationRules(
  tx: Prisma.TransactionClient,
  statements: StatementForRule[],
  period: string,
): Promise<number> {
  const candidates = new Map<string, ExpenseCategory>()
  for (const statement of statements) {
    const keyword = statement.merchantName.trim()
    if (!keyword || keyword.length < 2 || !statement.expenseCategory) continue
    if (!candidates.has(keyword)) candidates.set(keyword, statement.expenseCategory)
  }
  if (candidates.size === 0) return 0

  const keywords = Array.from(candidates.keys())
  const existingRules = await tx.expenseClassificationRule.findMany({
    where: {
      target: 'MERCHANT_NAME',
      keyword: { in: keywords },
    },
    select: { keyword: true },
  })
  const existingKeywords = new Set(existingRules.map((rule) => rule.keyword))
  const rulesToCreate = keywords
    .filter((keyword) => !existingKeywords.has(keyword))
    .map((keyword) => ({
      keyword,
      target: 'MERCHANT_NAME' as const,
      expenseCategory: candidates.get(keyword) ?? 'OTHER',
      priority: 50,
      isActive: true,
      memo: `${period} 지출결의서 생성 시 자동 반영`,
    }))

  if (rulesToCreate.length === 0) return 0
  const result = await tx.expenseClassificationRule.createMany({ data: rulesToCreate })
  return result.count
}
