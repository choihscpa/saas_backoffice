import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { findFiscalPeriodByDate } from '@/lib/fiscal-periods'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

type Params = { params: { id: string } }

// 날짜 계산 규칙
const DateRuleSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('contract_date') }),
  z.object({ type: z.literal('contract_date_plus_days'), days: z.number().int().min(1).max(365) }),
  z.object({ type: z.literal('specific'), date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, '날짜 형식: YYYY-MM-DD') }),
])

const MilestoneSchema = z.object({
  note: z.string().min(1, '항목명을 입력하세요'),
  amount: z.number().positive('금액은 0보다 커야 합니다'),
  dateRule: DateRuleSchema,
})

const CreateSchema = z.object({
  milestones: z.array(MilestoneSchema).min(1, '최소 1개 항목이 필요합니다'),
})

function resolveDate(rule: z.infer<typeof DateRuleSchema>, contractStart: Date): Date {
  if (rule.type === 'contract_date') return new Date(contractStart)
  if (rule.type === 'contract_date_plus_days') {
    const d = new Date(contractStart)
    d.setDate(d.getDate() + rule.days)
    return d
  }
  return new Date(rule.date)
}

// 계약별 청구 일정 조회
export async function GET(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const contract = await db.contract.findFirst({
    where: { id: params.id },
    select: { id: true, contractNo: true },
  })
  if (!contract) return NextResponse.json({ error: '계약을 찾을 수 없습니다' }, { status: 404 })

  const schedules = await db.billingSchedule.findMany({
    where: { contractId: params.id },
    orderBy: { billingDate: 'asc' },
  })

  return NextResponse.json({ data: schedules })
}

// 마일스톤 기반 청구 일정 생성
export async function POST(req: NextRequest, { params }: Params) {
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

  const contract = await db.contract.findFirst({
    where: { id: params.id },
    select: { id: true, contractNo: true, startDate: true },
  })
  if (!contract) return NextResponse.json({ error: '계약을 찾을 수 없습니다' }, { status: 404 })

  // 기존 일정 삭제 후 재생성 (SCHEDULED 상태인 것만 — 이미 발행된 것은 건드리지 않음)
  const hasInvoiced = await db.billingSchedule.count({
    where: { contractId: params.id, status: { not: 'SCHEDULED' } },
  })
  if (hasInvoiced > 0) {
    return NextResponse.json(
      { error: '이미 처리된 청구 건이 있어 일정을 재생성할 수 없습니다' },
      { status: 409 }
    )
  }

  const { milestones } = parsed.data

  const schedules = await db.$transaction(async (tx) => {
    // 기존 SCHEDULED 건 삭제
    await tx.billingSchedule.deleteMany({
      where: { contractId: params.id, status: 'SCHEDULED' },
    })

    const created: { id: string; note: string | null }[] = []
    for (const m of milestones) {
      const billingDate = resolveDate(m.dateRule, contract.startDate)
      const fiscalPeriod = await findFiscalPeriodByDate(billingDate, tx)
      const row = await tx.billingSchedule.create({
        data: {
          contractId: params.id,
          fiscalPeriodId: fiscalPeriod?.id ?? null,
          note: m.note,
          billingDate,
          amount: m.amount,
          status: 'SCHEDULED',
        },
      })
      created.push(row)
    }
    return created
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'BillingSchedule',
    resourceId: params.id,
    after: { contractNo: contract.contractNo, count: schedules.length, milestones: milestones.map((m) => m.note) },
  })

  return NextResponse.json({ data: schedules }, { status: 201 })
}
