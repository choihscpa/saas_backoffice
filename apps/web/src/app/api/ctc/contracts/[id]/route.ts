import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { buildPaymentMilestones, createPaymentBillingSchedules } from '@/lib/contract-billing-schedules'
import { db } from '@/lib/db'
import { findFiscalPeriodByDate } from '@/lib/fiscal-periods'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const UpdateSchema = z.object({
  contractNo: z.string().trim().min(1, '계약번호를 입력하세요').optional(),
  contractType: z.enum(['BOOKKEEPING', 'TAX_ADJUSTMENT', 'SERVICE', 'EXTERNAL_AUDIT', 'VOLUNTARY_AUDIT']).optional(),
  billingCycle: z.enum(['MONTHLY', 'QUARTERLY', 'ANNUALLY']).optional(),
  amount: z.number().positive().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  templateData: z.record(z.unknown()).optional(),
  paymentTerms: z.string().nullable().optional(),
  isInternalSettlementTarget: z.boolean().optional(),
  settlementCustomerName: z.string().trim().nullable().optional(),
  settlementAccountantName: z.string().trim().nullable().optional(),
  settlementCompanyContactName: z.string().trim().nullable().optional(),
  settlementCompanyContactEmail: z.string().trim().email('회사 담당자 이메일 형식이 올바르지 않습니다').nullable().optional().or(z.literal('')),
  settlementServiceName: z.string().trim().nullable().optional(),
  settlementMemo: z.string().trim().nullable().optional(),
  status: z.enum(['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PENDING_SIGN', 'ACTIVE', 'EXPIRED', 'TERMINATED']).optional(),
  approvalCoverData: z.record(z.unknown()).nullable().optional(),
  independenceReviewData: z.record(z.unknown()).nullable().optional(),
  fiscalPeriodId: z.string().nullable().optional(), // 회계기간 수동 지정 (MANAGER 이상)
})

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const contract = await db.contract.findUnique({
    where: { id: params.id },
    include: {
      customer: true,
      template: true,
      fiscalPeriod: { select: { id: true, code: true, name: true } },
      createdBy: { select: { id: true, name: true, email: true } },
      approvals: {
        include: { approver: { select: { id: true, name: true, email: true } } },
        orderBy: { step: 'asc' },
      },
    },
  })

  if (!contract) {
    return NextResponse.json({ error: '계약을 찾을 수 없습니다' }, { status: 404 })
  }

  return NextResponse.json({ data: contract })
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = UpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const before = await db.contract.findUnique({ where: { id: params.id } })
  if (!before) {
    return NextResponse.json({ error: '계약을 찾을 수 없습니다' }, { status: 404 })
  }

  const data = parsed.data

  // 회계기간 수동 변경은 MANAGER 이상만 가능
  if (data.fiscalPeriodId !== undefined && !hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '회계기간 변경은 관리자 이상만 가능합니다' }, { status: 403 })
  }

  // DRAFT 상태일 때만 일반 수정 가능, 그 외는 ADMIN/MANAGER만 상태 전환 가능
  // 단, fiscalPeriodId만 변경하는 경우는 상태 무관하게 MANAGER 이상이면 허용
  const onlyChangingFiscalPeriod =
    data.fiscalPeriodId !== undefined &&
    Object.keys(data).filter((k) => k !== 'fiscalPeriodId').length === 0
  if (before.status !== 'DRAFT' && !hasRole(user.role, 'MANAGER') && !onlyChangingFiscalPeriod) {
    return NextResponse.json({ error: 'DRAFT 상태가 아닌 계약은 수정할 수 없습니다' }, { status: 400 })
  }
  const nextContractType = data.contractType ?? before.contractType
  const nextStartDate = data.startDate ? new Date(data.startDate) : before.startDate
  const nextEndDate = data.endDate ? new Date(data.endDate) : before.endDate
  const nextTemplateData = data.templateData ?? ((before.templateData ?? {}) as Record<string, unknown>)
  const shouldSyncPaymentSchedules =
    before.status === 'DRAFT' &&
    (data.contractType !== undefined || data.startDate !== undefined || data.endDate !== undefined || data.templateData !== undefined)

  if (shouldSyncPaymentSchedules) {
    const processedScheduleCount = await db.billingSchedule.count({
      where: { contractId: params.id, status: { not: 'SCHEDULED' } },
    })
    if (processedScheduleCount > 0) {
      return NextResponse.json(
        { error: '이미 처리된 청구 건이 있어 대금지급 청구 일정을 자동 갱신할 수 없습니다' },
        { status: 409 },
      )
    }
  }

  let updated: typeof before
  try {
    updated = await db.$transaction(async (tx) => {
      // 회계기간 결정: 명시적 지정 우선 > startDate 기반 자동 계산
      let fiscalPeriodPatch: { fiscalPeriodId?: string | null } = {}
      if (data.fiscalPeriodId !== undefined) {
        fiscalPeriodPatch = { fiscalPeriodId: data.fiscalPeriodId }
      } else if (data.startDate) {
        const period = await findFiscalPeriodByDate(nextStartDate, tx)
        fiscalPeriodPatch = { fiscalPeriodId: period?.id ?? null }
      }

      const next = await tx.contract.update({
        where: { id: params.id },
        data: {
          ...(data.contractNo && { contractNo: data.contractNo }),
          ...(data.contractType && { contractType: data.contractType }),
          ...(data.billingCycle && { billingCycle: data.billingCycle }),
          ...(data.amount !== undefined && { amount: data.amount }),
          ...(data.startDate && { startDate: nextStartDate }),
          ...(data.endDate && { endDate: nextEndDate }),
          ...fiscalPeriodPatch,
          ...(data.templateData !== undefined && { templateData: data.templateData as object }),
          ...(data.paymentTerms !== undefined && { paymentTerms: data.paymentTerms }),
          ...(data.isInternalSettlementTarget !== undefined && { isInternalSettlementTarget: data.isInternalSettlementTarget }),
          ...(data.settlementCustomerName !== undefined && { settlementCustomerName: data.settlementCustomerName || null }),
          ...(data.settlementAccountantName !== undefined && { settlementAccountantName: data.settlementAccountantName || null }),
          ...(data.settlementCompanyContactName !== undefined && { settlementCompanyContactName: data.settlementCompanyContactName || null }),
          ...(data.settlementCompanyContactEmail !== undefined && { settlementCompanyContactEmail: data.settlementCompanyContactEmail || null }),
          ...(data.settlementServiceName !== undefined && { settlementServiceName: data.settlementServiceName || null }),
          ...(data.settlementMemo !== undefined && { settlementMemo: data.settlementMemo || null }),
          ...(data.status && { status: data.status }),
          ...(data.approvalCoverData !== undefined && { approvalCoverData: data.approvalCoverData as object }),
          ...(data.independenceReviewData !== undefined && { independenceReviewData: data.independenceReviewData as object }),
        },
      })

      if (shouldSyncPaymentSchedules) {
        await tx.billingSchedule.deleteMany({
          where: { contractId: params.id, status: 'SCHEDULED' },
        })
        const milestones = buildPaymentMilestones(nextContractType, nextTemplateData, nextStartDate, nextEndDate)
        await createPaymentBillingSchedules(tx, params.id, milestones)
      }

      return next
    })
  } catch (err: unknown) {
    if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: string }).code === 'P2002') {
      return NextResponse.json({ error: '이미 사용 중인 계약번호입니다' }, { status: 409 })
    }
    throw err
  }

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'Contract',
    resourceId: updated.id,
    before: {
      contractNo: before.contractNo,
      amount: Number(before.amount),
      status: before.status,
      startDate: before.startDate.toISOString(),
      endDate: before.endDate.toISOString(),
    },
    after: {
      contractNo: updated.contractNo,
      amount: Number(updated.amount),
      status: updated.status,
      startDate: updated.startDate.toISOString(),
      endDate: updated.endDate.toISOString(),
    },
  })

  return NextResponse.json({ data: updated })
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const contract = await db.contract.findUnique({ where: { id: params.id } })
  if (!contract) {
    return NextResponse.json({ error: '계약을 찾을 수 없습니다' }, { status: 404 })
  }

  // ADMIN: 모든 상태 삭제 가능 / MANAGER: DRAFT만 삭제 가능
  const isAdmin = user.role === 'ADMIN'
  if (!isAdmin && contract.status !== 'DRAFT') {
    return NextResponse.json(
      { error: 'DRAFT 상태가 아닌 계약은 관리자만 삭제할 수 있습니다' },
      { status: 403 }
    )
  }

  await db.contract.delete({ where: { id: params.id } })

  await writeAuditLog({
    userId: user.sub,
    action: 'DELETE',
    resourceType: 'Contract',
    resourceId: params.id,
    before: {
      contractNo: contract.contractNo,
      contractType: contract.contractType,
      status: contract.status,
    },
  })

  return NextResponse.json({ ok: true })
}
