import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { db } from '@/lib/db'
import { getPresignedUrl, getPublicUrl, uploadFile } from '@/lib/storage'
import { NextRequest, NextResponse } from 'next/server'

const MAX_FILE_SIZE = 30 * 1024 * 1024
const BUCKET = 'saas-contracts'

type Params = { params: { id: string } }

function sanitizeFileName(fileName: string) {
  return fileName.replace(/[^a-zA-Z0-9가-힣._-]/g, '_')
}

function keyFromPublicUrl(url: string) {
  const marker = `/${BUCKET}/`
  const index = url.indexOf(marker)
  if (index === -1) return null
  return decodeURIComponent(url.slice(index + marker.length))
}

export async function GET(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const contract = await db.contract.findUnique({
    where: { id: params.id },
    select: { signedPdfUrl: true },
  })
  if (!contract?.signedPdfUrl) {
    return NextResponse.json({ error: '업로드된 계약서 날인본이 없습니다' }, { status: 404 })
  }

  const key = keyFromPublicUrl(contract.signedPdfUrl)
  if (!key) return NextResponse.redirect(contract.signedPdfUrl)

  const url = await getPresignedUrl(BUCKET, key)
  return NextResponse.redirect(url)
}

export async function POST(req: NextRequest, { params }: Params) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const contract = await db.contract.findUnique({
    where: { id: params.id },
    select: { id: true, contractNo: true },
  })
  if (!contract) return NextResponse.json({ error: '계약을 찾을 수 없습니다' }, { status: 404 })

  const formData = await req.formData()
  const file = formData.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: '파일이 제공되지 않았습니다' }, { status: 400 })
  }
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: '파일 크기는 30MB 이하이어야 합니다' }, { status: 400 })
  }
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
    return NextResponse.json({ error: 'PDF 파일만 업로드할 수 있습니다' }, { status: 400 })
  }

  const originalName = sanitizeFileName(file.name)
  const buffer = Buffer.from(await file.arrayBuffer())
  const key = await uploadFile(BUCKET, buffer, originalName, 'application/pdf', 'signed-contracts')
  const url = getPublicUrl(BUCKET, key)
  const signedAt = new Date()

  const updated = await db.contract.update({
    where: { id: params.id },
    data: {
      signedPdfUrl: url,
      signedAt,
      signMethod: 'SEAL',
      status: 'ACTIVE',
    },
    select: {
      id: true,
      signedPdfUrl: true,
      signedAt: true,
      signMethod: true,
      status: true,
    },
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'UPDATE',
    resourceType: 'Contract',
    resourceId: contract.id,
    changes: {
      type: 'SIGNED_PDF_UPLOAD',
      fileName: originalName,
      fileSize: file.size,
      storageKey: key,
    },
  })

  return NextResponse.json({ data: updated })
}
