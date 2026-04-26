import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const CreateSchema = z.object({
  code: z.string().min(1, '상품 코드를 입력하세요').max(20).toUpperCase(),
  name: z.string().min(1, '상품명을 입력하세요'),
  unit: z.enum(['USER', 'COUNT', 'MONTH'], { errorMap: () => ({ message: '단위를 선택하세요' }) }),
  basePrice: z.number().min(0, '단가는 0 이상이어야 합니다'),
})

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const search = searchParams.get('search') ?? ''
  const isActive = searchParams.get('isActive')

  const products = await db.product.findMany({
    where: {
      ...(search && {
        OR: [
          { name: { contains: search, mode: 'insensitive' } },
          { code: { contains: search, mode: 'insensitive' } },
        ],
      }),
      ...(isActive !== null && isActive !== '' && { isActive: isActive === 'true' }),
    },
    orderBy: { code: 'asc' },
  })

  return NextResponse.json({ data: products })
}

export async function POST(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '매니저 이상만 상품을 등록할 수 있습니다' }, { status: 403 })
  }

  const body = await req.json().catch(() => null)
  const parsed = CreateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const existing = await db.product.findUnique({ where: { code: parsed.data.code } })
  if (existing) {
    return NextResponse.json({ error: '이미 사용 중인 상품 코드입니다' }, { status: 409 })
  }

  const product = await db.product.create({ data: parsed.data })

  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'Product',
    resourceId: product.id,
    after: { code: product.code, name: product.name },
  })

  return NextResponse.json({ data: product }, { status: 201 })
}
