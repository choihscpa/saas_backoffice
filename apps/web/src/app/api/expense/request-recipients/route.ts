import { db } from '@/lib/db'
import { getUserFromHeaders } from '@/lib/route-auth'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const recipients = await db.user.findMany({
    where: {
      isActive: true,
      isExpenseRequestRecipient: true,
    },
    select: {
      id: true,
      name: true,
      email: true,
      department: { select: { name: true } },
    },
    orderBy: [{ name: 'asc' }, { email: 'asc' }],
  })

  return NextResponse.json({ data: recipients })
}
