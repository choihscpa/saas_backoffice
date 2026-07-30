import { writeAuditLog } from '@/lib/audit'
import { db } from '@/lib/db'
import { EXPENSE_CATEGORY_VALUES } from '@/lib/expense/categories'
import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const RuleSchema = z.object({
  keyword: z.string().trim().min(1, '키워드를 입력하세요').max(100, '키워드는 100자 이하여야 합니다'),
  target: z.enum(['ALL', 'MERCHANT_NAME', 'MERCHANT_CATEGORY']).default('ALL'),
  expenseCategory: z.enum(EXPENSE_CATEGORY_VALUES),
  priority: z.number().int().min(1).max(999).default(100),
  isActive: z.boolean().default(true),
  memo: z.string().max(300, '메모는 300자 이하여야 합니다').optional(),
})

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const rules = await db.expenseClassificationRule.findMany({
    orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
  })

  return NextResponse.json({ data: rules })
}

export async function POST(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = RuleSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const data = parsed.data
  const rule = await db.expenseClassificationRule.create({
    data: {
      keyword: data.keyword,
      target: data.target,
      expenseCategory: data.expenseCategory,
      priority: data.priority,
      isActive: data.isActive,
      memo: data.memo || null,
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'ExpenseClassificationRule',
    resourceId: rule.id,
    after: rule,
  })

  return NextResponse.json({ data: rule }, { status: 201 })
}
