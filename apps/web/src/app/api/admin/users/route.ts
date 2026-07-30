import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { hash } from 'bcryptjs'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const CreateSchema = z.object({
  email: z.string().email('올바른 이메일 형식이 아닙니다'),
  name: z.string().min(2, '이름은 2자 이상이어야 합니다'),
  password: z.string().min(8, '비밀번호는 8자 이상이어야 합니다'),
  role: z.enum(['ADMIN', 'MANAGER', 'MEMBER', 'VIEWER']),
  departmentId: z.number().int().nullable().optional(),
})

// 사용자 목록 조회
export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const page = Math.max(1, Number(searchParams.get('page') ?? 1))
  const limit = 20
  const search = searchParams.get('search') ?? ''
  const role = searchParams.get('role') ?? ''
  const departmentId = searchParams.get('departmentId')

  const where = {
    ...(search && {
      OR: [
        { name: { contains: search, mode: 'insensitive' as const } },
        { email: { contains: search, mode: 'insensitive' as const } },
      ],
    }),
    ...(role && { role: role as 'ADMIN' | 'MANAGER' | 'MEMBER' | 'VIEWER' }),
    ...(departmentId && { departmentId: Number(departmentId) }),
  }

  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      select: {
        id: true,
        email: true,
        name: true,
        role: true,
        isActive: true,
        isExpenseRequestRecipient: true,
        lastLoginAt: true,
        createdAt: true,
        department: { select: { id: true, name: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    }),
  ])

  return NextResponse.json({
    data: users,
    meta: { total, page, totalPages: Math.ceil(total / limit) },
  })
}

// 사용자 생성
export async function POST(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'ADMIN')) {
    return NextResponse.json({ error: '관리자만 사용자를 생성할 수 있습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = CreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const { email, name, password, role, departmentId } = parsed.data

  const existing = await db.user.findUnique({ where: { email } })
  if (existing) {
    return NextResponse.json({ error: '이미 사용 중인 이메일입니다' }, { status: 409 })
  }

  const passwordHash = await hash(password, 10)
  const newUser = await db.user.create({
    data: {
      email,
      name,
      passwordHash,
      role,
      departmentId: departmentId ?? null,
    },
    select: { id: true, email: true, name: true, role: true, isExpenseRequestRecipient: true, createdAt: true },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'User',
    resourceId: newUser.id,
    after: { email: newUser.email, name: newUser.name, role: newUser.role },
  })

  return NextResponse.json({ data: newUser }, { status: 201 })
}
