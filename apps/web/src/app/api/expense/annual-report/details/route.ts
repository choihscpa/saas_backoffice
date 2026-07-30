import { db } from '@/lib/db'
import { EXPENSE_CATEGORY_VALUES } from '@/lib/expense/categories'
import { getUserFromHeaders } from '@/lib/route-auth'
import { CardCompany, CardOwnerType, ExpenseCategory } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'

const CARD_COMPANY_VALUES = ['SHINHAN', 'HYUNDAI', 'BC'] as const
const CARD_OWNER_TYPE_VALUES = ['CORPORATE', 'PERSONAL'] as const

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const year = searchParams.get('year') ?? ''
  const period = searchParams.get('period') ?? ''
  const expenseCategoryParam = searchParams.get('expenseCategory') ?? ''
  const cardCompanyParam = searchParams.get('cardCompany')
  const cardOwnerTypeParam = searchParams.get('cardOwnerType')

  if (!/^\d{4}$/.test(year)) {
    return NextResponse.json({ error: '연도 형식은 YYYY입니다' }, { status: 400 })
  }
  if (period && (!/^\d{4}-\d{2}$/.test(period) || !period.startsWith(`${year}-`))) {
    return NextResponse.json({ error: '월은 조회 연도 안의 YYYY-MM 형식이어야 합니다' }, { status: 400 })
  }

  const expenseCategory = EXPENSE_CATEGORY_VALUES.find((value) => value === expenseCategoryParam)
  if (!expenseCategory) {
    return NextResponse.json({ error: '경비분류를 확인하세요' }, { status: 400 })
  }

  const cardCompany = CARD_COMPANY_VALUES.find((value) => value === cardCompanyParam)
  const cardOwnerType = CARD_OWNER_TYPE_VALUES.find((value) => value === cardOwnerTypeParam)

  const statements = await db.cardStatement.findMany({
    where: {
      period: period || { startsWith: `${year}-` },
      isPersonalUse: false,
      expenseCategory: expenseCategory as ExpenseCategory,
      ...(cardCompany && { cardCompany: cardCompany as CardCompany }),
      ...(cardOwnerType && { cardOwnerType: cardOwnerType as CardOwnerType }),
    },
    select: {
      id: true,
      period: true,
      usedAt: true,
      cardCompany: true,
      cardOwnerType: true,
      cardLast4: true,
      approvalNo: true,
      merchantName: true,
      merchantBizNo: true,
      amount: true,
      supplyAmount: true,
      taxAmount: true,
      expenseMemo: true,
    },
    orderBy: [{ usedAt: 'desc' }],
    take: 500,
  })

  const totalAmount = statements.reduce((sum, row) => sum + Number(row.amount), 0)
  return NextResponse.json({
    data: {
      count: statements.length,
      totalAmount,
      statements,
    },
  })
}
