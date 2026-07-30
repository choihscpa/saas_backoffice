import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const UpdateSchema = z.object({
  customerId: z.string().optional().nullable(),
  requestingCompanyName: z.string().trim().min(1, '의뢰회사를 입력하세요').optional(),
  targetCompanyName: z.string().trim().min(1, '평가대상회사를 입력하세요').optional(),
  serviceName: z.string().trim().optional().nullable(),
  externalAccountantName: z.string().trim().optional().nullable(),
  serviceStartDate: z.string().optional(),
  serviceEndDate: z.string().optional(),
  settlementAmount: z.number().positive('내부정산금액을 입력하세요').optional(),
  status: z.enum(['IN_PROGRESS', 'BILLED', 'SETTLED', 'CANCELLED']).optional(),
  memo: z.string().trim().optional().nullable(),
})

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })

  const before = await db.internalService.findUnique({ where: { id: params.id } })
  if (!before) return NextResponse.json({ error: '내부용역을 찾을 수 없습니다' }, { status: 404 })

  const body = await req.json().catch(() => null)
  const parsed = UpdateSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })

  const data = parsed.data
  const nextStart = data.serviceStartDate ? new Date(data.serviceStartDate) : before.serviceStartDate
  const nextEnd = data.serviceEndDate ? new Date(data.serviceEndDate) : before.serviceEndDate
  if (nextStart > nextEnd) {
    return NextResponse.json({ error: '종료일은 시작일 이후여야 합니다' }, { status: 400 })
  }

  const updated = await db.internalService.update({
    where: { id: params.id },
    data: {
      ...(data.customerId !== undefined && { customerId: data.customerId || null }),
      ...(data.requestingCompanyName !== undefined && { requestingCompanyName: data.requestingCompanyName }),
      ...(data.targetCompanyName !== undefined && { targetCompanyName: data.targetCompanyName }),
      ...(data.serviceName !== undefined && { serviceName: data.serviceName || null }),
      ...(data.externalAccountantName !== undefined && { externalAccountantName: data.externalAccountantName || null }),
      ...(data.serviceStartDate !== undefined && { serviceStartDate: nextStart }),
      ...(data.serviceEndDate !== undefined && { serviceEndDate: nextEnd }),
      ...(data.settlementAmount !== undefined && { settlementAmount: data.settlementAmount }),
      ...(data.status !== undefined && { status: data.status }),
      ...(data.memo !== undefined && { memo: data.memo || null }),
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'InternalService',
    resourceId: updated.id,
    before: { status: before.status, settlementAmount: Number(before.settlementAmount) },
    after: { status: updated.status, settlementAmount: Number(updated.settlementAmount) },
  })

  return NextResponse.json({ data: updated })
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })

  const target = await db.internalService.findUnique({ where: { id: params.id } })
  if (!target) return NextResponse.json({ error: '내부용역을 찾을 수 없습니다' }, { status: 404 })

  await db.internalService.delete({ where: { id: params.id } })
  await writeAuditLog({
    userId: user.sub,
    action: 'DELETE',
    resourceType: 'InternalService',
    resourceId: params.id,
    before: {
      requestingCompanyName: target.requestingCompanyName,
      targetCompanyName: target.targetCompanyName,
    },
  })

  return NextResponse.json({ data: { ok: true } })
}
