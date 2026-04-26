import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const UpdateSchema = z.object({
  amount: z.number().positive().optional(),
  startDate: z.string().optional(),
  endDate: z.string().optional(),
  templateData: z.record(z.unknown()).optional(),
  paymentTerms: z.string().nullable().optional(),
  status: z.enum(['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'PENDING_SIGN', 'ACTIVE', 'EXPIRED', 'TERMINATED']).optional(),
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

  // DRAFT 상태일 때만 일반 수정 가능, 그 외는 ADMIN/MANAGER만 상태 전환 가능
  if (before.status !== 'DRAFT' && !hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: 'DRAFT 상태가 아닌 계약은 수정할 수 없습니다' }, { status: 400 })
  }

  const data = parsed.data
  const updated = await db.contract.update({
    where: { id: params.id },
    data: {
      ...(data.amount !== undefined && { amount: data.amount }),
      ...(data.startDate && { startDate: new Date(data.startDate) }),
      ...(data.endDate && { endDate: new Date(data.endDate) }),
      ...(data.templateData !== undefined && { templateData: data.templateData as object }),
      ...(data.paymentTerms !== undefined && { paymentTerms: data.paymentTerms }),
      ...(data.status && { status: data.status }),
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'Contract',
    resourceId: updated.id,
    before: {
      amount: Number(before.amount),
      status: before.status,
      startDate: before.startDate.toISOString(),
      endDate: before.endDate.toISOString(),
    },
    after: {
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

  // 법적 보관 의무로 hard delete 금지 — DRAFT만 삭제 허용
  if (contract.status !== 'DRAFT') {
    return NextResponse.json(
      { error: 'DRAFT 상태가 아닌 계약은 삭제할 수 없습니다 (법적 보관 의무)' },
      { status: 400 }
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
