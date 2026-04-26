import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { generateContractNo } from '@/lib/contract-numbering'
import { db } from '@/lib/db'
import { ContractStatus, ContractType } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const CreateSchema = z.object({
  contractType: z.enum(['BOOKKEEPING', 'TAX_ADJUSTMENT', 'SERVICE', 'EXTERNAL_AUDIT']),
  customerId: z.string().min(1, '고객사를 선택하세요'),
  templateId: z.string().min(1, '템플릿을 선택하세요'),
  amount: z.number().positive('금액은 0보다 커야 합니다'),
  startDate: z.string().min(1, '시작일을 입력하세요'),
  endDate: z.string().min(1, '종료일을 입력하세요'),
  templateData: z.record(z.unknown()), // {{변수}}: 값
  paymentTerms: z.string().optional(),
})

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get('page') ?? 1))
  const limit = 20
  const search = searchParams.get('search') ?? ''
  const contractType = searchParams.get('contractType')
  const status = searchParams.get('status')

  const where = {
    ...(search && {
      OR: [
        { contractNo: { contains: search, mode: 'insensitive' as const } },
        { customer: { name: { contains: search, mode: 'insensitive' as const } } },
      ],
    }),
    ...(contractType && { contractType: contractType as ContractType }),
    ...(status && { status: status as ContractStatus }),
  }

  const [total, contracts] = await Promise.all([
    db.contract.count({ where }),
    db.contract.findMany({
      where,
      select: {
        id: true,
        contractNo: true,
        contractType: true,
        status: true,
        amount: true,
        startDate: true,
        endDate: true,
        createdAt: true,
        customer: { select: { id: true, name: true } },
        template: { select: { id: true, name: true } },
        createdBy: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ])

  return NextResponse.json({
    data: contracts,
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

  const data = parsed.data

  // 고객사·템플릿 존재 확인
  const [customer, template] = await Promise.all([
    db.customer.findUnique({ where: { id: data.customerId } }),
    db.contractTemplate.findUnique({ where: { id: data.templateId } }),
  ])
  if (!customer) return NextResponse.json({ error: '고객사를 찾을 수 없습니다' }, { status: 404 })
  if (!template) return NextResponse.json({ error: '템플릿을 찾을 수 없습니다' }, { status: 404 })
  if (template.type !== data.contractType) {
    return NextResponse.json({ error: '계약 유형과 템플릿이 일치하지 않습니다' }, { status: 400 })
  }

  const contractNo = await generateContractNo()

  const contract = await db.contract.create({
    data: {
      contractNo,
      contractType: data.contractType,
      customerId: data.customerId,
      templateId: data.templateId,
      templateData: data.templateData as object,
      createdById: user.sub,
      status: 'DRAFT',
      amount: data.amount,
      startDate: new Date(data.startDate),
      endDate: new Date(data.endDate),
      paymentTerms: data.paymentTerms ?? null,
    },
    include: {
      customer: { select: { id: true, name: true } },
      template: { select: { id: true, name: true } },
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'Contract',
    resourceId: contract.id,
    after: {
      contractNo: contract.contractNo,
      contractType: contract.contractType,
      customerId: contract.customerId,
      amount: Number(contract.amount),
    },
  })

  return NextResponse.json({ data: contract }, { status: 201 })
}
