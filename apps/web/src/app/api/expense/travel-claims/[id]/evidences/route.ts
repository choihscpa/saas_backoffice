import { writeAuditLog } from '@/lib/audit'
import { db } from '@/lib/db'
import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { uploadFile } from '@/lib/storage'
import { TravelEvidenceType } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'

type Params = { params: { id: string } }

const EVIDENCE_TYPES = ['RAIL_RECEIPT', 'FLIGHT_RECEIPT', 'HIPASS_STATEMENT', 'TAXI_RECEIPT', 'OTHER'] as const

export async function POST(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const claim = await db.travelClaim.findUnique({ where: { id: params.id } })
  if (!claim) return NextResponse.json({ error: '출장비 청구서를 찾을 수 없습니다' }, { status: 404 })

  const form = await req.formData()
  const file = form.get('file')
  const evidenceTypeValue = String(form.get('evidenceType') ?? 'OTHER')
  const travelClaimItemId = String(form.get('travelClaimItemId') ?? '') || null
  const evidenceType = EVIDENCE_TYPES.find((value) => value === evidenceTypeValue) ?? 'OTHER'
  if (!(file instanceof File)) {
    return NextResponse.json({ error: '첨부파일을 선택하세요' }, { status: 400 })
  }

  const bytes = Buffer.from(await file.arrayBuffer())
  const key = await uploadFile(
    'saas-receipts',
    bytes,
    file.name,
    file.type || 'application/octet-stream',
    'travel-evidences',
  )
  const evidence = await db.travelEvidence.create({
    data: {
      travelClaimId: claim.id,
      travelClaimItemId,
      uploadedById: user.sub,
      evidenceType: evidenceType as TravelEvidenceType,
      fileName: file.name,
      fileKey: key,
      contentType: file.type || null,
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'TravelEvidence',
    resourceId: evidence.id,
    after: {
      travelClaimId: claim.id,
      evidenceType,
      fileName: file.name,
    },
  })

  return NextResponse.json({ data: evidence }, { status: 201 })
}
