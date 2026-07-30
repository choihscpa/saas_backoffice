// PDF 생성 유틸
// 로컬: puppeteer (full) | Vercel/Lambda: puppeteer-core + @sparticuz/chromium
// Vercel 배포 시 package.json에 puppeteer-core, @sparticuz/chromium 추가 필요

async function getBrowser() {
  if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
    const chromium = (await import('@sparticuz/chromium' as string)).default
    const puppeteer = await import('puppeteer-core' as string) as typeof import('puppeteer-core')
    return puppeteer.launch({
      args: [
        ...chromium.args,
        '--disable-gpu',
        '--disable-software-rasterizer',
        '--disable-extensions',
        '--disable-background-networking',
        '--disable-default-apps',
        '--disable-sync',
        '--no-first-run',
        '--single-process',
      ],
      executablePath: await chromium.executablePath(),
      headless: chromium.headless,
    })
  }
  const puppeteer = await import('puppeteer')
  return puppeteer.launch({
    headless: true,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--disable-software-rasterizer',
      '--disable-extensions',
      '--disable-background-networking',
      '--disable-default-apps',
      '--disable-sync',
      '--no-first-run',
    ],
  })
}

type PdfOptions = {
  format?: 'A4' | 'Letter'
  landscape?: boolean
  margin?: { top: string; right: string; bottom: string; left: string }
  preferCSSPageSize?: boolean
}

export async function generatePdf(html: string, opts?: PdfOptions): Promise<Buffer> {
  const browser = await getBrowser()
  try {
    const page = await browser.newPage()
    // domcontentloaded는 networkidle0보다 훨씬 빠름
    await page.setContent(html, { waitUntil: 'domcontentloaded' })
    // 한글 폰트 로딩 대기 (timeout 설정으로 무한 대기 방지)
    await Promise.race([
      page.evaluateHandle('document.fonts.ready'),
      new Promise(resolve => setTimeout(resolve, 500)) // 최대 500ms 대기
    ])
    const pdf = await page.pdf({
      format: opts?.format ?? 'A4',
      landscape: opts?.landscape ?? false,
      margin: opts?.margin ?? { top: '20mm', right: '20mm', bottom: '20mm', left: '20mm' },
      printBackground: true,
      preferCSSPageSize: opts?.preferCSSPageSize ?? false,
    })
    return Buffer.from(pdf)
  } finally {
    await browser.close()
  }
}
