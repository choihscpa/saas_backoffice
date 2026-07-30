import { getUserFromHeaders } from '@/lib/route-auth'
import { buildPersonalLedgerWorkbook, personalLedgerFileName } from '@/lib/expense/personal-ledger-export'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const period = searchParams.get('period') ?? ''
  if (!/^\d{4}-\d{2}$/.test(period)) {
    return NextResponse.json({ error: '기간 형식은 YYYY-MM입니다' }, { status: 400 })
  }

  const buffer = await buildPersonalLedgerWorkbook(period)
  const fileName = encodeURIComponent(personalLedgerFileName(period))
  const body = new Blob([new Uint8Array(buffer)], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  })
  return new NextResponse(body, {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${fileName}`,
    },
  })
}
