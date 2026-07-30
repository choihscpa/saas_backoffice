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
  isExpenseRequestRecipient: z.boolean().optional(),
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
  if (parsed.data.isExpenseRequestRecipient !== undefined) updateData.isExpenseRequestRecipient = parsed.data.isExpenseRequestRecipient
  if (parsed.data.password) updateData.passwordHash = await hash(parsed.data.password, 10)

  const updated = await db.user.update({
    where: { id: params.id },
    data: updateData,
    select: { id: true, email: true, name: true, role: true, isActive: true, isExpenseRequestRecipient: true },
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

// 사용자 비활성화 (soft delete) 또는 삭제 (hard delete)
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'ADMIN')) {
    return NextResponse.json({ error: '관리자만 사용자를 삭제할 수 있습니다' }, { status: 403 })
  }

  // 자기 자신 삭제 방지
  if (params.id === user.sub) {
    return NextResponse.json({ error: '본인 계정은 삭제할 수 없습니다' }, { status: 400 })
  }

  const target = await db.user.findFirst({ where: { id: params.id } })
  if (!target) return NextResponse.json({ error: '사용자를 찾을 수 없습니다' }, { status: 404 })

  // permanent=true 쿼리 파라미터로 완전 삭제 여부 결정
  const searchParams = new URL(req.url).searchParams
  const isPermanent = searchParams.get('permanent') === 'true'

  if (isPermanent) {
    // 완전 삭제 (DB에서 레코드 제거)
    try {
      await db.user.delete({ where: { id: params.id } })

      await writeAuditLog({
        userId: user.sub,
        action: 'DELETE',
        resourceType: 'User',
        resourceId: params.id,
        before: { email: target.email, name: target.name },
        after: { deleted: true },
      })

      return NextResponse.json({ success: true, message: '사용자가 완전히 삭제되었습니다' })
    } catch (err: unknown) {
      // FK 제약 위반 등
      const error = err instanceof Error ? err : null
      const code = typeof err === 'object' && err !== null && 'code' in err ? err.code : null
      if (code === 'P2003' || error?.message.includes('Foreign key constraint')) {
        return NextResponse.json(
          { error: '해당 사용자와 연결된 데이터(계약, 결재 등)가 있어 삭제할 수 없습니다. 비활성화를 이용해주세요.' },
          { status: 400 }
        )
      }
      return NextResponse.json({ error: '삭제 중 오류가 발생했습니다' }, { status: 500 })
    }
  } else {
    // 비활성화 (soft delete)
    await db.user.update({
      where: { id: params.id },
      data: { isActive: false },
    })

    await writeAuditLog({
      userId: user.sub,
      action: 'UPDATE',
      resourceType: 'User',
      resourceId: params.id,
      before: { isActive: true },
      after: { isActive: false },
    })

    return NextResponse.json({ success: true, message: '사용자가 비활성화되었습니다' })
  }
}
