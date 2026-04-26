import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders } from '@/lib/auth'
import { renderContract, validateTemplateData } from '@/lib/contract-renderer'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const contract = await db.contract.findUnique({
    where: { id: params.id },
    include: { customer: true, template: true },
  })

  if (!contract) {
    return NextResponse.json({ error: '계약을 찾을 수 없습니다' }, { status: 404 })
  }

  if (!contract.template) {
    return NextResponse.json({ error: '템플릿이 연결되지 않았습니다' }, { status: 400 })
  }

  const templateData = (contract.templateData ?? {}) as Record<string, unknown>

  // 필수 필드 검증
  const validation = validateTemplateData(contract.contractType, templateData)
  if (!validation.ok) {
    return NextResponse.json(
      { error: '필수 항목이 누락되었습니다', missing: validation.missing },
      { status: 400 }
    )
  }

  try {
    const { buffer, fileName } = renderContract({
      type: contract.contractType,
      data: templateData as Record<string, string | number>,
    })

    await writeAuditLog({
      userId: user.sub,
      action: 'EXPORT',
      resourceType: 'Contract',
      resourceId: contract.id,
      changes: { fileName, format: 'docx' },
    })

    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    console.error('[contract.download]', err)
    return NextResponse.json(
      { error: '계약서 생성 중 오류가 발생했습니다' },
      { status: 500 }
    )
  }
}
