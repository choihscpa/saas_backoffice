import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { InternalServiceStatus } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const InternalServiceSchema = z.object({
  customerId: z.string().optional().nullable(),
  requestingCompanyName: z.string().trim().min(1, '의뢰회사를 입력하세요'),
  targetCompanyName: z.string().trim().min(1, '평가대상회사를 입력하세요'),
  serviceName: z.string().trim().optional().nullable(),
  externalAccountantName: z.string().trim().optional().nullable(),
  serviceStartDate: z.string().min(1, '용역 시작일을 입력하세요'),
  serviceEndDate: z.string().min(1, '용역 종료일을 입력하세요'),
  settlementAmount: z.number().positive('내부정산금액을 입력하세요'),
  status: z.enum(['IN_PROGRESS', 'BILLED', 'SETTLED', 'CANCELLED']).optional(),
  memo: z.string().trim().optional().nullable(),
}).superRefine((data, ctx) => {
  if (new Date(data.serviceStartDate) > new Date(data.serviceEndDate)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['serviceEndDate'], message: '종료일은 시작일 이후여야 합니다' })
  }
})

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get('page') ?? 1))
  const limit = 30
  const search = searchParams.get('search') ?? ''
  const statusParam = searchParams.get('status')
  const status: InternalServiceStatus | null =
    statusParam === 'IN_PROGRESS' || statusParam === 'BILLED' || statusParam === 'SETTLED' || statusParam === 'CANCELLED'
      ? statusParam
      : null

  const where = {
    ...(status && { status }),
    ...(search && {
      OR: [
        { requestingCompanyName: { contains: search, mode: 'insensitive' as const } },
        { targetCompanyName: { contains: search, mode: 'insensitive' as const } },
        { serviceName: { contains: search, mode: 'insensitive' as const } },
        { externalAccountantName: { contains: search, mode: 'insensitive' as const } },
        { customer: { name: { contains: search, mode: 'insensitive' as const } } },
      ],
    }),
  }

  const [total, rows, aggregate] = await Promise.all([
    db.internalService.count({ where }),
    db.internalService.findMany({
      where,
      select: {
        id: true,
        requestingCompanyName: true,
        targetCompanyName: true,
        serviceName: true,
        externalAccountantName: true,
        serviceStartDate: true,
        serviceEndDate: true,
        settlementAmount: true,
        status: true,
        memo: true,
        createdAt: true,
        customer: { select: { id: true, name: true, ownershipType: true, externalAccountantName: true } },
        createdBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
    db.internalService.aggregate({
      where,
      _sum: { settlementAmount: true },
    }),
  ])

  return NextResponse.json({
    data: rows,
    summary: {
      totalAmount: Number(aggregate._sum.settlementAmount ?? 0),
      count: total,
    },
    meta: { total, page, totalPages: Math.ceil(total / limit) },
  })
}

export async function POST(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = InternalServiceSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const data = parsed.data
  const created = await db.internalService.create({
    data: {
      customerId: data.customerId || null,
      requestingCompanyName: data.requestingCompanyName,
      targetCompanyName: data.targetCompanyName,
      serviceName: data.serviceName || null,
      externalAccountantName: data.externalAccountantName || null,
      serviceStartDate: new Date(data.serviceStartDate),
      serviceEndDate: new Date(data.serviceEndDate),
      settlementAmount: data.settlementAmount,
      status: data.status ?? 'IN_PROGRESS',
      memo: data.memo || null,
      createdById: user.sub,
      departmentId: user.departmentId ?? null,
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'InternalService',
    resourceId: created.id,
    after: {
      requestingCompanyName: created.requestingCompanyName,
      targetCompanyName: created.targetCompanyName,
      settlementAmount: Number(created.settlementAmount),
    },
  })

  return NextResponse.json({ data: created }, { status: 201 })
}
