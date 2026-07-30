import { getUserFromHeaders } from '@/lib/auth'
import { db } from '@/lib/db'
import { taxInvoiceRequestHtml } from '@/lib/mail'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { NextRequest, NextResponse } from 'next/server'

type Params = { params: { id: string } }

// 세금계산서 발행 요청 이메일 미리보기 HTML 반환 (발송 없음)
export async function GET(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const recipientName = searchParams.get('recipientName') ?? ''
  const taxInvoiceNo = searchParams.get('taxInvoiceNo') ?? ''
  const memo = searchParams.get('memo') ?? ''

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

  const requestor = await db.user.findUnique({
    where: { id: user.sub },
    select: { name: true },
  })

  const rawAmount = Number(schedule.amount)
  const supplyAmount = rawAmount
  const vatAmount = Math.round(rawAmount * 0.1)
  const totalAmount = supplyAmount + vatAmount

  const html = taxInvoiceRequestHtml({
    recipientName: recipientName || '담당자',
    customerName: schedule.contract.customer.name,
    taxInvoiceContact: schedule.contract.customer.taxInvoiceContact ?? undefined,
    taxInvoiceEmail: schedule.contract.customer.taxInvoiceEmail ?? undefined,
    contractNo: schedule.contract.contractNo,
    invoiceNo: schedule.invoiceNo,
    amount: totalAmount.toLocaleString('ko-KR') + '원',
    supplyAmount: supplyAmount.toLocaleString('ko-KR') + '원',
    vatAmount: vatAmount.toLocaleString('ko-KR') + '원',
    billingDate: format(new Date(schedule.billingDate), 'yyyy년 MM월 dd일', { locale: ko }),
    billingNote: schedule.note ?? undefined,
    taxInvoiceNo: taxInvoiceNo || undefined,
    memo: memo || undefined,
    requestorName: requestor?.name,
  })

  return new NextResponse(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
