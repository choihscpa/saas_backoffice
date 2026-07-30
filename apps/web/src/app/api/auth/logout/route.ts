import { NextResponse } from 'next/server'
import { getCurrentUser } from '@/lib/auth'
import { writeAuditLog } from '@/lib/audit'

export async function POST() {
  const user = await getCurrentUser()
  if (user) {
    await writeAuditLog({ userId: user.sub, action: 'LOGOUT', resourceType: 'User', resourceId: user.sub })
  }
  const response = NextResponse.json({ ok: true })
  response.cookies.delete('session')
  return response
}
