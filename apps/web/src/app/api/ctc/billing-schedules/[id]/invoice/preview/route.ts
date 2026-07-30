import { getUserFromHeaders } from '@/lib/auth'
import { db } from '@/lib/db'
import { getDefaultMailFrom, invoiceHtml } from '@/lib/mail'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { NextRequest, NextResponse } from 'next/server'

type Params = { params: { id: string } }

// 청구서 공문 미리보기 HTML 반환 (발송 없음)
export async function GET(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const recipientName  = searchParams.get('recipientName')  ?? ''
  const recipientTitle = searchParams.get('recipientTitle') ?? '귀하'
  const title          = searchParams.get('title')          ?? ''

  const schedule = await db.billingSchedule.findUnique({
    where: { id: params.id },
    include: {
      contract: {
        select: {
          customer: { select: { name: true, contactName: true } },
        },
      },
    },
  })
  if (!schedule) return NextResponse.json({ error: '청구 일정을 찾을 수 없습니다' }, { status: 404 })

  const billingDateStr = format(new Date(), 'yyyy년 MM월 dd일', { locale: ko })
  const name = recipientName || schedule.contract.customer.contactName || schedule.contract.customer.name
  const defaultTitle = title || schedule.note || '용역 수수료 청구의 건'
  const billingItem = schedule.note?.trim() || '용역 수수료'
  const billingAmount = `${Number(schedule.amount).toLocaleString('ko-KR')}원 (부가세 별도)`
  const sender = await db.user.findUnique({
    where: { id: user.sub },
    select: { smtpEmail: true, smtpPassword: true },
  })
  const senderEmail = sender?.smtpEmail && sender.smtpPassword ? sender.smtpEmail : getDefaultMailFrom()

  const html = invoiceHtml({
    청구일자: billingDateStr,
    회사명: schedule.contract.customer.name,
    담당자: name,
    담당자직함: recipientTitle,
    제목: defaultTitle,
    청구항목: billingItem,
    청구금액: billingAmount,
    발송이메일: senderEmail,
  })

  return new NextResponse(html, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' },
  })
}
