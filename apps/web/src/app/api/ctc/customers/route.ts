import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { CustomerOwnershipType, Prisma } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const CreateSchema = z.object({
  ownershipType: z.enum(['OWN', 'OTHER_ACCOUNTANT']).default('OWN'),
  name: z.string().min(1, '고객사명을 입력하세요'),
  bizRegNo: z.string().optional().or(z.literal('')),
  representative: z.string().optional(),
  businessType: z.string().optional(),
  businessItem: z.string().optional(),
  externalAccountantName: z.string().optional(),
  contactName: z.string().optional(),
  contactTitle: z.string().optional(),
  contactEmail: z.string().email('올바른 이메일 형식이 아닙니다').optional().or(z.literal('')),
  contactPhone: z.string().optional(),
  taxInvoiceContact: z.string().optional(),
  taxInvoiceEmail: z.string().email('올바른 이메일 형식이 아닙니다').optional().or(z.literal('')),
  address: z.string().optional(),
  website: z.string().url('올바른 URL 형식이 아닙니다').optional().or(z.literal('')),
  memo: z.string().optional(),
}).superRefine((data, ctx) => {
  if (data.ownershipType === 'OTHER_ACCOUNTANT') {
    if (!data.externalAccountantName?.trim()) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['externalAccountantName'], message: '담당회계사를 입력하세요' })
    }
    return
  }
  if (!data.bizRegNo?.trim() || data.bizRegNo.length < 10 || data.bizRegNo.length > 12) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['bizRegNo'], message: '사업자번호 형식이 올바르지 않습니다' })
  }
  if (!data.representative?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['representative'], message: '대표자명을 입력하세요' })
  }
  if (!data.contactName?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['contactName'], message: '담당자명을 입력하세요' })
  }
  if (!data.contactEmail?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['contactEmail'], message: '담당자 이메일을 입력하세요' })
  }
  if (!data.contactPhone?.trim()) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['contactPhone'], message: '담당자 연락처를 입력하세요' })
  }
})

export async function GET(req: NextRequest) {
  try {
    const user = getUserFromHeaders(req)
    if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const { searchParams } = new URL(req.url)
    const page = Math.max(1, Number(searchParams.get('page') ?? 1))
    const limit = Math.min(100, Math.max(1, Number(searchParams.get('limit') ?? 20)))
    const search = searchParams.get('search') ?? ''
    const isActive = searchParams.get('isActive')
    const ownershipTypeParam = searchParams.get('ownershipType')
    const ownershipType =
      ownershipTypeParam === 'OWN' || ownershipTypeParam === 'OTHER_ACCOUNTANT'
        ? (ownershipTypeParam as CustomerOwnershipType)
        : null

    const where: Prisma.CustomerWhereInput = {
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' as const } },
          { bizRegNo: { contains: search } },
          { externalAccountantName: { contains: search, mode: 'insensitive' as const } },
          { contactName: { contains: search, mode: 'insensitive' as const } },
        ],
      }),
      ...(isActive !== null && isActive !== '' && { isActive: isActive === 'true' }),
      ...(ownershipType ? { ownershipType } : {}),
    }

    const [total, customers] = await Promise.all([
      db.customer.count({ where }),
      db.customer.findMany({
        where,
        select: {
          id: true,
          ownershipType: true,
          name: true,
          bizRegNo: true,
          representative: true,
          externalAccountantName: true,
          contactName: true,
          contactTitle: true,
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
  } catch (err) {
    console.error('[customers.GET]', err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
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

  const data = parsed.data
  if (data.bizRegNo) {
    const existing = await db.customer.findUnique({ where: { bizRegNo: data.bizRegNo } })
    if (existing) {
      return NextResponse.json({ error: '이미 등록된 사업자번호입니다' }, { status: 409 })
    }
  }

  const customer = await db.customer.create({
    data: {
      ...data,
      bizRegNo: data.bizRegNo || null,
      representative: data.representative || null,
      externalAccountantName: data.externalAccountantName || null,
      contactName: data.contactName || null,
      contactEmail: data.contactEmail || null,
      contactPhone: data.contactPhone || null,
      taxInvoiceEmail: data.taxInvoiceEmail || null,
      website: data.website || null,
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'Customer',
    resourceId: customer.id,
    after: { name: customer.name, bizRegNo: customer.bizRegNo },
  })

  return NextResponse.json({ data: customer }, { status: 201 })
}
