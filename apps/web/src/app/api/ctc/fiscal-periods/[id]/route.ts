import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { Prisma } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

type Params = { params: { id: string } }

const PatchSchema = z.object({
  code: z.string().trim().min(2, '회계기간 코드를 입력하세요').max(20, '회계기간 코드는 20자 이하여야 합니다').optional(),
  name: z.string().trim().min(1, '회계기간명을 입력하세요').max(50, '회계기간명은 50자 이하여야 합니다').optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '시작일 형식은 YYYY-MM-DD입니다').optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '종료일 형식은 YYYY-MM-DD입니다').optional(),
  status: z.enum(['OPEN', 'CLOSED']).optional(),
  isDefault: z.boolean().optional(),
  memo: z.string().trim().max(500, '메모는 500자 이하여야 합니다').nullable().optional(),
})

function parseDate(value: string, endOfDay = false) {
  return new Date(`${value}T${endOfDay ? '23:59:59.999' : '00:00:00.000'}Z`)
}

async function hasDateOverlap(start: Date, end: Date, excludeId: string) {
  return db.fiscalPeriod.findFirst({
    where: {
      id: { not: excludeId },
      startDate: { lte: end },
      endDate: { gte: start },
    },
    select: { id: true, code: true, name: true },
  })
}

export async function PATCH(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const period = await db.fiscalPeriod.findUnique({ where: { id: params.id } })
  if (!period) return NextResponse.json({ error: '회계기간을 찾을 수 없습니다' }, { status: 404 })

  const body = await req.json().catch(() => null)
  const parsed = PatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const data = parsed.data
  const nextStart = data.startDate ? parseDate(data.startDate) : period.startDate
  const nextEnd = data.endDate ? parseDate(data.endDate, true) : period.endDate
  if (nextStart > nextEnd) {
    return NextResponse.json({ error: '종료일은 시작일 이후여야 합니다' }, { status: 400 })
  }

  const overlap = await hasDateOverlap(nextStart, nextEnd, params.id)
  if (overlap) {
    return NextResponse.json(
      { error: `${overlap.name}(${overlap.code})와 기간이 겹칩니다` },
      { status: 409 },
    )
  }

  try {
    const updated = await db.$transaction(async (tx) => {
      if (data.isDefault) {
        await tx.fiscalPeriod.updateMany({
          where: { isDefault: true, id: { not: params.id } },
          data: { isDefault: false },
        })
      }

      const row = await tx.fiscalPeriod.update({
        where: { id: params.id },
        data: {
          ...(data.code !== undefined && { code: data.code }),
          ...(data.name !== undefined && { name: data.name }),
          ...(data.startDate !== undefined && { startDate: nextStart }),
          ...(data.endDate !== undefined && { endDate: nextEnd }),
          ...(data.status !== undefined && { status: data.status }),
          ...(data.isDefault !== undefined && { isDefault: data.isDefault }),
          ...(data.memo !== undefined && { memo: data.memo || null }),
        },
      })

      await tx.contract.updateMany({
        where: { startDate: { gte: nextStart, lte: nextEnd } },
        data: { fiscalPeriodId: row.id },
      })
      await tx.billingSchedule.updateMany({
        where: { billingDate: { gte: nextStart, lte: nextEnd } },
        data: { fiscalPeriodId: row.id },
      })

      return row
    })

    await writeAuditLog({
      userId: user.sub,
      action: 'UPDATE',
      resourceType: 'FiscalPeriod',
      resourceId: params.id,
      after: { code: updated.code, name: updated.name, status: updated.status, isDefault: updated.isDefault },
    })

    return NextResponse.json({ data: updated })
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      return NextResponse.json({ error: '이미 사용 중인 회계기간 코드입니다' }, { status: 409 })
    }
    console.error('[fiscal-periods.PATCH]', err)
    return NextResponse.json({ error: '회계기간 저장 중 오류가 발생했습니다' }, { status: 500 })
  }
}

export async function DELETE(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const period = await db.fiscalPeriod.findUnique({
    where: { id: params.id },
    include: { _count: { select: { contracts: true, billingSchedules: true } } },
  })
  if (!period) return NextResponse.json({ error: '회계기간을 찾을 수 없습니다' }, { status: 404 })
  if (period._count.contracts > 0 || period._count.billingSchedules > 0) {
    return NextResponse.json(
      { error: '연결된 계약 또는 청구 내역이 있어 삭제할 수 없습니다. 마감 처리로 보관하세요' },
      { status: 409 },
    )
  }

  await db.fiscalPeriod.delete({ where: { id: params.id } })
  await writeAuditLog({
    userId: user.sub,
    action: 'DELETE',
    resourceType: 'FiscalPeriod',
    resourceId: params.id,
    after: { code: period.code, name: period.name },
  })

  return NextResponse.json({ data: { id: params.id } })
}
