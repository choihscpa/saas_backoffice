import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { buildPaymentMilestones, createPaymentBillingSchedules } from '@/lib/contract-billing-schedules'
import { generateContractNo } from '@/lib/contract-numbering'
import { db } from '@/lib/db'
import { findFiscalPeriodByDate, getFiscalPeriodFilter } from '@/lib/fiscal-periods'
import { ContractStatus, ContractType } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const CreateSchema = z.object({
  contractNo: z.string().trim().min(1, '계약번호를 입력하세요').optional(),
  contractType: z.enum(['BOOKKEEPING', 'TAX_ADJUSTMENT', 'SERVICE', 'EXTERNAL_AUDIT', 'VOLUNTARY_AUDIT']),
  customerId: z.string().min(1, '고객사를 선택하세요'),
  templateId: z.string().min(1, '템플릿을 선택하세요').optional().nullable(),
  amount: z.number().positive('금액은 0보다 커야 합니다'),
  startDate: z.string().min(1, '시작일을 입력하세요'),
  endDate: z.string().min(1, '종료일을 입력하세요'),
  templateData: z.record(z.unknown()).default({}), // {{변수}}: 값
  paymentTerms: z.string().optional(),
  isInternalSettlementTarget: z.boolean().optional(),
  settlementCustomerName: z.string().trim().optional().nullable(),
  settlementAccountantName: z.string().trim().optional().nullable(),
  settlementCompanyContactName: z.string().trim().optional().nullable(),
  settlementCompanyContactEmail: z.string().trim().email('회사 담당자 이메일 형식이 올바르지 않습니다').optional().nullable().or(z.literal('')),
  settlementServiceName: z.string().trim().optional().nullable(),
  settlementMemo: z.string().trim().optional().nullable(),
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
  const fiscalPeriodId = searchParams.get('fiscalPeriodId')
  // MANAGER 이상이 특정 사용자로 필터링, MEMBER는 본인 것만 강제
  const targetUserId = searchParams.get('userId')
  const fiscalPeriodFilter = await getFiscalPeriodFilter(fiscalPeriodId, 'startDate')

  const userFilter = hasRole(user.role, 'MANAGER')
    ? (targetUserId ? { createdById: targetUserId } : {})
    : { createdById: user.sub }

  const where = {
    ...userFilter,
    ...(search && {
      OR: [
        { contractNo: { contains: search, mode: 'insensitive' as const } },
        { customer: { name: { contains: search, mode: 'insensitive' as const } } },
      ],
    }),
    ...(contractType && { contractType: contractType as ContractType }),
    ...(status && { status: status as ContractStatus }),
    ...(fiscalPeriodFilter ?? {}),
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
        fiscalPeriod: { select: { id: true, code: true, name: true } },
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
    data.templateId ? db.contractTemplate.findUnique({ where: { id: data.templateId } }) : Promise.resolve(null),
  ])
  if (!customer) return NextResponse.json({ error: '고객사를 찾을 수 없습니다' }, { status: 404 })
  if (data.templateId && !template) return NextResponse.json({ error: '템플릿을 찾을 수 없습니다' }, { status: 404 })
  if (template && template.type !== data.contractType) {
    return NextResponse.json({ error: '계약 유형과 템플릿이 일치하지 않습니다' }, { status: 400 })
  }

  const contractNo = data.contractNo ?? await generateContractNo()

  const startDate = new Date(data.startDate)
  const fiscalPeriod = await findFiscalPeriodByDate(startDate)

  const endDate = new Date(data.endDate)
  const paymentMilestones = buildPaymentMilestones(data.contractType, data.templateData, startDate, endDate)

  let contract: Awaited<ReturnType<typeof db.contract.create>>
  try {
    contract = await db.$transaction(async (tx) => {
      const createdContract = await tx.contract.create({
        data: {
          contractNo,
          contractType: data.contractType,
          customerId: data.customerId,
          templateId: template?.id ?? null,
          templateData: data.templateData as object,
          createdById: user.sub,
          fiscalPeriodId: fiscalPeriod?.id ?? null,
          status: 'DRAFT',
          amount: data.amount,
          startDate,
          endDate,
          paymentTerms: data.paymentTerms ?? null,
          isInternalSettlementTarget: data.isInternalSettlementTarget ?? false,
          settlementCustomerName: data.settlementCustomerName || null,
          settlementAccountantName: data.settlementAccountantName || null,
          settlementCompanyContactName: data.settlementCompanyContactName || null,
          settlementCompanyContactEmail: data.settlementCompanyContactEmail || null,
          settlementServiceName: data.settlementServiceName || null,
          settlementMemo: data.settlementMemo || null,
        },
        include: {
          customer: { select: { id: true, name: true } },
          template: { select: { id: true, name: true } },
        },
      })

      await createPaymentBillingSchedules(tx, createdContract.id, paymentMilestones)

      return createdContract
    })
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'P2002') {
      return NextResponse.json({ error: '이미 사용 중인 계약번호입니다' }, { status: 409 })
    }
    throw err
  }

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
      billingScheduleCount: paymentMilestones.length,
    },
  })

  return NextResponse.json({ data: contract }, { status: 201 })
}
