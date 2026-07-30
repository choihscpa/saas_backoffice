import { getUserFromHeaders } from '@/lib/auth'
import { NextRequest, NextResponse } from 'next/server'

// 회사 공통 설정 조회 (env 기반 — DB 없이 읽기 전용)
export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  return NextResponse.json({
    data: {
      taxHandlerName: process.env.TAX_HANDLER_NAME ?? '',
      taxHandlerEmail: process.env.TAX_HANDLER_EMAIL ?? '',
      companyName: process.env.COMPANY_NAME ?? '',
    },
  })
}
