import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const CreateSchema = z.object({
  name: z.string().min(1, '고객사명을 입력하세요'),
  bizRegNo: z.string().min(10, '사업자번호 형식이 올바르지 않습니다').max(12),
  representative: z.string().min(1, '대표자명을 입력하세요'),
  businessType: z.string().optional(),
  businessItem: z.string().optional(),
  contactName: z.string().min(1, '담당자명을 입력하세요'),
  contactEmail: z.string().email('올바른 이메일 형식이 아닙니다'),
  contactPhone: z.string().min(1, '담당자 연락처를 입력하세요'),
  address: z.string().optional(),
  website: z.string().url('올바른 URL 형식이 아닙니다').optional().or(z.literal('')),
  memo: z.string().optional(),
})

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get('page') ?? 1))
  const limit = 20
  const search = searchParams.get('search') ?? ''
  const isActive = searchParams.get('isActive')

  const where = {
    ...(search && {
      OR: [
        { name: { contains: search, mode: 'insensitive' as const } },
        { bizRegNo: { contains: search } },
        { contactName: { contains: search, mode: 'insensitive' as const } },
      ],
    }),
    ...(isActive !== null && isActive !== '' && { isActive: isActive === 'true' }),
  }

  const [total, customers] = await Promise.all([
    db.customer.count({ where }),
    db.customer.findMany({
      where,
      select: {
        id: true,
        name: true,
        bizRegNo: true,
        representative: true,
        contactName: true,
        contactEmail: true,
        contactPhone: true,
        isActive: true,
        createdAt: true,
        _count: { select: { contracts: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ])

  return NextResponse.json({
    data: customers,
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
  const parsed = CreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const existing = await db.customer.findUnique({ where: { bizRegNo: parsed.data.bizRegNo } })
  if (existing) {
    return NextResponse.json({ error: '이미 등록된 사업자번호입니다' }, { status: 409 })
  }

  const customer = await db.customer.create({ data: parsed.data })

  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'Customer',
    resourceId: customer.id,
    after: { name: customer.name, bizRegNo: customer.bizRegNo },
  })

  return NextResponse.json({ data: customer }, { status: 201 })
}
