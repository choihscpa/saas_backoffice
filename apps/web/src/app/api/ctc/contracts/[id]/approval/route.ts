import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const SubmitSchema = z.object({
  approverIds: z
    .array(z.string().min(1))
    .min(1, '결재자를 1명 이상 선택해주세요')
    .max(5, '결재자는 최대 5명까지 선택할 수 있습니다'),
})

// 결재 요청 제출
export async function POST(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json().catch(() => null)
  const parsed = SubmitSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const contract = await db.contract.findUnique({
    where: { id: params.id },
    select: { id: true, status: true, createdById: true, contractNo: true, amount: true },
  })
  if (!contract) {
    return NextResponse.json({ error: '계약을 찾을 수 없습니다' }, { status: 404 })
  }
  if (contract.status !== 'DRAFT') {
    return NextResponse.json(
      { error: 'DRAFT 상태인 계약만 결재 요청할 수 있습니다' },
      { status: 400 }
    )
  }

  const isCreator = contract.createdById === user.sub
  const isManager = hasRole(user.role, 'MANAGER')
  if (!isCreator && !isManager) {
    return NextResponse.json({ error: '결재 요청 권한이 없습니다' }, { status: 403 })
  }

  const { approverIds } = parsed.data

  // 결재자가 실제 MANAGER/ADMIN 활성 사용자인지 확인
  const approvers = await db.user.findMany({
    where: {
      id: { in: approverIds },
      isActive: true,
      role: { in: ['MANAGER', 'ADMIN'] },
    },
    select: { id: true },
  })
  if (approvers.length !== approverIds.length) {
    return NextResponse.json(
      { error: '유효하지 않은 결재자가 포함되어 있습니다' },
      { status: 400 }
    )
  }

  await db.$transaction(async (tx) => {
    // 재제출 시 기존 결재 레코드 삭제
    await tx.contractApproval.deleteMany({ where: { contractId: params.id } })

    // 순서대로 결재 레코드 생성
    await tx.contractApproval.createMany({
      data: approverIds.map((approverId, idx) => ({
        contractId: params.id,
        approverId,
        step: idx + 1,
        status: 'PENDING' as const,
      })),
    })

    await tx.contract.update({
      where: { id: params.id },
      data: { status: 'PENDING_APPROVAL' },
    })
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'Contract',
    resourceId: params.id,
    after: { status: 'PENDING_APPROVAL', approverIds },
  })

  return NextResponse.json({ ok: true })
}
