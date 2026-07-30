import { writeAuditLog } from '@/lib/audit'
import { db } from '@/lib/db'
import { inferExpenseCategory } from '@/lib/expense/classification'
import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const ReclassifySchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/, '기간 형식은 YYYY-MM입니다'),
  onlyUnclassified: z.boolean().default(false),
})

export async function POST(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = ReclassifySchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const { period, onlyUnclassified } = parsed.data
  const [rules, statements] = await Promise.all([
    db.expenseClassificationRule.findMany({
      where: { isActive: true },
      select: { keyword: true, target: true, expenseCategory: true },
      orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
    }),
    db.cardStatement.findMany({
      where: {
        period,
        isPersonalUse: false,
        expenseItemId: null,
        status: onlyUnclassified ? 'UNCLASSIFIED' : { not: 'VOUCHERED' },
      },
      select: {
        id: true,
        merchantName: true,
        memo: true,
        expenseCategory: true,
        status: true,
      },
      take: 1000,
    }),
  ])

  let changedCount = 0
  let classifiedCount = 0
  let unclassifiedCount = 0

  await db.$transaction(async (tx) => {
    for (const statement of statements) {
      const nextCategory = inferExpenseCategory({
        merchantName: statement.merchantName,
        merchantCategory: extractMerchantCategory(statement.memo),
      }, rules)
      const nextStatus = nextCategory ? 'CLASSIFIED' : 'UNCLASSIFIED'

      if ((statement.expenseCategory ?? null) === (nextCategory ?? null) && statement.status === nextStatus) {
        if (nextCategory) classifiedCount += 1
        else unclassifiedCount += 1
        continue
      }

      await tx.cardStatement.update({
        where: { id: statement.id },
        data: {
          expenseCategory: nextCategory ?? null,
          status: nextStatus,
        },
      })
      changedCount += 1
      if (nextCategory) classifiedCount += 1
      else unclassifiedCount += 1
    }

    await tx.expenseMonthlyTask.updateMany({
      where: { period },
      data: { status: 'CLASSIFYING' },
    })
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'CardStatement',
    resourceId: `reclassify:${period}`,
    changes: {
      period,
      onlyUnclassified,
      targetCount: statements.length,
      changedCount,
      classifiedCount,
      unclassifiedCount,
    },
  })

  return NextResponse.json({
    data: {
      targetCount: statements.length,
      changedCount,
      classifiedCount,
      unclassifiedCount,
    },
  })
}

function extractMerchantCategory(memo: string | null): string {
  if (!memo) return ''
  const matched = memo.match(/업종:\s*([^/]+)/)
  return matched?.[1]?.trim() ?? ''
}
