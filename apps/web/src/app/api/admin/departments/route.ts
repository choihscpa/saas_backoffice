import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const CreateSchema = z.object({
  name: z.string().min(1, '부서명을 입력하세요'),
  code: z.string().min(1, '부서 코드를 입력하세요').max(10, '부서 코드는 10자 이내').toUpperCase(),
})

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const departments = await db.department.findMany({
    orderBy: { name: 'asc' },
    include: { _count: { select: { users: { where: { isActive: true } } } } },
  })

  return NextResponse.json({ data: departments })
}

export async function POST(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'ADMIN')) {
    return NextResponse.json({ error: '관리자만 부서를 생성할 수 있습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = CreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const existing = await db.department.findUnique({ where: { code: parsed.data.code } })
  if (existing) {
    return NextResponse.json({ error: '이미 사용 중인 부서 코드입니다' }, { status: 409 })
  }

  const dept = await db.department.create({ data: parsed.data })

  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'Department',
    resourceId: String(dept.id),
    after: { name: dept.name, code: dept.code },
  })

  return NextResponse.json({ data: dept }, { status: 201 })
}
