import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { hash } from 'bcryptjs'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const UpdateSchema = z.object({
  name: z.string().min(2).optional(),
  role: z.enum(['ADMIN', 'MANAGER', 'MEMBER', 'VIEWER']).optional(),
  departmentId: z.number().int().nullable().optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).optional(),
})

// 사용자 수정
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'ADMIN')) {
    return NextResponse.json({ error: '관리자만 사용자를 수정할 수 있습니다' }, { status: 403 })
  }

  const target = await db.user.findFirst({ where: { id: params.id } })
  if (!target) return NextResponse.json({ error: '사용자를 찾을 수 없습니다' }, { status: 404 })

  const body = await req.json().catch(() => null)
  const parsed = UpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const updateData: Record<string, unknown> = {}
  if (parsed.data.name !== undefined) updateData.name = parsed.data.name
  if (parsed.data.role !== undefined) updateData.role = parsed.data.role
  if (parsed.data.departmentId !== undefined) updateData.departmentId = parsed.data.departmentId
  if (parsed.data.isActive !== undefined) updateData.isActive = parsed.data.isActive
  if (parsed.data.password) updateData.passwordHash = await hash(parsed.data.password, 10)

  const updated = await db.user.update({
    where: { id: params.id },
    data: updateData,
    select: { id: true, email: true, name: true, role: true, isActive: true },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'User',
    resourceId: params.id,
    before: { name: target.name, role: target.role, isActive: target.isActive },
    after: updateData,
  })

  return NextResponse.json({ data: updated })
}

// 사용자 비활성화 (soft delete)
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'ADMIN')) {
    return NextResponse.json({ error: '관리자만 사용자를 비활성화할 수 있습니다' }, { status: 403 })
  }

  // 자기 자신 비활성화 방지
  if (params.id === user.sub) {
    return NextResponse.json({ error: '본인 계정은 비활성화할 수 없습니다' }, { status: 400 })
  }

  const target = await db.user.findFirst({ where: { id: params.id } })
  if (!target) return NextResponse.json({ error: '사용자를 찾을 수 없습니다' }, { status: 404 })

  await db.user.update({
    where: { id: params.id },
    data: { isActive: false },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'DELETE',
    resourceType: 'User',
    resourceId: params.id,
    before: { isActive: true },
    after: { isActive: false },
  })

  return NextResponse.json({ success: true })
}
