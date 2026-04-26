import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const UpdateSchema = z.object({
  name: z.string().min(1).optional(),
  representative: z.string().min(1).optional(),
  businessType: z.string().optional(),
  businessItem: z.string().optional(),
  contactName: z.string().min(1).optional(),
  contactEmail: z.string().email().optional(),
  contactPhone: z.string().min(1).optional(),
  address: z.string().optional(),
  website: z.string().url().optional().or(z.literal('')),
  memo: z.string().optional(),
  isActive: z.boolean().optional(),
})

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const customer = await db.customer.findFirst({
    where: { id: params.id },
    include: { _count: { select: { contracts: true, proposals: true } } },
  })
  if (!customer) return NextResponse.json({ error: '고객사를 찾을 수 없습니다' }, { status: 404 })

  return NextResponse.json({ data: customer })
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const target = await db.customer.findFirst({ where: { id: params.id } })
  if (!target) return NextResponse.json({ error: '고객사를 찾을 수 없습니다' }, { status: 404 })

  const body = await req.json().catch(() => null)
  const parsed = UpdateSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const updated = await db.customer.update({
    where: { id: params.id },
    data: parsed.data,
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'Customer',
    resourceId: params.id,
    before: { name: target.name },
    after: parsed.data,
  })

  return NextResponse.json({ data: updated })
}
