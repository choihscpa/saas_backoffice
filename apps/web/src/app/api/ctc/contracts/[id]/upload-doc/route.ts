import { getUserFromHeaders } from '@/lib/auth'
import { writeAuditLog } from '@/lib/audit'
import { db } from '@/lib/db'
import { uploadFile, getPublicUrl } from '@/lib/storage'
import { NextRequest, NextResponse } from 'next/server'

const MAX_FILE_SIZE = 20 * 1024 * 1024 // 20MB

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { id } = await params

  const contract = await db.contract.findFirst({
    where: { id },
    select: { id: true, contractNo: true },
  })
  if (!contract) return NextResponse.json({ error: '계약을 찾을 수 없습니다' }, { status: 404 })

  try {
    const formData = await req.formData()
    const file = formData.get('file') as File | null

    if (!file) {
      return NextResponse.json({ error: '파일이 제공되지 않았습니다' }, { status: 400 })
    }

    // 파일 크기 검증
    if (file.size > MAX_FILE_SIZE) {
      return NextResponse.json(
        { error: '파일 크기는 20MB 이하이어야 합니다' },
        { status: 400 }
      )
    }

    // MIME 타입 검증
    const lowerName = file.name.toLowerCase()
    const allowedMimeTypes = [
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/msword',
      'application/pdf',
    ]
    const allowedExtensions = ['.docx', '.doc', '.pdf']
    const hasAllowedExtension = allowedExtensions.some((extension) => lowerName.endsWith(extension))
    if (!allowedMimeTypes.includes(file.type) && !hasAllowedExtension) {
      return NextResponse.json(
        { error: 'Word/PDF 문서(.docx, .doc, .pdf)만 업로드 가능합니다' },
        { status: 400 }
      )
    }

    // 파일명 검증 (디렉터리 트래버설 방지)
    const originalName = file.name.replace(/[^a-zA-Z0-9가-힣._-]/g, '_')

    // 파일 읽기
    const arrayBuffer = await file.arrayBuffer()
    const buffer = Buffer.from(arrayBuffer)

    // S3/MinIO 업로드
    const contentType = file.type || (lowerName.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream')
    const key = await uploadFile('saas-contracts', buffer, originalName, contentType, 'uploaded-docs')
    const url = getPublicUrl('saas-contracts', key)

    // DB 업데이트
    const updated = await db.contract.update({
      where: { id },
      data: {
        uploadedDocUrl: url,
        uploadedDocName: originalName,
        uploadedDocAt: new Date(),
      },
      select: {
        id: true,
        uploadedDocUrl: true,
        uploadedDocName: true,
        uploadedDocAt: true,
      },
    })

    // 감사 로그
    await writeAuditLog({
      userId: user.sub,
      action: 'UPDATE',
      resourceType: 'Contract',
      resourceId: contract.id,
      changes: {
        fileName: originalName,
        fileSize: file.size,
        storageKey: key,
        uploadedDocAt: new Date().toISOString(),
      },
    })

    return NextResponse.json({ data: updated })
  } catch (err) {
    console.error('[contract.upload-doc]', err)
    return NextResponse.json(
      { error: '파일 업로드 중 오류가 발생했습니다' },
      { status: 500 }
    )
  }
}
