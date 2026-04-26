import { NextResponse } from 'next/server'
import { clearSessionCookie, getCurrentUser } from '@/lib/auth'
import { writeAuditLog } from '@/lib/audit'

export async function POST() {
  const user = await getCurrentUser()
  if (user) {
    await writeAuditLog({ userId: user.sub, action: 'LOGOUT', resourceType: 'User', resourceId: user.sub })
  }
  clearSessionCookie()
  return NextResponse.json({ ok: true })
}
