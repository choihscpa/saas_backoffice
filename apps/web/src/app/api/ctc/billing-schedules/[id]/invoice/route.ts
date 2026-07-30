import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { generateInvoiceNo } from '@/lib/billing-numbering'
import { db } from '@/lib/db'
import { getDefaultMailFrom, invoiceHtml, sendMail } from '@/lib/mail'
import { generatePdf } from '@/lib/pdf'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

type Params = { params: { id: string } }

const Schema = z.object({
  sendEmail: z.boolean().default(false),
  recipientEmail: z.string().email('올바른 이메일 형식이 아닙니다').optional(),
  recipientName: z.string().optional(),
  recipientTitle: z.string().optional(),
  title: z.string().optional(),
})

// 청구서 발행 (+ 선택적 이메일 발송)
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
          customer: { select: { name: true, contactEmail: true, contactName: true } },
        },
      },
    },
  })
  if (!schedule) return NextResponse.json({ error: '청구 일정을 찾을 수 없습니다' }, { status: 404 })

  const body = await req.json().catch(() => null)
  const parsed = Schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }
  const { sendEmail, recipientEmail, recipientName, recipientTitle, title } = parsed.data

  if (schedule.invoiceNo && !sendEmail) {
    return NextResponse.json({ error: '이미 청구서가 발행된 건입니다. 재발송은 이메일 발송을 선택하세요' }, { status: 409 })
  }

  const invoiceNo = schedule.invoiceNo ?? await generateInvoiceNo()
  const billingDateStr = format(new Date(), 'yyyy년 MM월 dd일', { locale: ko })
  const toName = recipientName ?? schedule.contract.customer.contactName ?? schedule.contract.customer.name
  const defaultTitle = title || schedule.note || '용역 수수료 청구의 건'
  const billingItem = schedule.note?.trim() || '용역 수수료'
  const billingAmount = `${Number(schedule.amount).toLocaleString('ko-KR')}원 (부가세 별도)`
  const sender = await db.user.findUnique({
    where: { id: user.sub },
    select: { smtpEmail: true, smtpPassword: true },
  })
  const senderEmail = sender?.smtpEmail && sender.smtpPassword ? sender.smtpEmail : getDefaultMailFrom()

  let sentAt: Date | null = null
  if (sendEmail) {
    const toEmail = recipientEmail ?? schedule.contract.customer.contactEmail
    if (!toEmail) {
      return NextResponse.json({ error: '청구서 수신 이메일을 입력하세요' }, { status: 400 })
    }

    const htmlContent = invoiceHtml({
      청구일자: billingDateStr,
      회사명: schedule.contract.customer.name,
      담당자: toName,
      담당자직함: recipientTitle ?? '귀하',
      제목: defaultTitle,
      청구항목: billingItem,
      청구금액: billingAmount,
      발송이메일: senderEmail,
    })

    // PDF 생성 후 첨부
    let attachments: { filename: string; content: Buffer }[] = []
    try {
      const pdfBuffer = await generatePdf(htmlContent)
      attachments = [{ filename: `청구서_${invoiceNo}.pdf`, content: pdfBuffer }]
    } catch (err) {
      // PDF 실패 시에도 이메일 발송은 계속하되 에러를 기록
      console.error('[invoice.pdf] 생성 실패:', err)
    }

    const result = await sendMail({
      to: toEmail,
      subject: `[청구서] ${invoiceNo} - ${schedule.contract.customer.name}`,
      html: htmlContent,
      attachments,
    })

    if (result.error) {
      return NextResponse.json({ error: `이메일 발송 실패: ${result.error}` }, { status: 500 })
    }
    sentAt = new Date()
  }

  const updated = await db.billingSchedule.update({
    where: { id: params.id },
    data: {
      invoiceNo,
      ...(sentAt && { invoiceSentAt: sentAt }),
      status: 'INVOICED',
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'BillingSchedule',
    resourceId: params.id,
    after: { invoiceNo, emailSent: !!sentAt, resent: !!schedule.invoiceNo },
  })

  return NextResponse.json({ data: updated })
}
