import { getUserFromHeaders } from '@/lib/route-auth'
import { loadTravelTemplateSummary } from '@/lib/expense/travel-template'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  return NextResponse.json({ data: loadTravelTemplateSummary() })
}
