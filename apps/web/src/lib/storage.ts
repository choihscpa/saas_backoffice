// S3 호환 스토리지 추상화
// 로컬: MinIO | 운영(무료): Cloudflare R2 | 800명 전환: AWS S3
// STORAGE_ENDPOINT 환경 변수만 바꾸면 전환됨

import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  DeleteObjectCommand,
} from '@aws-sdk/client-s3'
import { getSignedUrl } from '@aws-sdk/s3-request-presigner'
import path from 'path'
import crypto from 'crypto'

function createS3Client() {
  return new S3Client({
    region: process.env.STORAGE_REGION ?? 'auto',
    endpoint: process.env.STORAGE_ENDPOINT,   // MinIO: http://localhost:9000
    credentials: {
      accessKeyId: process.env.STORAGE_ACCESS_KEY ?? 'minioadmin',
      secretAccessKey: process.env.STORAGE_SECRET_KEY ?? 'minio1234!',
    },
    forcePathStyle: true,   // MinIO · R2 필수
  })
}

const s3 = createS3Client()

export type StorageBucket = 'saas-contracts' | 'saas-receipts' | 'saas-reports'

// 고유 파일명 생성
function buildKey(originalName: string, prefix: string): string {
  const ext = path.extname(originalName)
  const hash = crypto.randomBytes(8).toString('hex')
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, '/')
  return `${prefix}/${date}/${hash}${ext}`
}

// 파일 업로드 → 저장 키 반환
export async function uploadFile(
  bucket: StorageBucket,
  file: Buffer,
  originalName: string,
  mimeType: string,
  prefix = 'uploads'
): Promise<string> {
  const key = buildKey(originalName, prefix)
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: file,
      ContentType: mimeType,
    })
  )
  return key
}

// Presigned URL 생성 (다운로드용, 1시간 유효)
export async function getPresignedUrl(
  bucket: StorageBucket,
  key: string,
  expiresIn = 3600
): Promise<string> {
  const command = new GetObjectCommand({ Bucket: bucket, Key: key })
  return getSignedUrl(s3, command, { expiresIn })
}

// 파일 삭제
export async function deleteFile(bucket: StorageBucket, key: string) {
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }))
}

// 공개 URL 조합 (계약서 PDF 등 직접 접근이 필요한 경우)
export function getPublicUrl(bucket: StorageBucket, key: string): string {
  const endpoint = process.env.STORAGE_PUBLIC_URL ?? process.env.STORAGE_ENDPOINT
  return `${endpoint}/${bucket}/${key}`
}
