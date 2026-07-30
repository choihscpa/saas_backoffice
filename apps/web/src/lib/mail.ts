// 이메일 발송 추상화
// 로컬: Mailhog(SMTP) | 운영(무료): Resend | 800명 전환: AWS SES
// MAIL_PROVIDER 환경 변수로 전환

type MailAttachment = {
  filename: string
  content: Buffer
  contentType?: string
}

type MailOptions = {
  to: string | string[]
  cc?: string | string[]
  subject: string
  html: string
  from?: string
  attachments?: MailAttachment[]
}

type MailResult = { id?: string; error?: string }

const DEFAULT_FROM = process.env.MAIL_FROM ?? 'noreply@saas-backoffice.dev'

export function getDefaultMailFrom(): string {
  return DEFAULT_FROM
}

async function sendViaResend(opts: MailOptions): Promise<MailResult> {
  const { Resend } = await import('resend')
  const resend = new Resend(process.env.RESEND_API_KEY)
  const { data, error } = await resend.emails.send({
    from: opts.from ?? DEFAULT_FROM,
    to: Array.isArray(opts.to) ? opts.to : [opts.to],
    cc: opts.cc ? (Array.isArray(opts.cc) ? opts.cc : [opts.cc]) : undefined,
    subject: opts.subject,
    html: opts.html,
    attachments: opts.attachments?.map((a) => ({
      filename: a.filename,
      content: a.content,
    })),
  })
  return error ? { error: error.message } : { id: data?.id }
}

async function sendViaSmtp(opts: MailOptions): Promise<MailResult> {
  const nodemailer = await import('nodemailer')
  const port = Number(process.env.SMTP_PORT ?? 1025)
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? 'localhost',
    port,
    secure: port === 465,   // 465: SSL, 587: STARTTLS
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  })
  const info = await transporter.sendMail({
    from: opts.from ?? DEFAULT_FROM,
    to: Array.isArray(opts.to) ? opts.to.join(', ') : opts.to,
    cc: opts.cc ? (Array.isArray(opts.cc) ? opts.cc.join(', ') : opts.cc) : undefined,
    subject: opts.subject,
    html: opts.html,
    attachments: opts.attachments?.map((a) => ({
      filename: a.filename,
      content: a.content,
      contentType: a.contentType ?? 'application/pdf',
    })),
  })
  return { id: info.messageId }
}

export async function sendMail(opts: MailOptions): Promise<MailResult> {
  const provider = process.env.MAIL_PROVIDER ?? 'smtp'
  try {
    if (provider === 'resend') return await sendViaResend(opts)
    return await sendViaSmtp(opts)
  } catch (err) {
    console.error('[mail] 발송 실패', err)
    return { error: String(err) }
  }
}

// 사용자 SMTP로 발송 (개인 이메일 계정 사용)
export async function sendMailWithUserSmtp(
  opts: MailOptions,
  smtpConfig: {
    email: string
    password: string // 복호화된 비밀번호
    host: string
    port: number
  }
): Promise<MailResult> {
  try {
    const nodemailer = await import('nodemailer')
    const transporter = nodemailer.default.createTransport({
      host: smtpConfig.host,
      port: smtpConfig.port,
      secure: smtpConfig.port === 465,
      auth: {
        user: smtpConfig.email,
        pass: smtpConfig.password,
      },
    })

    const info = await transporter.sendMail({
      from: opts.from ?? smtpConfig.email, // 발송자는 사용자 이메일
      to: Array.isArray(opts.to) ? opts.to.join(', ') : opts.to,
      cc: opts.cc ? (Array.isArray(opts.cc) ? opts.cc.join(', ') : opts.cc) : undefined,
      subject: opts.subject,
      html: opts.html,
      attachments: opts.attachments?.map((a) => ({
        filename: a.filename,
        content: a.content,
        contentType: a.contentType ?? 'application/pdf',
      })),
    })

    return { id: info.messageId }
  } catch (err) {
    console.error('[mail] 사용자 SMTP 발송 실패', err)
    return { error: String(err) }
  }
}

// ─── 공용 이메일 템플릿 ───────────────────────

export function approvalRequestHtml(params: {
  recipientName: string
  requestType: string
  requestNo: string
  requestorName: string
  amount?: string
  link: string
}) {
  return `
  <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
    <h2 style="color:#1e40af">${params.requestType} 결재 요청</h2>
    <p>${params.recipientName} 님, 결재 요청이 도착했습니다.</p>
    <table style="width:100%;border-collapse:collapse">
      <tr><td style="padding:8px;color:#6b7280">문서 번호</td><td style="padding:8px"><strong>${params.requestNo}</strong></td></tr>
      <tr><td style="padding:8px;color:#6b7280">요청자</td><td style="padding:8px">${params.requestorName}</td></tr>
      ${params.amount ? `<tr><td style="padding:8px;color:#6b7280">금액</td><td style="padding:8px">${params.amount}</td></tr>` : ''}
    </table>
    <div style="margin:24px 0">
      <a href="${params.link}" style="background:#1e40af;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block">
        결재 처리하기
      </a>
    </div>
    <p style="color:#9ca3af;font-size:12px">본 메일은 자동 발송됩니다.</p>
  </div>`
}

export function invoiceHtml(params: {
  청구일자: string
  회사명: string
  담당자: string
  담당자직함?: string
  제목: string
  청구항목: string
  청구금액: string
  발송이메일?: string
}) {
  const company = {
    name:        process.env.COMPANY_NAME         ?? '삼덕회계법인',
    address:     process.env.COMPANY_ADDRESS      ?? '(03145) 서울특별시 종로구 우정국로 48 S&S빌딩 12층',
    phone:       process.env.COMPANY_PHONE        ?? '(02) 397-6700',
    fax:         process.env.COMPANY_FAX          ?? '(02) 730-9559',
    website:     process.env.COMPANY_WEBSITE      ?? 'www.samdukcpa.co.kr',
    bankAccount: process.env.COMPANY_BANK_ACCOUNT ?? '신한은행 140-000-132648(삼덕회계법인)',
    repName:     process.env.COMPANY_REP_NAME     ?? '김 덕 수',
    handlerName: process.env.TAX_HANDLER_NAME     ?? '최형섭',
    handlerTitle:process.env.TAX_HANDLER_TITLE    ?? '회계사',
    handlerPhone:process.env.TAX_HANDLER_PHONE    ?? '010-8781-7900',
    handlerEmail:params.발송이메일 ?? process.env.TAX_HANDLER_EMAIL ?? '',
  }
  const 직함 = params.담당자직함 ? ` ${params.담당자직함}` : ' 귀하'

  return `<!DOCTYPE html>
<html lang="ko">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f5f5f5;font-family:'맑은 고딕','Malgun Gothic','Apple SD Gothic Neo',sans-serif">
<div style="max-width:680px;margin:0 auto;background:#fff">

  <!-- 헤더 -->
  <div style="border-bottom:2px solid #333;padding:24px 40px 16px">
    <table style="width:100%;border-collapse:collapse">
      <tr>
        <td style="vertical-align:middle">
          <div style="font-size:22px;font-weight:900;letter-spacing:4px;color:#000">삼 덕 회 계 법 인</div>
          <div style="font-size:11px;color:#555;margin-top:3px;letter-spacing:1px">Nexia Samduk</div>
        </td>
      </tr>
    </table>
  </div>

  <!-- 본문 -->
  <div style="padding:32px 40px">

    <!-- 청구일자 (우측 정렬) -->
    <div style="text-align:right;font-size:14px;color:#333;margin-bottom:28px">
      ${params.청구일자}
    </div>

    <!-- 수신/참조/제목 -->
    <table style="width:100%;border-collapse:collapse;margin-bottom:32px;font-size:14px">
      <tr>
        <td style="padding:5px 0;width:60px;font-weight:700;vertical-align:top">수&nbsp;&nbsp;&nbsp;&nbsp;신</td>
        <td style="padding:5px 0">: ${params.회사명}</td>
      </tr>
      <tr>
        <td style="padding:5px 0;font-weight:700;vertical-align:top">참&nbsp;&nbsp;&nbsp;&nbsp;조</td>
        <td style="padding:5px 0">: ${params.담당자}${직함}</td>
      </tr>
      <tr>
        <td style="padding:5px 0;font-weight:700;border-bottom:1px solid #333;vertical-align:top">제&nbsp;&nbsp;&nbsp;&nbsp;목</td>
        <td style="padding:5px 0;border-bottom:1px solid #333;font-weight:700">: ${params.제목}</td>
      </tr>
    </table>

    <!-- 본문 내용 -->
    <div style="font-size:14px;line-height:2;color:#222">
      <p style="margin:0 0 16px;text-indent:2em">1. 귀사의 무궁한 발전을 기원합니다.</p>
      <p style="margin:0 0 8px;text-indent:2em">2. 귀사와 당사간 체결된 용역계약에 따라 아래 수수료를 청구하오니 아래</p>
      <p style="margin:0 0 8px 3em">계좌로 지급을 요청드립니다.</p>
      <table style="width:100%;border-collapse:collapse;margin:16px 0 20px;font-size:14px">
        <tr>
          <td style="width:120px;padding:8px 10px;border:1px solid #d1d5db;background:#f9fafb;font-weight:700;text-align:center">항목</td>
          <td style="padding:8px 12px;border:1px solid #d1d5db">${params.청구항목}</td>
        </tr>
        <tr>
          <td style="width:120px;padding:8px 10px;border:1px solid #d1d5db;background:#f9fafb;font-weight:700;text-align:center">청구금액</td>
          <td style="padding:8px 12px;border:1px solid #d1d5db;font-weight:700">${params.청구금액}</td>
        </tr>
      </table>
      <p style="margin:0 0 24px;text-align:center;font-weight:600">
        계좌번호 : ${company.bankAccount}
      </p>
      <p style="margin:0 0 8px;text-indent:2em">3. 본 건 보수 청구와 관련한 문의사항이 있으신 경우 언제든지 당 법인의 ${company.handlerName}</p>
      <p style="margin:0 0 24px 3em">${company.handlerTitle} (${company.handlerPhone}, ${company.handlerEmail})에게 문의하시면 성실하게</p>
      <p style="margin:0 0 32px 3em">답변드리도록 하겠습니다.</p>
    </div>

    <!-- 별첨 / 끝 -->
    <div style="font-size:14px;color:#222;margin-bottom:40px">
      <p style="margin:0 0 8px">[별첨] (전자세금계산서 별도 발송)</p>
      <p style="margin:0">- 끝 -</p>
    </div>

    <!-- 서명 -->
    <div style="text-align:center;font-size:16px;font-weight:700;color:#222;margin-bottom:48px;letter-spacing:2px">
      대표이사 공인회계사 ${company.repName}<span style="font-size:12px;font-weight:400">(직인생략)</span>
    </div>

  </div>

  <!-- 하단 주소 푸터 -->
  <div style="border-top:1px solid #999;padding:12px 40px;background:#f9f9f9">
    <p style="margin:0;font-size:11px;color:#666;text-align:center">
      ${company.address}&nbsp;&nbsp;전화 ${company.phone}&nbsp;&nbsp;팩스 ${company.fax}&nbsp;&nbsp;${company.website}
    </p>
  </div>

</div>
</body>
</html>`
}

export function taxInvoiceRequestHtml(params: {
  recipientName: string
  customerName: string
  taxInvoiceContact?: string
  taxInvoiceEmail?: string
  contractNo: string
  invoiceNo: string
  amount: string
  supplyAmount: string
  vatAmount: string
  billingDate: string
  billingNote?: string
  taxInvoiceNo?: string
  memo?: string
  requestorName?: string
}) {
  const today = new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })
  const taxInvoiceContact = params.taxInvoiceContact?.trim() || '미등록'
  const taxInvoiceEmail = params.taxInvoiceEmail?.trim() || '미등록'

  return `
  <div style="font-family:sans-serif;max-width:640px;margin:0 auto;padding:0">

    <!-- 헤더 -->
    <div style="background:linear-gradient(135deg,#059669,#047857);padding:28px 32px;border-radius:8px 8px 0 0">
      <h1 style="color:#fff;margin:0;font-size:20px;font-weight:700">전자세금계산서 발행 요청</h1>
      <p style="color:#a7f3d0;margin:6px 0 0;font-size:13px">내부 처리 요청 — 외부 발송용 아님</p>
    </div>

    <!-- 본문 -->
    <div style="background:#fff;padding:28px 32px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px">

      <p style="color:#111827;margin:0 0 4px">${params.recipientName} 님,</p>
      <p style="color:#374151;margin:0 0 20px;font-size:14px">
        아래 청구 건에 대한 전자세금계산서 발행을 요청드립니다.<br>

      </p>

      <!-- 청구 정보 -->
      <div style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:8px;padding:20px;margin-bottom:20px">
        <h3 style="color:#065f46;margin:0 0 14px;font-size:14px;font-weight:700">📋 청구 정보</h3>
        <table style="width:100%;border-collapse:collapse">
          <tr>
            <td style="padding:6px 0;color:#6b7280;font-size:13px;width:120px">청구서 번호</td>
            <td style="padding:6px 0;font-weight:700;font-family:monospace;color:#111827">${params.invoiceNo}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#6b7280;font-size:13px">고객사</td>
            <td style="padding:6px 0;font-weight:600;color:#111827">${params.customerName}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#6b7280;font-size:13px">세금계산서 담당자</td>
            <td style="padding:6px 0;color:#374151">${taxInvoiceContact}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#6b7280;font-size:13px">세금계산서 이메일</td>
            <td style="padding:6px 0;color:#374151">${taxInvoiceEmail}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#6b7280;font-size:13px">계약 번호</td>
            <td style="padding:6px 0;color:#374151;font-family:monospace">${params.contractNo}</td>
          </tr>
          ${params.billingNote ? `
          <tr>
            <td style="padding:6px 0;color:#6b7280;font-size:13px">항목</td>
            <td style="padding:6px 0;color:#374151">${params.billingNote}</td>
          </tr>` : ''}
          <tr>
            <td style="padding:6px 0;color:#6b7280;font-size:13px">청구일</td>
            <td style="padding:6px 0;color:#374151">${params.billingDate}</td>
          </tr>
        </table>
      </div>

      <!-- 금액 정보 -->
      <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:20px;margin-bottom:20px">
        <h3 style="color:#111827;margin:0 0 14px;font-size:14px;font-weight:700">💰 세금계산서 금액</h3>
        <table style="width:100%;border-collapse:collapse">
          <tr>
            <td style="padding:6px 0;color:#6b7280;font-size:13px;width:120px">공급가액</td>
            <td style="padding:6px 0;font-weight:600;color:#111827">${params.supplyAmount}</td>
          </tr>
          <tr>
            <td style="padding:6px 0;color:#6b7280;font-size:13px">부가세 (10%)</td>
            <td style="padding:6px 0;color:#374151">${params.vatAmount}</td>
          </tr>
          <tr style="border-top:1px solid #e5e7eb">
            <td style="padding:10px 0 6px;color:#111827;font-size:14px;font-weight:700">합계</td>
            <td style="padding:10px 0 6px;font-size:18px;font-weight:700;color:#059669">${params.amount}</td>
          </tr>
        </table>
      </div>

      ${params.taxInvoiceNo ? `
      <div style="background:#eff6ff;border:1px solid #bfdbfe;border-radius:8px;padding:14px 20px;margin-bottom:20px">
        <p style="margin:0;font-size:13px;color:#1e40af">
          📄 등록된 세금계산서 번호: <strong style="font-family:monospace">${params.taxInvoiceNo}</strong>
        </p>
      </div>` : ''}

      ${params.memo ? `
      <div style="background:#fefce8;border:1px solid #fde68a;border-radius:8px;padding:14px 20px;margin-bottom:20px">
        <p style="margin:0 0 4px;font-size:12px;color:#92400e;font-weight:600">메모</p>
        <p style="margin:0;font-size:13px;color:#78350f">${params.memo}</p>
      </div>` : ''}

      <!-- 처리 안내 -->
      <div style="border-left:4px solid #059669;padding-left:16px;margin-bottom:20px">
        <p style="color:#374151;font-size:13px;margin:0 0 6px"><strong>처리 절차</strong></p>
        <ol style="color:#6b7280;font-size:13px;margin:0;padding-left:16px;line-height:1.8">
          <li>전자세금계산서 발행</li>

        </ol>
      </div>

      <p style="color:#6b7280;font-size:12px;margin-bottom:4px">요청일: ${today}${params.requestorName ? ` · 요청자: ${params.requestorName}` : ''}</p>
      <p style="color:#9ca3af;font-size:11px;border-top:1px solid #f3f4f6;padding-top:12px;margin-top:12px">
        본 메일은 사내 백오피스 시스템에서 자동 발송된 내부 처리 요청입니다.
      </p>
    </div>
  </div>`
}

export function expenseRequestHtml(params: {
  period: string
  recipientEmail: string
  totalCount: number
  unclassifiedCount: number
  message?: string
}) {
  return `
  <div style="font-family:'맑은 고딕','Malgun Gothic',Arial,sans-serif;max-width:640px;margin:0 auto;color:#111827">
    <h2 style="margin:0 0 16px;color:#1f2937">${params.period} 경비청구 요청</h2>
    <p style="font-size:14px;line-height:1.7;margin:0 0 16px">
      안녕하세요. 첨부된 경비집계표를 확인한 뒤 경비청구 처리를 요청드립니다.
    </p>
    <table style="width:100%;border-collapse:collapse;margin:16px 0;font-size:14px">
      <tr>
        <td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb;width:140px">대상 기간</td>
        <td style="padding:8px;border:1px solid #e5e7eb">${params.period}</td>
      </tr>
      <tr>
        <td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb">카드내역 건수</td>
        <td style="padding:8px;border:1px solid #e5e7eb">${params.totalCount.toLocaleString('ko-KR')}건</td>
      </tr>
      <tr>
        <td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb">미분류 건수</td>
        <td style="padding:8px;border:1px solid #e5e7eb">${params.unclassifiedCount.toLocaleString('ko-KR')}건</td>
      </tr>
    </table>
    ${params.message ? `<div style="margin:16px 0;padding:12px;background:#f9fafb;border:1px solid #e5e7eb;font-size:14px;white-space:pre-line">${params.message}</div>` : ''}
    <p style="font-size:13px;color:#6b7280;margin-top:20px">
      첨부파일에는 항목별분류, 카드사별분류, 분류별상세, 카드별상세 시트가 포함되어 있습니다.
    </p>
  </div>`
}

// 계약서 세트 처리 요청 메일 (계약서 초안 + 결재표지 + 독립성준수검토표)
export function contractSetRequestHtml(params: {
  recipientName: string
  requestorName: string
  contractNo: string
  customerName: string
  contractType: string
  amount: string
  period: string
  contractDetailLink: string
  memo?: string
}) {
  const today = new Date().toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })
  return `
  <div style="font-family:'맑은 고딕','Malgun Gothic',Arial,sans-serif;max-width:640px;margin:0 auto;padding:0">

    <!-- 헤더 -->
    <div style="background:#1e3a5f;padding:24px 32px;border-radius:8px 8px 0 0">
      <div style="color:#fff;font-size:11px;letter-spacing:1px;margin-bottom:4px">삼덕회계법인</div>
      <h1 style="color:#fff;margin:0;font-size:18px;font-weight:700">계약서 세트 처리 요청</h1>
      <p style="color:#93c5fd;margin:6px 0 0;font-size:12px">계약서 초안 · 결재표지 · 독립성준수검토표</p>
    </div>

    <!-- 본문 -->
    <div style="background:#fff;padding:28px 32px;border:1px solid #e5e7eb;border-top:none;border-radius:0 0 8px 8px">

      <p style="color:#111827;margin:0 0 16px;font-size:14px">
        ${params.recipientName} 님,<br>
        아래 계약건에 대한 서류 세트를 검토하고 처리해 주시기 바랍니다.
      </p>

      <!-- 계약 정보 -->
      <div style="background:#f0f7ff;border:1px solid #bfdbfe;border-radius:8px;padding:18px 20px;margin-bottom:20px">
        <h3 style="color:#1e40af;margin:0 0 12px;font-size:13px;font-weight:700">📋 계약 정보</h3>
        <table style="width:100%;border-collapse:collapse;font-size:13px">
          <tr>
            <td style="padding:4px 0;color:#6b7280;width:100px">계약 번호</td>
            <td style="padding:4px 0;font-weight:700;font-family:monospace;color:#111827">${params.contractNo}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;color:#6b7280">고객사</td>
            <td style="padding:4px 0;font-weight:600;color:#111827">${params.customerName}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;color:#6b7280">계약 유형</td>
            <td style="padding:4px 0;color:#374151">${params.contractType}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;color:#6b7280">계약 금액</td>
            <td style="padding:4px 0;color:#374151">${params.amount}</td>
          </tr>
          <tr>
            <td style="padding:4px 0;color:#6b7280">수행 기간</td>
            <td style="padding:4px 0;color:#374151">${params.period}</td>
          </tr>
        </table>
      </div>

      <!-- 처리 항목 -->
      <div style="background:#f9fafb;border:1px solid #e5e7eb;border-radius:8px;padding:18px 20px;margin-bottom:20px">
        <h3 style="color:#111827;margin:0 0 12px;font-size:13px;font-weight:700">📎 세트 구성</h3>
        <ol style="color:#374151;font-size:13px;margin:0;padding-left:18px;line-height:2">
          <li>계약서 초안(Word 파일 다운로드)</li>
          <li>결재표지 (출력·서명 후 제출)</li>
          <li>독립성준수검토표 (출력·서명 후 제출)</li>
        </ol>
      </div>

      ${params.memo ? `
      <div style="background:#fefce8;border:1px solid #fde68a;border-radius:8px;padding:14px 20px;margin-bottom:20px">
        <p style="margin:0 0 4px;font-size:12px;color:#92400e;font-weight:600">요청자 메모</p>
        <p style="margin:0;font-size:13px;color:#78350f">${params.memo}</p>
      </div>` : ''}

      <p style="color:#9ca3af;font-size:11px;border-top:1px solid #f3f4f6;padding-top:12px;margin-top:12px">
        요청일: ${today} · 요청자: ${params.requestorName}<br>
        본 메일은 사내 백오피스 시스템에서 자동 발송됩니다.
      </p>
    </div>
  </div>`
}

export function renewalAlertHtml(params: {
  contractNo: string
  customerName: string
  endDate: string
  daysLeft: number
  link: string
}) {
  return `
  <div style="font-family:sans-serif;max-width:600px;margin:0 auto">
    <h2 style="color:#dc2626">계약 만료 알림 (D-${params.daysLeft})</h2>
    <p>아래 계약이 <strong>${params.daysLeft}일 후</strong> 만료됩니다.</p>
    <table style="width:100%;border-collapse:collapse">
      <tr><td style="padding:8px;color:#6b7280">계약번호</td><td style="padding:8px">${params.contractNo}</td></tr>
      <tr><td style="padding:8px;color:#6b7280">고객사</td><td style="padding:8px">${params.customerName}</td></tr>
      <tr><td style="padding:8px;color:#6b7280">만료일</td><td style="padding:8px">${params.endDate}</td></tr>
    </table>
    <div style="margin:24px 0">
      <a href="${params.link}" style="background:#dc2626;color:#fff;padding:12px 24px;border-radius:6px;text-decoration:none;display:inline-block">
        계약 확인하기
      </a>
    </div>
  </div>`
}
