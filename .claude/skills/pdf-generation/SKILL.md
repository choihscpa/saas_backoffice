---
name: pdf-generation
description: 계약서·청구서·지출결의서·리포트 PDF 자동 생성. Vercel 환경에서는 @sparticuz/chromium + puppeteer-core 조합으로, 로컬에서는 일반 puppeteer로 동작. 템플릿 변수 바인딩, 회사 로고·인감 삽입, S3 호환 스토리지 자동 업로드까지 일괄 처리. PDF 생성이 필요한 모든 기능에 사용.
---

# PDF 생성 스킬

이 프로젝트는 계약서·청구서·결의서·리포트를 모두 PDF로 출력해야 한다. 한국 기업 환경 기준으로 인감·직인·로고가 포함된 PDF를 생성한다.

## 환경별 동작

| 환경 | 라이브러리 | 이유 |
|------|-----------|------|
| 로컬 (Mac/Windows) | `puppeteer` (full) | Chromium 자동 다운로드 |
| Vercel | `puppeteer-core` + `@sparticuz/chromium` | 서버리스 50MB 제한 대응 |
| AWS ECS (확장) | `puppeteer` (full) | Docker 이미지에 Chromium 포함 |

`lib/pdf.ts`에서 환경 변수로 자동 분기한다.

## `lib/pdf.ts` 표준 구조

```ts
import { uploadFile, type StorageBucket } from './storage'

async function getBrowser() {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const chromium = (await import('@sparticuz/chromium')).default
    const puppeteer = await import('puppeteer-core')
    return puppeteer.launch({
      args: chromium.args,
      executablePath: await chromium.executablePath(),
      headless: chromium.headless,
    })
  }
  const puppeteer = await import('puppeteer')
  return puppeteer.launch({ headless: true })
}

export async function generatePdf(html: string, opts?: {
  format?: 'A4' | 'Letter'
  landscape?: boolean
  margin?: { top: string; right: string; bottom: string; left: string }
}): Promise<Buffer> {
  const browser = await getBrowser()
  try {
    const page = await browser.newPage()
    await page.setContent(html, { waitUntil: 'networkidle0' })
    const pdf = await page.pdf({
      format: opts?.format ?? 'A4',
      landscape: opts?.landscape ?? false,
      margin: opts?.margin ?? { top: '20mm', right: '20mm', bottom: '20mm', left: '20mm' },
      printBackground: true,
    })
    return Buffer.from(pdf)
  } finally {
    await browser.close()
  }
}

export async function generateAndUpload(
  html: string,
  bucket: StorageBucket,
  fileName: string,
  prefix: string,
): Promise<{ key: string; url: string }> {
  const pdf = await generatePdf(html)
  const key = await uploadFile(bucket, pdf, fileName, 'application/pdf', prefix)
  return { key, url: `/api/files/${bucket}/${encodeURIComponent(key)}` }
}
```

## 템플릿 변수 바인딩

계약서 템플릿은 `ContractTemplate.content`에 Markdown/HTML로 저장된다. `{{변수명}}` 형식으로 변수를 표시.

```ts
// lib/pdf-templates.ts
export function bindVariables(template: string, vars: Record<string, string | number>): string {
  return template.replace(/\{\{(\w+)\}\}/g, (_, key) => {
    const value = vars[key]
    if (value === undefined) {
      console.warn(`[pdf] 템플릿 변수 누락: ${key}`)
      return `{{${key}}}`
    }
    return escapeHtml(String(value))
  })
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
}
```

## 한국 비즈니스 PDF 표준

### 페이지 설정
- A4 세로 (계약서, 청구서)
- A4 가로 (리포트, 표 위주)
- 여백: 상하좌우 20mm
- 폰트: Noto Sans KR (CDN 또는 임베드)

### 필수 요소
| 요소 | 위치 | 비고 |
|------|------|------|
| 회사 로고 | 상단 좌측 | `system_settings.company_logo` |
| 문서 번호 | 상단 우측 | 자동 채번 |
| 발행일 | 본문 상단 | YYYY년 MM월 DD일 |
| 인감 이미지 | 서명란 | `system_settings.company_seal` |
| 페이지 번호 | 하단 중앙 | 1/N 형식 |

### 인감 처리 원칙
- 인감 이미지는 운영 환경에서 별도 보안 폴더 (`/saas-contracts/seals/`)
- ADMIN만 업로드 권한
- 미서명 PDF에는 인감 미삽입 — 서명 완료 후에만 합성

## 표준 HTML 템플릿 구조

```html
<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8">
  <title>{{document_title}}</title>
  <link href="https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700&display=swap" rel="stylesheet">
  <style>
    * { font-family: 'Noto Sans KR', sans-serif; box-sizing: border-box; }
    body { margin: 0; padding: 0; color: #111; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #000; padding-bottom: 12px; margin-bottom: 24px; }
    .header img { height: 40px; }
    .doc-no { font-size: 12px; color: #666; }
    h1 { text-align: center; font-size: 24px; margin: 32px 0; }
    .meta-table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    .meta-table td { padding: 8px; border: 1px solid #ddd; }
    .meta-table td:first-child { background: #f9f9f9; width: 30%; font-weight: 500; }
    article { line-height: 1.8; font-size: 14px; }
    article h2 { font-size: 16px; margin-top: 24px; border-left: 4px solid #1e40af; padding-left: 8px; }
    .signature-area { display: flex; justify-content: space-around; margin-top: 64px; }
    .signature-box { text-align: center; min-width: 200px; }
    .signature-box .seal { height: 80px; margin: 16px 0; }
    .footer { position: fixed; bottom: 10mm; width: 100%; text-align: center; font-size: 10px; color: #999; }
  </style>
</head>
<body>
  <div class="header">
    <img src="{{company_logo_url}}" alt="logo">
    <div class="doc-no">{{document_no}}</div>
  </div>
  <h1>{{document_title}}</h1>
  <!-- ... 본문 ... -->
</body>
</html>
```

## 사용 예시 — 계약서 PDF

```ts
import { generateAndUpload } from '@/lib/pdf'
import { bindVariables } from '@/lib/pdf-templates'

async function generateContractPdf(contractId: string) {
  const contract = await db.contract.findUnique({
    where: { id: contractId },
    include: { customer: true, template: true, createdBy: true },
  })

  const html = bindVariables(contract.template.content, {
    공급자명: '(주)우리회사',
    고객명: contract.customer.name,
    계약시작일: formatKoreanDate(contract.startDate),
    계약종료일: formatKoreanDate(contract.endDate),
    금액: formatCurrency(contract.amount),
    청구주기: contract.billingCycle,
    document_no: contract.contractNo,
    document_title: '서비스 이용 계약서',
    company_logo_url: process.env.COMPANY_LOGO_URL,
  })

  const { key, url } = await generateAndUpload(
    html,
    'saas-contracts',
    `${contract.contractNo}.pdf`,
    'contracts',
  )

  await db.contract.update({
    where: { id: contractId },
    data: { pdfUrl: key },
  })

  return url
}
```

## 주의사항

- Vercel 함수 timeout: Hobby 10초, Pro 60초 — 대용량 PDF는 백그라운드 작업으로
- 한글 폰트 임베드 시 PDF 크기 증가 — 운영에서는 CDN 사용
- 인감 이미지는 PNG (투명 배경) 사용
- PDF 보안 (암호화): 필요 시 `pdf-lib` 후처리
- 폰트 로딩 지연: `await page.evaluateHandle('document.fonts.ready')` 추가
