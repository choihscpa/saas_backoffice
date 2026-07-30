import { diffObjects, writeAuditLog } from '@/lib/audit'
import { db } from '@/lib/db'
import { ensureExpenseCategorySettings } from '@/lib/expense/category-settings'
import { EXPENSE_CATEGORY_VALUES } from '@/lib/expense/categories'
import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

type Params = { params: { code: string } }

const PatchSchema = z.object({
  label: z.string().trim().min(1, '분류명을 입력하세요').max(50, '분류명은 50자 이하여야 합니다').optional(),
  sortOrder: z.number().int().min(1).max(999).optional(),
  isActive: z.boolean().optional(),
  memo: z.string().max(300, '메모는 300자 이하여야 합니다').nullable().optional(),
})

const CodeSchema = z.enum(EXPENSE_CATEGORY_VALUES)

export async function PATCH(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const code = CodeSchema.safeParse(params.code)
  if (!code.success) {
    return NextResponse.json({ error: '분류 코드를 찾을 수 없습니다' }, { status: 404 })
  }

  const body = await req.json().catch(() => null)
  const parsed = PatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  await ensureExpenseCategorySettings()

  const before = await db.expenseCategorySetting.findUnique({ where: { code: code.data } })
  if (!before) {
    return NextResponse.json({ error: '분류 설정을 찾을 수 없습니다' }, { status: 404 })
  }

  const data = parsed.data
  const after = await db.expenseCategorySetting.update({
    where: { code: code.data },
    data: {
      ...(data.label !== undefined && { label: data.label }),
      ...(data.sortOrder !== undefined && { sortOrder: data.sortOrder }),
      ...(data.isActive !== undefined && { isActive: data.isActive }),
      ...(data.memo !== undefined && { memo: data.memo || null }),
    },
    select: {
      code: true,
      label: true,
      sortOrder: true,
      isActive: true,
      memo: true,
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'ExpenseCategorySetting',
    resourceId: code.data,
    changes: diffObjects(toAuditObject(before), toAuditObject(after)),
  })

  return NextResponse.json({ data: after })
}

function toAuditObject(setting: {
  code: string
  label: string
  sortOrder: number
  isActive: boolean
  memo: string | null
}): Record<string, unknown> {
  return {
    code: setting.code,
    label: setting.label,
    sortOrder: setting.sortOrder,
    isActive: setting.isActive,
    memo: setting.memo,
  }
}
