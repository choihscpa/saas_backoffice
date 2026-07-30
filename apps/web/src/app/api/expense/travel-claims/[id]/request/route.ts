import { writeAuditLog } from '@/lib/audit'
import { db } from '@/lib/db'
import {
  buildTravelClaimPdf,
  formatDate,
  travelClaimFileName,
  travelClaimRequestHtml,
} from '@/lib/expense/travel-template'
import { sendMail } from '@/lib/mail'
import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { uploadFile } from '@/lib/storage'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

type Params = { params: { id: string } }

const RequestSchema = z.object({
  to: z.string().email('수신자 이메일을 확인하세요'),
  cc: z.string().email('참조 이메일을 확인하세요').optional().or(z.literal('')),
  message: z.string().max(1000, '요청 메모는 1000자 이하여야 합니다').optional(),
})

export async function POST(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = RequestSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const claim = await db.travelClaim.findUnique({
    where: { id: params.id },
    include: { items: true },
  })
  if (!claim) return NextResponse.json({ error: '출장비 청구서를 찾을 수 없습니다' }, { status: 404 })

  const pdf = await buildTravelClaimPdf(claim)
  const fileName = travelClaimFileName(claim)
  const key = await uploadFile('saas-reports', pdf, fileName, 'application/pdf', 'travel-claims')
  const travelPeriod = `${formatDate(claim.workStartDate)} ~ ${formatDate(claim.workEndDate)}`
  const mailResult = await sendMail({
    to: parsed.data.to,
    cc: parsed.data.cc || undefined,
    subject: `출장비청구요청 - ${travelPeriod}`,
    html: travelClaimRequestHtml({
      claimNo: claim.claimNo,
      customerName: claim.customerName,
      travelPeriod,
      totalAmount: `${Number(claim.totalAmount).toLocaleString('ko-KR')}원`,
      message: parsed.data.message,
    }),
    attachments: [{ filename: fileName, content: pdf, contentType: 'application/pdf' }],
  })
  if (mailResult.error) {
    return NextResponse.json({ error: `메일 발송에 실패했습니다: ${mailResult.error}` }, { status: 502 })
  }

  const updated = await db.travelClaim.update({
    where: { id: claim.id },
    data: {
      generatedPdfKey: key,
      generatedPdfAt: new Date(),
      mailSentTo: parsed.data.to,
      mailSentAt: new Date(),
      mailMessageId: mailResult.id ?? null,
      status: 'REQUESTED',
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'TravelClaim',
    resourceId: claim.id,
    changes: {
      mailSentTo: parsed.data.to,
      cc: parsed.data.cc || null,
      messageId: mailResult.id ?? null,
      generatedPdfKey: key,
    },
  })

  return NextResponse.json({ data: { claim: updated, messageId: mailResult.id } })
}
