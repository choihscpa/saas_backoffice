import { writeAuditLog } from '@/lib/audit'
import { buildCorporateVoucherAttachments } from '@/lib/expense/corporate-voucher-export'
import { buildExpenseSummaryWorkbook, expenseSummaryFileName } from '@/lib/expense/summary-export'
import { expenseRequestHtml, sendMail } from '@/lib/mail'
import { db } from '@/lib/db'
import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const RequestSchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/, '기간 형식은 YYYY-MM입니다'),
  to: z.string().email('담당자 이메일을 확인하세요'),
  cc: z.string().email('참조 이메일을 확인하세요').optional().or(z.literal('')),
  message: z.string().max(1000, '요청 메모는 1000자 이하여야 합니다').optional(),
})

export async function POST(req: NextRequest) {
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

  const data = parsed.data
  const [summary, attachment, corporateVoucherAttachments] = await Promise.all([
    db.cardStatement.groupBy({
      by: ['status'],
      where: { period: data.period },
      _count: { _all: true },
    }),
    buildExpenseSummaryWorkbook(data.period),
    buildCorporateVoucherAttachments(data.period),
  ])
  const totalCount = summary.reduce((sum, row) => sum + row._count._all, 0)
  const unclassifiedCount = summary.find((row) => row.status === 'UNCLASSIFIED')?._count._all ?? 0

  const mailResult = await sendMail({
    to: data.to,
    cc: data.cc || undefined,
    subject: `[경비청구 요청] ${data.period} 경비청구를 요청드립니다`,
    html: expenseRequestHtml({
      period: data.period,
      recipientEmail: data.to,
      totalCount,
      unclassifiedCount,
      message: data.message,
    }),
    attachments: [
      {
        filename: expenseSummaryFileName(data.period),
        content: attachment,
        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      },
      ...corporateVoucherAttachments,
    ],
  })
  if (mailResult.error) {
    return NextResponse.json({ error: `메일 발송에 실패했습니다: ${mailResult.error}` }, { status: 502 })
  }

  const task = await db.expenseMonthlyTask.upsert({
    where: { period: data.period },
    update: {
      status: 'REQUESTED',
      requestedTo: data.to,
      requestedAt: new Date(),
      memo: data.message || undefined,
    },
    create: {
      period: data.period,
      status: 'REQUESTED',
      requestedTo: data.to,
      requestedAt: new Date(),
      memo: data.message || null,
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'ExpenseMonthlyTask',
    resourceId: task.id,
    changes: {
      period: data.period,
      requestedTo: data.to,
      cc: data.cc || null,
      messageId: mailResult.id ?? null,
      attachment: expenseSummaryFileName(data.period),
      corporateVoucherAttachments: corporateVoucherAttachments.map((file) => file.filename),
    },
  })

  return NextResponse.json({ data: { task, messageId: mailResult.id } })
}
