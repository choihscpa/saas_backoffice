// 계약 템플릿 메타데이터 조회 — UI 폼 자동 생성용
import { getUserFromHeaders } from '@/lib/auth'
import { TEMPLATES, getActiveTemplates } from '@/lib/contract-templates'
import { db } from '@/lib/db'
import { ContractType } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(req.url)
  const type = searchParams.get('type') as ContractType | null

  // 단일 타입 조회 — UI 폼 렌더링에 사용
  if (type) {
    const meta = TEMPLATES[type]
    if (!meta || !meta.fileName) {
      return NextResponse.json({ error: '존재하지 않는 템플릿 유형입니다' }, { status: 404 })
    }
    const dbTemplate = await db.contractTemplate.findFirst({
      where: { type, isActive: true },
      select: { id: true },
    })
    return NextResponse.json({
      data: {
        ...meta,
        templateId: dbTemplate?.id ?? null,
      },
    })
  }

  // 전체 활성 템플릿 목록
  const active = getActiveTemplates()
  const dbTemplates = await db.contractTemplate.findMany({
    where: { isActive: true },
    select: { id: true, type: true, name: true, version: true },
  })

  const merged = active.map((meta) => {
    const db = dbTemplates.find((t) => t.type === meta.type)
    return {
      type: meta.type,
      name: meta.name,
      version: meta.version,
      fieldCount: meta.fields.length,
      templateId: db?.id ?? null,
    }
  })

  return NextResponse.json({ data: merged })
}
