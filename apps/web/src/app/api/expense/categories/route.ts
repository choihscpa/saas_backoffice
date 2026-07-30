import { getUserFromHeaders } from '@/lib/route-auth'
import { getExpenseCategorySettings } from '@/lib/expense/category-settings'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const activeOnly = req.nextUrl.searchParams.get('activeOnly') !== 'false'
  const categories = await getExpenseCategorySettings({ activeOnly })

  return NextResponse.json({ data: categories })
}
