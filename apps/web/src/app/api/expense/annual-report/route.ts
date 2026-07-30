import { db } from '@/lib/db'
import { EXPENSE_CATEGORY_LABEL } from '@/lib/expense/categories'
import { HOUSEHOLD_CATEGORY_LABEL } from '@/lib/expense/personal-categories'
import { getUserFromHeaders } from '@/lib/route-auth'
import { CardCompany, CardOwnerType } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'

const CARD_COMPANY_LABEL: Record<CardCompany, string> = {
  SHINHAN: '신한카드',
  HYUNDAI: '현대카드',
  BC: 'BC카드',
}

const CARD_OWNER_LABEL: Record<CardOwnerType, string> = {
  CORPORATE: '법인',
  PERSONAL: '개인',
}

type MonthlyRow = {
  month: number
  period: string
  amount: number
  count: number
  personalAmount: number
  personalCount: number
  unclassifiedCount: number
}

type TotalRow = {
  key: string
  label: string
  amount: number
  count: number
}

type MatrixRow = TotalRow & {
  cardAmounts: Record<string, number>
}

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const year = searchParams.get('year') ?? new Date().getFullYear().toString()
  const selectedPeriod = searchParams.get('period') ?? `${year}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
  if (!/^\d{4}$/.test(year)) {
    return NextResponse.json({ error: '연도 형식은 YYYY입니다' }, { status: 400 })
  }
  if (!/^\d{4}-\d{2}$/.test(selectedPeriod) || !selectedPeriod.startsWith(`${year}-`)) {
    return NextResponse.json({ error: '선택 월은 조회 연도 안의 YYYY-MM 형식이어야 합니다' }, { status: 400 })
  }

  const statements = await db.cardStatement.findMany({
    where: {
      period: { startsWith: `${year}-` },
    },
    select: {
      period: true,
      cardCompany: true,
      cardOwnerType: true,
      amount: true,
      isPersonalUse: true,
      expenseCategory: true,
      personalCategory: true,
      status: true,
    },
    orderBy: [{ period: 'asc' }],
  })

  const monthly = Array.from({ length: 12 }, (_, index): MonthlyRow => {
    const month = index + 1
    return {
      month,
      period: `${year}-${String(month).padStart(2, '0')}`,
      amount: 0,
      count: 0,
      personalAmount: 0,
      personalCount: 0,
      unclassifiedCount: 0,
    }
  })
  const categoryTotals = new Map<string, TotalRow>()
  const cardTotals = new Map<string, TotalRow>()
  const personalTotals = new Map<string, TotalRow>()
  const matrixRows = new Map<string, MatrixRow>()
  const selectedCardTotals = new Map<string, TotalRow>()
  const selectedPersonalTotals = new Map<string, TotalRow>()
  const selectedMatrixRows = new Map<string, MatrixRow>()
  let selectedAmount = 0
  let selectedPersonalAmount = 0

  for (const statement of statements) {
    const monthIndex = Number(statement.period.slice(5, 7)) - 1
    const month = monthly[monthIndex]
    if (!month) continue

    if (statement.isPersonalUse) {
      const amount = Number(statement.amount)
      month.personalAmount += amount
      month.personalCount += 1
      const category = statement.personalCategory ?? 'OTHER'
      appendTotal(personalTotals, category, HOUSEHOLD_CATEGORY_LABEL[category], amount)
      if (statement.period === selectedPeriod) {
        selectedPersonalAmount += amount
        appendTotal(selectedPersonalTotals, category, HOUSEHOLD_CATEGORY_LABEL[category], amount)
      }
      continue
    }
    if (!statement.expenseCategory) {
      month.unclassifiedCount += 1
      continue
    }

    const amount = Number(statement.amount)
    month.amount += amount
    month.count += 1

    const category = statement.expenseCategory
    appendTotal(categoryTotals, category, EXPENSE_CATEGORY_LABEL[category], amount)

    const cardKey = `${statement.cardCompany}:${statement.cardOwnerType}`
    const cardLabel = `${CARD_COMPANY_LABEL[statement.cardCompany]} ${CARD_OWNER_LABEL[statement.cardOwnerType]}`
    appendTotal(cardTotals, cardKey, cardLabel, amount)
    appendMatrix(matrixRows, category, EXPENSE_CATEGORY_LABEL[category], cardKey, amount)

    if (statement.period === selectedPeriod) {
      selectedAmount += amount
      appendTotal(selectedCardTotals, cardKey, cardLabel, amount)
      appendMatrix(selectedMatrixRows, category, EXPENSE_CATEGORY_LABEL[category], cardKey, amount)
    }
  }

  const annualAmount = monthly.reduce((sum, row) => sum + row.amount, 0)
  const annualPersonalAmount = monthly.reduce((sum, row) => sum + row.personalAmount, 0)
  const activeMonths = monthly.filter((row) => row.amount > 0)
  const peak = monthly.reduce((max, row) => (row.amount > max.amount ? row : max), monthly[0])
  const maxMonthlyAmount = Math.max(...monthly.map((row) => row.amount), 0)

  return NextResponse.json({
    data: {
      year,
      kpis: {
        annualAmount,
        annualPersonalAmount,
        monthlyAverage: activeMonths.length > 0 ? annualAmount / activeMonths.length : 0,
        activeMonthCount: activeMonths.length,
        peakPeriod: peak.period,
        peakAmount: peak.amount,
        maxMonthlyAmount,
      },
      monthly,
      categoryTotals: withShare(Array.from(categoryTotals.values()), annualAmount),
      cardTotals: withShare(Array.from(cardTotals.values()), annualAmount),
      cardColumns: Array.from(cardTotals.values()).sort((a, b) => b.amount - a.amount),
      expenseMatrix: withShare(Array.from(matrixRows.values()), annualAmount),
      personalTotals: withShare(Array.from(personalTotals.values()), annualPersonalAmount),
      selectedPeriod: {
        period: selectedPeriod,
        amount: selectedAmount,
        personalAmount: selectedPersonalAmount,
        cardColumns: Array.from(selectedCardTotals.values()).sort((a, b) => b.amount - a.amount),
        expenseMatrix: withShare(Array.from(selectedMatrixRows.values()), selectedAmount),
        personalTotals: withShare(Array.from(selectedPersonalTotals.values()), selectedPersonalAmount),
      },
    },
  })
}

function appendTotal(map: Map<string, TotalRow>, key: string, label: string, amount: number) {
  const current = map.get(key) ?? { key, label, amount: 0, count: 0 }
  current.amount += amount
  current.count += 1
  map.set(key, current)
}

function appendMatrix(map: Map<string, MatrixRow>, category: string, label: string, cardKey: string, amount: number) {
  const current = map.get(category) ?? { key: category, label, amount: 0, count: 0, cardAmounts: {} }
  current.amount += amount
  current.count += 1
  current.cardAmounts[cardKey] = (current.cardAmounts[cardKey] ?? 0) + amount
  map.set(category, current)
}

function withShare<T extends TotalRow>(rows: T[], totalAmount: number) {
  return rows
    .sort((a, b) => b.amount - a.amount)
    .map((row) => ({
      ...row,
      share: totalAmount > 0 ? row.amount / totalAmount : 0,
    }))
}
