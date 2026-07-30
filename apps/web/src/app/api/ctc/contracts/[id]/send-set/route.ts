import { getUserFromHeaders } from '@/lib/auth'
import { db } from '@/lib/db'
import { renderContract, validateTemplateData } from '@/lib/contract-renderer'
import { contractSetRequestHtml, sendMail } from '@/lib/mail'
import { generatePdf } from '@/lib/pdf'
import { getPresignedUrl } from '@/lib/storage'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import type { ApprovalCoverData } from '@/app/(dashboard)/ctc/contract-draft/[id]/ApprovalCoverPanel'
import type { IndependenceReviewData } from '@/app/(dashboard)/ctc/contract-draft/[id]/IndependenceReviewPanel'

const TYPE_LABEL: Record<string, string> = {
  BOOKKEEPING: '기장대리',
  TAX_ADJUSTMENT: '세무조정',
  SERVICE: '용역',
  EXTERNAL_AUDIT: '외부감사',
  VOLUNTARY_AUDIT: '임의감사',
}

// HTML을 PDF용 전체 문서로 감싸기 (한글 폰트 + 페이지 분할 포함)
function wrapHtmlForPdf(body: string): string {
  return `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <style>
    * { font-family: 'Malgun Gothic', 'Noto Sans KR', Arial, sans-serif; box-sizing: border-box; }
    body { margin: 0; padding: 0; background: white; }
    @media print {
      html, body { width: 210mm; height: 297mm; }
      @page { size: A4; margin: 0; }
    }
  </style>
</head>
<body>${body}</body>
</html>`
}

// computedSections 계산 (IndependenceReviewPanel.tsx 로직과 동일)
function computeSections(data: IndependenceReviewData): ('A' | 'B' | 'C')[] {
  const sections: ('A' | 'B' | 'C')[] = []
  const isAudit = data.requesterIsAuditCompany === true || data.targetIsAuditCompany === true
  if (isAudit) sections.push('A')
  if (data.serviceIsWSJ === true) sections.push('B')
  if (!isAudit && data.serviceIsWSJ === false) sections.push('C')
  return sections
}

// GET — 수신자 후보 목록 반환
export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  const contract = await db.contract.findFirst({
    where: { id },
    select: { id: true },
  })
  if (!contract) return NextResponse.json({ error: '계약을 찾을 수 없습니다' }, { status: 404 })

  const users = await db.user.findMany({
    where: { isActive: true, NOT: { id: user.sub } },
    select: { id: true, name: true, email: true, role: true },
    orderBy: [{ role: 'asc' }, { name: 'asc' }],
  })

  return NextResponse.json({ data: users })
}

const SendSetSchema = z.object({
  recipientId: z.string().min(1, '수신자를 선택해주세요'),
  memo: z.string().max(500).optional(),
})

// POST — 세트 메일 발송 (결재표지 + 독립성준수검토표 PDF 첨부)
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  const body = await req.json().catch(() => null)
  const parsed = SendSetSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }
  const { recipientId, memo } = parsed.data

  // 계약 조회 (결재표지·독립성준수검토표 데이터 포함)
  const contract = await db.contract.findFirst({
    where: { id },
    select: {
      id: true,
      contractNo: true,
      contractType: true,
      amount: true,
      startDate: true,
      endDate: true,
      createdAt: true,
      templateData: true,
      uploadedDocUrl: true,
      uploadedDocName: true,
      approvalCoverData: true,
      independenceReviewData: true,
      customer: { select: { name: true } },
      createdBy: { select: { name: true } },
    },
  })
  if (!contract) return NextResponse.json({ error: '계약을 찾을 수 없습니다' }, { status: 404 })

  const recipient = await db.user.findUnique({
    where: { id: recipientId },
    select: { id: true, name: true, email: true },
  })
  if (!recipient) return NextResponse.json({ error: '수신자를 찾을 수 없습니다' }, { status: 404 })

  const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? 'http://localhost:3000'
  const contractDetailLink = `${baseUrl}/ctc/contract-draft/${id}`
  const period = `${format(new Date(contract.startDate), 'yyyy.MM.dd', { locale: ko })} ~ ${format(new Date(contract.endDate), 'yyyy.MM.dd', { locale: ko })}`
  const contractDate = (() => {
    const td = contract.templateData as Record<string, string> | null
    if (td?.계약일_년 && td?.계약일_월) {
      return `${td.계약일_년}년 ${td.계약일_월}월${td.계약일_일 ? ` ${td.계약일_일}일` : ''}`
    }
    return format(new Date(contract.createdAt), 'yyyy년 M월 d일', { locale: ko })
  })()

  // 첨부 파일 생성 (병렬 처리로 속도 향상)
  const attachmentPromises: Promise<{ filename: string; content: Buffer } | null>[] = []

  // 1. 워드 계약서 — 업로드 파일 우선, 없으면 템플릿 생성
  if (contract.uploadedDocUrl || contract.templateData) {
    attachmentPromises.push(
      (async () => {
        try {
          // 업로드된 파일이 있으면 그것을 사용
          if (contract.uploadedDocUrl) {
            // URL 형식: http://localhost:9000/saas-contracts/uploaded-docs/2026/05/20/abc.docx
            // bucket 이후 경로만 추출 (예: uploaded-docs/2026/05/20/abc.docx)
            const urlParts = contract.uploadedDocUrl.split('/')
            const bucketIndex = urlParts.indexOf('saas-contracts')
            const key = urlParts.slice(bucketIndex + 1).join('/')

            const presignedUrl = await getPresignedUrl('saas-contracts', key)
            const response = await fetch(presignedUrl)
            if (!response.ok) {
              console.error('[send-set] 업로드 파일 다운로드 실패:', response.statusText, 'key:', key)
              return null
            }
            const buffer = Buffer.from(await response.arrayBuffer())
            return { filename: contract.uploadedDocName ?? '계약서.docx', content: buffer }
          }

          // 템플릿에서 생성
          if (contract.templateData) {
            const templateData = contract.templateData as Record<string, unknown>
            const validation = validateTemplateData(contract.contractType, templateData)
            if (validation.ok) {
              const { buffer, fileName } = renderContract({
                type: contract.contractType,
                data: templateData as Record<string, string | number>,
              })
              return { filename: fileName, content: buffer }
            } else {
              console.warn('[send-set] 계약서 워드 생성 실패 — 필수 항목 누락:', validation.missing)
              return null
            }
          }

          return null
        } catch (err) {
          console.error('[send-set] 계약서 워드 처리 실패:', err)
          return null
        }
      })()
    )
  }

  // 2. 결재표지 PDF
  if (contract.approvalCoverData) {
    attachmentPromises.push(
      (async () => {
        try {
          const { createElement } = await import('react')
          const { renderToStaticMarkup } = await import('react-dom/server')
          const { ApprovalCoverDocument } = await import('@/app/(dashboard)/ctc/contract-draft/[id]/ApprovalCoverDocument')
          const html = wrapHtmlForPdf(
            renderToStaticMarkup(
              createElement(ApprovalCoverDocument, {
                data: contract.approvalCoverData as ApprovalCoverData,
                customerName: contract.customer.name,
                period,
                contractDate,
              }),
            ),
          )
          // 결재표지는 한 페이지이므로 여백을 최소화
          const pdfBuffer = await generatePdf(html, {
            format: 'A4',
            margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' }
          })
          return { filename: '결재표지.pdf', content: pdfBuffer }
        } catch (err) {
          console.error('[send-set] 결재표지 PDF 생성 실패:', err)
          return null
        }
      })()
    )
  }

  // 3. 독립성준수검토표 PDF
  if (contract.independenceReviewData) {
    attachmentPromises.push(
      (async () => {
        try {
          const { createElement } = await import('react')
          const { renderToStaticMarkup } = await import('react-dom/server')
          const { IndependenceReviewDocument } = await import('@/app/(dashboard)/ctc/contract-draft/[id]/IndependenceReviewDocument')
          const reviewData = contract.independenceReviewData as IndependenceReviewData
          const computedSections = computeSections(reviewData)
          const markupHtml = renderToStaticMarkup(
            createElement(IndependenceReviewDocument, {
              data: reviewData,
              computedSections,
              requesterCompany: contract.customer.name,
            }),
          )
          console.log('[send-set] 독립성준수검토표 HTML 길이:', markupHtml.length)
          console.log('[send-set] Sev1200-1 포함 여부:', markupHtml.includes('Sev1200-1'))
          console.log('[send-set] 일반사항 포함 여부:', markupHtml.includes('일반사항'))

          const html = wrapHtmlForPdf(markupHtml)

          // 디버깅: 생성된 HTML을 파일로 저장
          const fs = await import('fs/promises')
          await fs.writeFile('/tmp/independence-review.html', html, 'utf-8')
          console.log('[send-set] HTML 저장됨: /tmp/independence-review.html')

          // 독립성준수검토표는 여러 페이지이므로 여백을 최소화
          const pdfBuffer = await generatePdf(html, {
            format: 'A4',
            margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' }
          })
          return { filename: '독립성준수검토표.pdf', content: pdfBuffer }
        } catch (err) {
          console.error('[send-set] 독립성준수검토표 PDF 생성 실패:', err)
          return null
        }
      })()
    )
  }

  // 모든 첨부 파일을 병렬로 생성
  const attachmentResults = await Promise.all(attachmentPromises)
  const attachments = attachmentResults.filter((r): r is { filename: string; content: Buffer } => r !== null)

  console.log('[send-set] 생성된 첨부파일:', attachments.map(a => `${a.filename} (${(a.content.length / 1024).toFixed(1)}KB)`).join(', '))

  const html = contractSetRequestHtml({
    recipientName: recipient.name,
    requestorName: contract.createdBy.name,
    contractNo: contract.contractNo,
    customerName: contract.customer.name,
    contractType: TYPE_LABEL[contract.contractType] ?? contract.contractType,
    amount: `${Number(contract.amount).toLocaleString('ko-KR')}원 (VAT별도)`,
    period,
    contractDetailLink,
    memo: memo || undefined,
  })

  const result = await sendMail({
    to: recipient.email,
    subject: `[계약서 승인절차 요청] ${contract.contractNo} — ${contract.customer.name}`,
    html,
    attachments,
  })

  if (result.error) {
    return NextResponse.json({ error: `메일 발송 실패: ${result.error}` }, { status: 500 })
  }

  return NextResponse.json({ data: { messageId: result.id, attachmentCount: attachments.length } })
}
