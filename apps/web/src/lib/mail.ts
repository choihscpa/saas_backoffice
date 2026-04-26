// 이메일 발송 추상화
// 로컬: Mailhog(SMTP) | 운영(무료): Resend | 800명 전환: AWS SES
// MAIL_PROVIDER 환경 변수로 전환

type MailOptions = {
  to: string | string[]
  subject: string
  html: string
  from?: string
}

type MailResult = { id?: string; error?: string }

const DEFAULT_FROM = process.env.MAIL_FROM ?? 'noreply@saas-backoffice.dev'

async function sendViaResend(opts: MailOptions): Promise<MailResult> {
  const { Resend } = await import('resend')
  const resend = new Resend(process.env.RESEND_API_KEY)
  const { data, error } = await resend.emails.send({
    from: opts.from ?? DEFAULT_FROM,
    to: Array.isArray(opts.to) ? opts.to : [opts.to],
    subject: opts.subject,
    html: opts.html,
  })
  return error ? { error: error.message } : { id: data?.id }
}

async function sendViaSmtp(opts: MailOptions): Promise<MailResult> {
  const nodemailer = await import('nodemailer')
  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST ?? 'localhost',
    port: Number(process.env.SMTP_PORT ?? 1025),
    secure: false,
    auth: process.env.SMTP_USER
      ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS }
      : undefined,
  })
  const info = await transporter.sendMail({
    from: opts.from ?? DEFAULT_FROM,
    to: Array.isArray(opts.to) ? opts.to.join(', ') : opts.to,
    subject: opts.subject,
    html: opts.html,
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
