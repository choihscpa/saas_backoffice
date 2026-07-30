import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { FiscalPeriodStatus, Prisma } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const CreateSchema = z.object({
  code: z.string().trim().min(2, '회계기간 코드를 입력하세요').max(20, '회계기간 코드는 20자 이하여야 합니다'),
  name: z.string().trim().min(1, '회계기간명을 입력하세요').max(50, '회계기간명은 50자 이하여야 합니다'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '시작일 형식은 YYYY-MM-DD입니다'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '종료일 형식은 YYYY-MM-DD입니다'),
  status: z.enum(['OPEN', 'CLOSED']).default('OPEN'),
  isDefault: z.boolean().default(false),
  memo: z.string().trim().max(500, '메모는 500자 이하여야 합니다').optional(),
})

function parsePeriodDates(startDate: string, endDate: string) {
  const start = new Date(`${startDate}T00:00:00.000Z`)
  const end = new Date(`${endDate}T23:59:59.999Z`)
  return { start, end }
}

async function hasDateOverlap(start: Date, end: Date, excludeId?: string) {
  return db.fiscalPeriod.findFirst({
    where: {
      ...(excludeId && { id: { not: excludeId } }),
      startDate: { lte: end },
      endDate: { gte: start },
    },
    select: { id: true, code: true, name: true },
  })
}

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const status = searchParams.get('status')

  const periods = await db.fiscalPeriod.findMany({
    where: {
      ...(status && { status: status as FiscalPeriodStatus }),
    },
    include: {
      _count: {
        select: {
          contracts: true,
          billingSchedules: true,
        },
      },
    },
    orderBy: [{ startDate: 'desc' }, { createdAt: 'desc' }],
  })

  return NextResponse.json({ data: periods })
}

export async function POST(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = CreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const data = parsed.data
  const { start, end } = parsePeriodDates(data.startDate, data.endDate)
  if (start > end) {
    return NextResponse.json({ error: '종료일은 시작일 이후여야 합니다' }, { status: 400 })
  }

  const overlap = await hasDateOverlap(start, end)
  if (overlap) {
    return NextResponse.json(
      { error: `${overlap.name}(${overlap.code})와 기간이 겹칩니다` },
      { status: 409 },
    )
  }

  try {
    const period = await db.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.fiscalPeriod.updateMany({ where: { isDefault: true }, data: { isDefault: false } })
      }

      const created = await tx.fiscalPeriod.create({
        data: {
          code: data.code,
          name: data.name,
          startDate: start,
          endDate: end,
          status: data.status,
          isDefault: data.isDefault,
          memo: data.memo || null,
        },
      })

      await tx.contract.updateMany({
        where: { fiscalPeriodId: null, startDate: { gte: start, lte: end } },
        data: { fiscalPeriodId: created.id },
      })
      await tx.billingSchedule.updateMany({
        where: { fiscalPeriodId: null, billingDate: { gte: start, lte: end } },
        data: { fiscalPeriodId: created.id },
      })

      return created
    })

    await writeAuditLog({
      userId: user.sub,
      action: 'CREATE',
      resourceType: 'FiscalPeriod',
      resourceId: period.id,
      after: { code: period.code, name: period.name, isDefault: period.isDefault },
    })

    return NextResponse.json({ data: period }, { status: 201 })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ error: '이미 사용 중인 회계기간 코드입니다' }, { status: 409 })
    }
    console.error('[fiscal-periods.POST]', err)
    return NextResponse.json({ error: '회계기간 저장 중 오류가 발생했습니다' }, { status: 500 })
  }
}
