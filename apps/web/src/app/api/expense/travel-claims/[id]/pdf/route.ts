import { writeAuditLog } from '@/lib/audit'
import { db } from '@/lib/db'
import { buildTravelClaimPdf, travelClaimFileName } from '@/lib/expense/travel-template'
import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { uploadFile } from '@/lib/storage'
import { NextRequest, NextResponse } from 'next/server'

type Params = { params: { id: string } }

export async function POST(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const claim = await db.travelClaim.findUnique({
    where: { id: params.id },
    include: { items: true },
  })
  if (!claim) return NextResponse.json({ error: '출장비 청구서를 찾을 수 없습니다' }, { status: 404 })

  const pdf = await buildTravelClaimPdf(claim)
  const fileName = travelClaimFileName(claim)
  const key = await uploadFile('saas-reports', pdf, fileName, 'application/pdf', 'travel-claims')
  const updated = await db.travelClaim.update({
    where: { id: claim.id },
    data: {
      generatedPdfKey: key,
      generatedPdfAt: new Date(),
      status: claim.status === 'DRAFT' ? 'PDF_GENERATED' : claim.status,
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'TravelClaim',
    resourceId: claim.id,
    changes: { generatedPdfKey: key },
  })

  return NextResponse.json({ data: updated })
}

export async function GET(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const claim = await db.travelClaim.findUnique({
    where: { id: params.id },
    include: { items: true },
  })
  if (!claim) return NextResponse.json({ error: '출장비 청구서를 찾을 수 없습니다' }, { status: 404 })

  const pdf = await buildTravelClaimPdf(claim)
  const fileName = travelClaimFileName(claim)
  const encodedFileName = encodeURIComponent(fileName)
  const body = new ArrayBuffer(pdf.byteLength)
  new Uint8Array(body).set(pdf)
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="travel-claim.pdf"; filename*=UTF-8''${encodedFileName}`,
    },
  })
}
