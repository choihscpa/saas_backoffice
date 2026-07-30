import { diffObjects, writeAuditLog } from '@/lib/audit'
import { db } from '@/lib/db'
import { EXPENSE_CATEGORY_VALUES } from '@/lib/expense/categories'
import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

type Params = { params: { id: string } }

const PatchSchema = z.object({
  keyword: z.string().trim().min(1, '키워드를 입력하세요').max(100, '키워드는 100자 이하여야 합니다').optional(),
  target: z.enum(['ALL', 'MERCHANT_NAME', 'MERCHANT_CATEGORY']).optional(),
  expenseCategory: z.enum(EXPENSE_CATEGORY_VALUES).optional(),
  priority: z.number().int().min(1).max(999).optional(),
  isActive: z.boolean().optional(),
  memo: z.string().max(300, '메모는 300자 이하여야 합니다').nullable().optional(),
})

export async function PATCH(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = PatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const before = await db.expenseClassificationRule.findUnique({ where: { id: params.id } })
  if (!before) {
    return NextResponse.json({ error: '자동분류 규칙을 찾을 수 없습니다' }, { status: 404 })
  }

  const data = parsed.data
  const after = await db.expenseClassificationRule.update({
    where: { id: params.id },
    data: {
      ...(data.keyword !== undefined && { keyword: data.keyword }),
      ...(data.target !== undefined && { target: data.target }),
      ...(data.expenseCategory !== undefined && { expenseCategory: data.expenseCategory }),
      ...(data.priority !== undefined && { priority: data.priority }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
      ...(data.memo !== undefined && { memo: data.memo || null }),
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'ExpenseClassificationRule',
    resourceId: after.id,
    changes: diffObjects(toAuditObject(before), toAuditObject(after)),
  })

  return NextResponse.json({ data: after })
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const before = await db.expenseClassificationRule.findUnique({ where: { id: params.id } })
  if (!before) {
    return NextResponse.json({ error: '자동분류 규칙을 찾을 수 없습니다' }, { status: 404 })
  }

  await db.expenseClassificationRule.delete({ where: { id: params.id } })
  await writeAuditLog({
    userId: user.sub,
    action: 'DELETE',
    resourceType: 'ExpenseClassificationRule',
    resourceId: before.id,
    before: toAuditObject(before),
  })

  return NextResponse.json({ data: { id: before.id } })
}

function toAuditObject(rule: {
  keyword: string
  target: string
  expenseCategory: string
  priority: number
  isActive: boolean
  memo: string | null
}): Record<string, unknown> {
  return {
    keyword: rule.keyword,
    target: rule.target,
    expenseCategory: rule.expenseCategory,
    priority: rule.priority,
    isActive: rule.isActive,
    memo: rule.memo,
  }
}
