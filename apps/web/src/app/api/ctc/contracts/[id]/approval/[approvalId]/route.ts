import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders } from '@/lib/auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const ActionSchema = z.object({
  action: z.enum(['APPROVE', 'REJECT']),
  comment: z.string().optional(),
})

// 결재 승인 / 반려
export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string; approvalId: string } }
) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const parsed = ActionSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const { action, comment } = parsed.data

  if (action === 'REJECT' && !comment?.trim()) {
    return NextResponse.json({ error: '반려 사유를 입력해주세요' }, { status: 400 })
  }

  // 본인이 결재자이고 PENDING 상태인지 확인 (IDOR 방지)
  const approval = await db.contractApproval.findFirst({
    where: {
      id: params.approvalId,
      contractId: params.id,
      approverId: user.sub,
      status: 'PENDING',
    },
    select: { id: true, step: true, contractId: true },
  })
  if (!approval) {
    return NextResponse.json(
      { error: '결재 권한이 없거나 이미 처리된 건입니다' },
      { status: 403 }
    )
  }

  // 이전 단계가 모두 승인되었는지 확인
  const earlierPending = await db.contractApproval.count({
    where: {
      contractId: params.id,
      step: { lt: approval.step },
      status: { not: 'APPROVED' },
    },
  })
  if (earlierPending > 0) {
    return NextResponse.json(
      { error: '이전 단계 결재가 완료되지 않았습니다' },
      { status: 400 }
    )
  }

  await db.$transaction(async (tx) => {
    await tx.contractApproval.update({
      where: { id: params.approvalId },
      data: {
        status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
        comment: comment ?? null,
        decidedAt: new Date(),
      },
    })

    if (action === 'REJECT') {
      // 반려: 계약을 DRAFT로 복귀
      await tx.contract.update({
        where: { id: params.id },
        data: { status: 'DRAFT' },
      })
      return
    }

    // 승인: 다음 단계 결재자가 있는지 확인
    const nextApproval = await tx.contractApproval.findFirst({
      where: { contractId: params.id, step: approval.step + 1 },
    })

    if (!nextApproval) {
      // 최종 단계 승인 → 계약 APPROVED
      await tx.contract.update({
        where: { id: params.id },
        data: { status: 'APPROVED' },
      })
    }
    // 다음 단계가 있으면 해당 결재자가 PENDING 상태로 대기 중
  })

  await writeAuditLog({
    userId: user.sub,
    action: action === 'APPROVE' ? 'APPROVE' : 'REJECT',
    resourceType: 'ContractApproval',
    resourceId: params.approvalId,
    after: { action, comment: comment ?? null, step: approval.step },
  })

  return NextResponse.json({ ok: true })
}
