import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { findFiscalPeriodByDate } from '@/lib/fiscal-periods'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

type Params = { params: { id: string } }

const PatchSchema = z.object({
  // 수금 처리
  paidAmount: z.number().positive().optional(),
  paidAt: z.string().optional(),
  status: z.enum(['SCHEDULED', 'INVOICED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'CANCELLED']).optional(),
  // 금액·날짜 수정 (SCHEDULED 상태에서만)
  note: z.string().trim().min(1, '항목명을 입력하세요').optional(),
  amount: z.number().positive().optional(),
  billingDate: z.string().optional(),
  invoiceNo: z.string().trim().min(1, '청구서 번호를 입력하세요').optional(),
  // 청구서 취소 플래그
  cancelInvoice: z.boolean().optional(),
  // 수금 취소 플래그 (잘못된 수금 처리 되돌리기)
  cancelPayment: z.boolean().optional(),
})

export async function PATCH(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const schedule = await db.billingSchedule.findUnique({
    where: { id: params.id },
    include: { contract: { select: { contractNo: true } } },
  })
  if (!schedule) return NextResponse.json({ error: '청구 일정을 찾을 수 없습니다' }, { status: 404 })

  const body = await req.json().catch(() => null)
  const parsed = PatchSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const data = parsed.data

  if ((data.note !== undefined || data.amount !== undefined || data.billingDate !== undefined) && schedule.status !== 'SCHEDULED') {
    return NextResponse.json(
      { error: '청구 예정 상태의 일정만 항목, 금액, 청구일을 수정할 수 있습니다' },
      { status: 409 },
    )
  }

  // 청구서 취소 — INVOICED 상태에서만 허용, 수금 완료건은 불가
  if (data.cancelInvoice) {
    const nonCancellable = ['PAID', 'PARTIALLY_PAID']
    if (nonCancellable.includes(schedule.status)) {
      return NextResponse.json({ error: '수금이 진행된 청구서는 취소할 수 없습니다' }, { status: 409 })
    }
    const updated = await db.billingSchedule.update({
      where: { id: params.id },
      data: { invoiceNo: null, invoiceSentAt: null, status: 'SCHEDULED' },
    })
    await writeAuditLog({
      userId: user.sub,
      action: 'UPDATE',
      resourceType: 'BillingSchedule',
      resourceId: params.id,
      after: { action: 'invoiceCancelled', prevInvoiceNo: schedule.invoiceNo },
    })
    return NextResponse.json({ data: updated })
  }

  // 수금 취소 — 잘못된 수금 처리 되돌리기 (PAID / PARTIALLY_PAID → INVOICED)
  if (data.cancelPayment) {
    const cancellable = ['PAID', 'PARTIALLY_PAID']
    if (!cancellable.includes(schedule.status)) {
      return NextResponse.json({ error: '수금 처리된 항목만 취소할 수 있습니다' }, { status: 409 })
    }
    const prevPaidAmount = schedule.paidAmount ? Number(schedule.paidAmount) : null
    const updated = await db.billingSchedule.update({
      where: { id: params.id },
      data: { paidAmount: null, paidAt: null, status: 'INVOICED' },
    })
    await writeAuditLog({
      userId: user.sub,
      action: 'UPDATE',
      resourceType: 'BillingSchedule',
      resourceId: params.id,
      after: { action: 'paymentCancelled', prevPaidAmount },
    })
    return NextResponse.json({ data: updated })
  }

  // 수금 처리 시 자동 상태 결정
  let newStatus = data.status
  if (data.paidAmount !== undefined && !data.status) {
    newStatus = Number(data.paidAmount) >= Number(schedule.amount) ? 'PAID' : 'PARTIALLY_PAID'
  }

  const nextBillingDate = data.billingDate ? new Date(data.billingDate) : null
  const fiscalPeriod = nextBillingDate ? await findFiscalPeriodByDate(nextBillingDate) : null

  const updated = await db.billingSchedule.update({
    where: { id: params.id },
    data: {
      ...(data.note !== undefined && { note: data.note }),
      ...(data.amount !== undefined && { amount: data.amount }),
      ...(nextBillingDate && { billingDate: nextBillingDate, fiscalPeriodId: fiscalPeriod?.id ?? null }),
      ...(data.invoiceNo !== undefined && { invoiceNo: data.invoiceNo, invoiceSentAt: new Date() }),
      ...(data.paidAmount !== undefined && { paidAmount: data.paidAmount }),
      ...(data.paidAt && { paidAt: new Date(data.paidAt) }),
      ...(newStatus && { status: newStatus }),
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'BillingSchedule',
    resourceId: params.id,
    before: {
      billingDate: schedule.billingDate.toISOString(),
      note: schedule.note,
      amount: Number(schedule.amount),
      status: schedule.status,
      paidAmount: schedule.paidAmount ? Number(schedule.paidAmount) : null,
    },
    after: {
      billingDate: updated.billingDate.toISOString(),
      note: updated.note,
      amount: Number(updated.amount),
      status: updated.status,
      paidAmount: updated.paidAmount ? Number(updated.paidAmount) : null,
    },
  })

  return NextResponse.json({ data: updated })
}

// 청구 일정 삭제 — SCHEDULED·CANCELLED 상태만 허용
export async function DELETE(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '관리자 이상만 삭제할 수 있습니다' }, { status: 403 })
  }

  const schedule = await db.billingSchedule.findUnique({ where: { id: params.id } })
  if (!schedule) return NextResponse.json({ error: '청구 일정을 찾을 수 없습니다' }, { status: 404 })

  const deletable = ['SCHEDULED', 'CANCELLED']
  if (!deletable.includes(schedule.status)) {
    return NextResponse.json(
      { error: '청구서가 발행된 건은 먼저 청구서를 취소한 후 삭제하세요' },
      { status: 409 },
    )
  }

  await db.billingSchedule.delete({ where: { id: params.id } })

  await writeAuditLog({
    userId: user.sub,
    action: 'DELETE',
    resourceType: 'BillingSchedule',
    resourceId: params.id,
    after: { deletedStatus: schedule.status, amount: Number(schedule.amount) },
  })

  return NextResponse.json({ data: { id: params.id } })
}
