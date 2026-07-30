import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { sendMail, taxInvoiceRequestHtml } from '@/lib/mail'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

type Params = { params: { id: string } }

const Schema = z.object({
  recipientEmail: z.string().email('올바른 이메일 형식이 아닙니다'),
  recipientName: z.string().min(1, '수신자명을 입력하세요'),
  taxInvoiceNo: z.string().optional(),
  memo: z.string().optional(),
})

// 세금계산서 발행 요청 이메일 발송
export async function POST(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const schedule = await db.billingSchedule.findUnique({
    where: { id: params.id },
    include: {
      contract: {
        select: {
          contractNo: true,
          customer: {
            select: {
              name: true,
              taxInvoiceContact: true,
              taxInvoiceEmail: true,
            },
          },
        },
      },
    },
  })
  if (!schedule) return NextResponse.json({ error: '청구 일정을 찾을 수 없습니다' }, { status: 404 })
  if (!schedule.invoiceNo) {
    return NextResponse.json({ error: '청구서를 먼저 발행해야 합니다' }, { status: 400 })
  }

  const body = await req.json().catch(() => null)
  const parsed = Schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }
  const { recipientEmail, recipientName, taxInvoiceNo, memo } = parsed.data

  const billingDateStr = format(new Date(schedule.billingDate), 'yyyy년 MM월 dd일', { locale: ko })
  const rawAmount = Number(schedule.amount)
  // 청구금액은 부가세 별도 금액이므로 공급가액으로 본다.
  const supplyAmount = rawAmount
  const vatAmount = Math.round(rawAmount * 0.1)
  const totalAmount = supplyAmount + vatAmount

  // 요청자 정보 조회
  const requestor = await db.user.findUnique({
    where: { id: user.sub },
    select: { name: true },
  })

  const result = await sendMail({
    to: recipientEmail,
    subject: `[세금계산서 발행 요청] ${schedule.invoiceNo} - ${schedule.contract.customer.name}`,
    html: taxInvoiceRequestHtml({
      recipientName,
      customerName: schedule.contract.customer.name,
      taxInvoiceContact: schedule.contract.customer.taxInvoiceContact ?? undefined,
      taxInvoiceEmail: schedule.contract.customer.taxInvoiceEmail ?? undefined,
      contractNo: schedule.contract.contractNo,
      invoiceNo: schedule.invoiceNo,
      amount: totalAmount.toLocaleString('ko-KR') + '원',
      supplyAmount: supplyAmount.toLocaleString('ko-KR') + '원',
      vatAmount: vatAmount.toLocaleString('ko-KR') + '원',
      billingDate: billingDateStr,
      billingNote: schedule.note ?? undefined,
      taxInvoiceNo: taxInvoiceNo ?? undefined,
      memo: memo ?? undefined,
      requestorName: requestor?.name,
    }),
  })

  if (result.error) {
    return NextResponse.json({ error: `이메일 발송 실패: ${result.error}` }, { status: 500 })
  }

  const requestedAt = new Date()

  // 발행 요청 시각과 taxInvoiceNo 기록 (입력된 경우)
  const updated = await db.billingSchedule.update({
    where: { id: params.id },
    data: {
      ...(taxInvoiceNo && { taxInvoiceNo }),
      taxInvoiceRequestedAt: requestedAt,
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'BillingSchedule',
    resourceId: params.id,
    after: { taxInvoiceNo: taxInvoiceNo ?? null, taxInvoiceEmailSent: true, taxInvoiceRequestedAt: requestedAt },
  })

  return NextResponse.json({ data: updated })
}
