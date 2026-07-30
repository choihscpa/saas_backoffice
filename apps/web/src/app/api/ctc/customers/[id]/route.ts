import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const UpdateSchema = z.object({
  ownershipType: z.enum(['OWN', 'OTHER_ACCOUNTANT']).optional(),
  name: z.string().min(1).optional(),
  bizRegNo: z.string().optional().nullable().or(z.literal('')),
  representative: z.string().optional().nullable(),
  businessType: z.string().optional(),
  businessItem: z.string().optional(),
  externalAccountantName: z.string().optional().nullable(),
  contactName: z.string().optional().nullable(),
  contactTitle: z.string().optional(),
  contactEmail: z.string().email().optional().nullable().or(z.literal('')),
  contactPhone: z.string().optional().nullable(),
  taxInvoiceContact: z.string().optional(),
  taxInvoiceEmail: z.string().email().optional().or(z.literal('')),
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
    include: { _count: { select: { contracts: true } } },
  })
  if (!customer) return NextResponse.json({ error: '고객사를 찾을 수 없습니다' }, { status: 404 })

  return NextResponse.json({ data: customer })
}

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const target = await db.customer.findFirst({
    where: { id: params.id },
    include: { _count: { select: { contracts: true } } },
  })
  if (!target) return NextResponse.json({ error: '고객사를 찾을 수 없습니다' }, { status: 404 })

  if (target._count.contracts > 0) {
    return NextResponse.json(
      { error: `연결된 계약 ${target._count.contracts}건이 있어 삭제할 수 없습니다. 비활성화를 사용해주세요.` },
      { status: 409 },
    )
  }

  await db.customer.delete({ where: { id: params.id } })

  await writeAuditLog({
    userId: user.sub,
    action: 'DELETE',
    resourceType: 'Customer',
    resourceId: params.id,
    before: { name: target.name },
  })

  return NextResponse.json({ data: { ok: true } })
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

  try {
    const nextOwnershipType = parsed.data.ownershipType ?? target.ownershipType
    if (nextOwnershipType === 'OTHER_ACCOUNTANT' && !parsed.data.externalAccountantName && !target.externalAccountantName) {
      return NextResponse.json({ error: { fieldErrors: { externalAccountantName: ['담당회계사를 입력하세요'] } } }, { status: 400 })
    }
    if (parsed.data.bizRegNo && parsed.data.bizRegNo !== target.bizRegNo) {
      const existing = await db.customer.findUnique({ where: { bizRegNo: parsed.data.bizRegNo } })
      if (existing) return NextResponse.json({ error: '이미 등록된 사업자번호입니다' }, { status: 409 })
    }

    const updateData = {
      ...parsed.data,
      ...(parsed.data.bizRegNo !== undefined && { bizRegNo: parsed.data.bizRegNo || null }),
      ...(parsed.data.representative !== undefined && { representative: parsed.data.representative || null }),
      ...(parsed.data.externalAccountantName !== undefined && { externalAccountantName: parsed.data.externalAccountantName || null }),
      ...(parsed.data.contactName !== undefined && { contactName: parsed.data.contactName || null }),
      ...(parsed.data.contactEmail !== undefined && { contactEmail: parsed.data.contactEmail || null }),
      ...(parsed.data.contactPhone !== undefined && { contactPhone: parsed.data.contactPhone || null }),
      ...(parsed.data.taxInvoiceEmail !== undefined && { taxInvoiceEmail: parsed.data.taxInvoiceEmail || null }),
      ...(parsed.data.website !== undefined && { website: parsed.data.website || null }),
    }

    const updated = await db.customer.update({
      where: { id: params.id },
      data: updateData,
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
  } catch (err) {
    console.error('[customers.PATCH]', err)
    return NextResponse.json({ error: '저장 중 오류가 발생했습니다' }, { status: 500 })
  }
}
