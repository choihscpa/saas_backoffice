import { writeAuditLog } from '@/lib/audit'
import { db } from '@/lib/db'
import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { NextRequest, NextResponse } from 'next/server'

type Params = { params: { id: string } }

export async function DELETE(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const claim = await db.travelClaim.findUnique({
    where: { id: params.id },
    include: {
      items: { select: { id: true } },
      evidences: { select: { id: true, fileKey: true } },
    },
  })
  if (!claim) {
    return NextResponse.json({ error: '출장비 청구서를 찾을 수 없습니다' }, { status: 404 })
  }

  const itemIds = claim.items.map((item) => item.id)
  await db.$transaction(async (tx) => {
    if (itemIds.length > 0) {
      await tx.cardStatement.updateMany({
        where: { travelClaimItemId: { in: itemIds } },
        data: {
          travelClaimItemId: null,
          status: 'CLASSIFIED',
        },
      })
    }
    await tx.travelClaim.delete({ where: { id: claim.id } })
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'DELETE',
    resourceType: 'TravelClaim',
    resourceId: claim.id,
    before: {
      claimNo: claim.claimNo,
      period: claim.period,
      customerName: claim.customerName,
      status: claim.status,
      totalAmount: Number(claim.totalAmount),
      itemCount: claim.items.length,
      evidenceCount: claim.evidences.length,
      generatedPdfKey: claim.generatedPdfKey,
    },
  })

  return NextResponse.json({ data: { id: claim.id } })
}
