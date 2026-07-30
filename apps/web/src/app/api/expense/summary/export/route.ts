import { buildExpenseSummaryWorkbook, expenseSummaryFileName } from '@/lib/expense/summary-export'
import { getUserFromHeaders } from '@/lib/route-auth'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const period = searchParams.get('period') ?? ''
  if (!/^\d{4}-\d{2}$/.test(period)) {
    return NextResponse.json({ error: '기간 형식은 YYYY-MM입니다' }, { status: 400 })
  }

  const buffer = await buildExpenseSummaryWorkbook(period)
  const fileName = expenseSummaryFileName(period)

  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      'Cache-Control': 'no-store',
    },
  })
}
