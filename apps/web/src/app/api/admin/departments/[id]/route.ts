import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const UpdateSchema = z.object({
  name: z.string().min(1).optional(),
  isActive: z.boolean().optional(),
})

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'ADMIN')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const target = await db.department.findFirst({ where: { id: Number(params.id) } })
  if (!target) return NextResponse.json({ error: '부서를 찾을 수 없습니다' }, { status: 404 })

  const body = await req.json().catch(() => null)
  const parsed = UpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const updated = await db.department.update({
    where: { id: Number(params.id) },
    data: parsed.data,
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'Department',
    resourceId: params.id,
    before: { name: target.name, isActive: target.isActive },
    after: parsed.data,
  })

  return NextResponse.json({ data: updated })
}
