import { writeAuditLog } from '@/lib/audit'
import { db } from '@/lib/db'
import { calculateTravelDays, findAllowanceRate } from '@/lib/expense/travel-template'
import { generateTravelClaimNo } from '@/lib/expense/travel-numbering'
import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const AreaSchema = z.enum(['GAPJI', 'EULJI'])
const ItemTypeSchema = z.enum(['TRANSPORT', 'LODGING', 'MEAL', 'DAILY_ALLOWANCE', 'TOLL', 'TAXI', 'OTHER'])
const TravelItemSchema = z.object({
  itemType: ItemTypeSchema,
  description: z.string().min(1, '항목 설명을 입력하세요'),
  actualAmount: z.number().nonnegative('실비는 0 이상이어야 합니다').default(0),
  allowanceAmount: z.number().nonnegative('정액은 0 이상이어야 합니다').default(0),
  claimAmount: z.number().nonnegative('청구금액은 0 이상이어야 합니다'),
  quantity: z.number().int().min(1).default(1),
  usedAt: z.string().min(1, '일자를 입력하세요'),
  memo: z.string().optional(),
})

const CreateSchema = z.object({
  contractId: z.string().optional().or(z.literal('')),
  customerName: z.string().min(1, '거래처명을 입력하세요'),
  workDescription: z.string().min(1, '업무내용을 입력하세요'),
  detailDescription: z.string().optional(),
  evidenceSummary: z.string().min(1, '출장사실 입증자료 내용을 입력하세요').default('기차표'),
  accountantName: z.string().min(1, '담당회계사를 입력하세요').default('최형섭'),
  applicantLabel: z.string().min(1, '신청인을 입력하세요').default('감사 90부 최형섭 (인)'),
  contractAmount: z.number().nonnegative().optional(),
  contractDate: z.string().optional().or(z.literal('')),
  workStartDate: z.string().min(1, '업무기간 시작일을 입력하세요'),
  workEndDate: z.string().min(1, '업무기간 종료일을 입력하세요'),
  claimDate: z.string().optional().or(z.literal('')),
  destination: z.string().min(1, '출장지를 입력하세요'),
  travelerNames: z.string().min(1, '출장자 성명을 입력하세요'),
  departmentLabel: z.string().min(1, '소속부서를 입력하세요').default('90부'),
  extraNotes: z.string().optional(),
  positionTitle: z.string().min(1, '직위를 선택하세요').default('담당회계사'),
  areaType: AreaSchema.default('GAPJI'),
  transportAmount: z.number().nonnegative().default(0),
  taxiAmount: z.number().nonnegative().default(0),
  tollAmount: z.number().nonnegative().default(0),
  otherAmount: z.number().nonnegative().default(0),
  statementIds: z.array(z.string()).default([]),
  travelItems: z.array(TravelItemSchema).default([]),
  manualItems: z.array(z.object({
    itemType: ItemTypeSchema,
    description: z.string().min(1, '항목 설명을 입력하세요'),
    amount: z.number().nonnegative('금액은 0 이상이어야 합니다'),
    usedAt: z.string().optional().or(z.literal('')),
    memo: z.string().optional(),
  })).default([]),
})

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const period = searchParams.get('period') ?? ''
  const targetUserId = searchParams.get('userId')

  const userFilter = hasRole(user.role, 'MANAGER')
    ? (targetUserId ? { applicantId: targetUserId } : {})
    : { applicantId: user.sub }

  const claims = await db.travelClaim.findMany({
    where: { ...userFilter, ...(period && { period }) },
    include: {
      applicant: { select: { id: true, name: true, email: true } },
      department: { select: { id: true, name: true, code: true } },
      contract: { select: { id: true, contractNo: true } },
      items: { select: { id: true, itemType: true, description: true, claimAmount: true, quantity: true } },
      evidences: { select: { id: true, evidenceType: true, fileName: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 100,
  })

  return NextResponse.json({ data: claims })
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
  const workStartDate = new Date(data.workStartDate)
  const workEndDate = new Date(data.workEndDate)
  if (workStartDate > workEndDate) {
    return NextResponse.json({ error: '업무기간 종료일은 시작일보다 빠를 수 없습니다' }, { status: 400 })
  }

  const period = `${workStartDate.getFullYear()}-${String(workStartDate.getMonth() + 1).padStart(2, '0')}`
  const contract = data.contractId
    ? await db.contract.findUnique({ where: { id: data.contractId }, include: { customer: true } })
    : null
  if (data.contractId && !contract) {
    return NextResponse.json({ error: '계약 정보를 찾을 수 없습니다' }, { status: 404 })
  }

  const selectedStatements = data.statementIds.length > 0
    ? await db.cardStatement.findMany({
        where: {
          id: { in: data.statementIds },
          expenseCategory: 'TRAVEL',
          expenseItemId: null,
          travelClaimItemId: null,
        },
      })
    : []
  if (selectedStatements.length !== data.statementIds.length) {
    return NextResponse.json({ error: '출장비로 연결할 수 없는 카드내역이 포함되어 있습니다' }, { status: 409 })
  }

  const rate = findAllowanceRate(data.positionTitle)
  const dayCount = calculateTravelDays(workStartDate, workEndDate)
  const lodgingDays = Math.max(0, dayCount - 1)
  const lodgingRate = data.areaType === 'GAPJI' ? rate.lodgingGapji : rate.lodgingEulji
  const mealRate = data.areaType === 'GAPJI' ? rate.mealGapji : rate.mealEulji
  const lodgingAmount = lodgingRate * lodgingDays
  const mealAmount = mealRate * dayCount
  const dailyAllowanceAmount = rate.dailyAllowance * dayCount
  const statementAmount = selectedStatements.reduce((sum, row) => sum + Number(row.amount), 0)

  const fixedItems = data.travelItems.length > 0
    ? [
        ...data.travelItems.map((item) => ({
          itemType: item.itemType,
          description: item.description,
          actualAmount: item.actualAmount,
          allowanceAmount: item.allowanceAmount,
          claimAmount: item.claimAmount,
          quantity: item.quantity,
          usedAt: new Date(item.usedAt),
          memo: item.memo,
        })),
        ...(statementAmount > 0
          ? [{
              itemType: 'TRANSPORT' as const,
              description: '카드내역 교통비',
              actualAmount: statementAmount,
              allowanceAmount: 0,
              claimAmount: statementAmount,
              quantity: 1,
              usedAt: workStartDate,
              memo: '카드내역에서 연결',
            }]
          : []),
      ].filter((item) => item.claimAmount > 0)
    : [
        { itemType: 'TRANSPORT' as const, description: '항공·철도·교통비', actualAmount: data.transportAmount + statementAmount, allowanceAmount: 0, claimAmount: data.transportAmount + statementAmount, quantity: 1 },
        { itemType: 'TAXI' as const, description: '택시비', actualAmount: data.taxiAmount, allowanceAmount: 0, claimAmount: data.taxiAmount, quantity: 1 },
        { itemType: 'TOLL' as const, description: '하이패스·통행료', actualAmount: data.tollAmount, allowanceAmount: 0, claimAmount: data.tollAmount, quantity: 1 },
        { itemType: 'LODGING' as const, description: `숙박비 ${lodgingDays}박`, actualAmount: 0, allowanceAmount: lodgingAmount, claimAmount: lodgingAmount, quantity: lodgingDays || 1 },
        { itemType: 'MEAL' as const, description: `식비 ${dayCount}일`, actualAmount: 0, allowanceAmount: mealAmount, claimAmount: mealAmount, quantity: dayCount },
        { itemType: 'DAILY_ALLOWANCE' as const, description: `일비 ${dayCount}일`, actualAmount: 0, allowanceAmount: dailyAllowanceAmount, claimAmount: dailyAllowanceAmount, quantity: dayCount },
        { itemType: 'OTHER' as const, description: '기타 출장비', actualAmount: data.otherAmount, allowanceAmount: 0, claimAmount: data.otherAmount, quantity: 1 },
        ...data.manualItems.map((item) => ({
          itemType: item.itemType,
          description: item.description,
          actualAmount: item.amount,
          allowanceAmount: 0,
          claimAmount: item.amount,
          quantity: 1,
          usedAt: item.usedAt ? new Date(item.usedAt) : undefined,
          memo: item.memo,
        })),
      ].filter((item) => item.claimAmount > 0)

  const totalAmount = fixedItems.reduce((sum, item) => sum + item.claimAmount, 0)
  const claimNo = await generateTravelClaimNo(period)

  const claim = await db.$transaction(async (tx) => {
    const created = await tx.travelClaim.create({
      data: {
        claimNo,
        applicantId: user.sub,
        departmentId: user.departmentId,
        contractId: contract?.id ?? null,
        period,
        customerName: data.customerName || contract?.customer.name || '',
        workDescription: data.workDescription,
        detailDescription: data.detailDescription || null,
        evidenceSummary: data.evidenceSummary,
        accountantName: data.accountantName,
        applicantLabel: data.applicantLabel,
        contractAmount: data.contractAmount ?? (Number(contract?.amount ?? 0) || null),
        contractDate: data.contractDate ? new Date(data.contractDate) : contract?.startDate ?? null,
        workStartDate,
        workEndDate,
        claimDate: data.claimDate ? new Date(data.claimDate) : new Date(),
        destination: data.destination,
        travelerNames: data.travelerNames,
        departmentLabel: data.departmentLabel,
        extraNotes: data.extraNotes || null,
        positionTitle: data.positionTitle,
        areaType: data.areaType,
        totalAmount,
      },
    })

    let transportItemId: string | null = null
    for (const item of fixedItems) {
      const createdItem = await tx.travelClaimItem.create({
        data: {
          travelClaimId: created.id,
          itemType: item.itemType,
          usedAt: 'usedAt' in item ? item.usedAt ?? null : null,
          description: item.description,
          actualAmount: item.actualAmount,
          allowanceAmount: item.allowanceAmount,
          claimAmount: item.claimAmount,
          quantity: item.quantity,
          memo: 'memo' in item ? item.memo || null : null,
        },
      })
      if (item.itemType === 'TRANSPORT') transportItemId = createdItem.id
    }

    if (transportItemId && selectedStatements.length > 0) {
      await tx.cardStatement.updateMany({
        where: { id: { in: selectedStatements.map((row) => row.id) } },
        data: { travelClaimItemId: transportItemId, status: 'VOUCHERED' },
      })
    }

    return tx.travelClaim.findUniqueOrThrow({
      where: { id: created.id },
      include: { items: true, applicant: { select: { name: true, email: true } } },
    })
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'TravelClaim',
    resourceId: claim.id,
    after: {
      claimNo: claim.claimNo,
      period: claim.period,
      customerName: claim.customerName,
      totalAmount: Number(claim.totalAmount),
    },
  })

  return NextResponse.json({ data: claim }, { status: 201 })
}
