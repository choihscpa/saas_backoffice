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

// 부서 비활성화 (soft delete) 또는 삭제 (hard delete)
export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'ADMIN')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const target = await db.department.findFirst({
    where: { id: Number(params.id) },
    include: { _count: { select: { users: true } } },
  })
  if (!target) return NextResponse.json({ error: '부서를 찾을 수 없습니다' }, { status: 404 })

  // permanent=true 쿼리 파라미터로 완전 삭제 여부 결정
  const searchParams = new URL(req.url).searchParams
  const isPermanent = searchParams.get('permanent') === 'true'

  if (isPermanent) {
    // 소속 사용자가 있으면 삭제 불가
    if (target._count.users > 0) {
      return NextResponse.json(
        { error: `해당 부서에 ${target._count.users}명의 사용자가 소속되어 있어 삭제할 수 없습니다. 비활성화를 이용해주세요.` },
        { status: 400 }
      )
    }

    // 완전 삭제 (DB에서 레코드 제거)
    try {
      await db.department.delete({ where: { id: Number(params.id) } })

      await writeAuditLog({
        userId: user.sub,
        action: 'DELETE',
        resourceType: 'Department',
        resourceId: params.id,
        before: { name: target.name, code: target.code },
        after: { deleted: true },
      })

      return NextResponse.json({ success: true, message: '부서가 완전히 삭제되었습니다' })
    } catch (err: any) {
      console.error('[department.delete]', err)
      return NextResponse.json({ error: '삭제 중 오류가 발생했습니다' }, { status: 500 })
    }
  } else {
    // 비활성화 (soft delete)
    await db.department.update({
      where: { id: Number(params.id) },
      data: { isActive: false },
    })

    await writeAuditLog({
      userId: user.sub,
      action: 'UPDATE',
      resourceType: 'Department',
      resourceId: params.id,
      before: { isActive: true },
      after: { isActive: false },
    })

    return NextResponse.json({ success: true, message: '부서가 비활성화되었습니다' })
  }
}
