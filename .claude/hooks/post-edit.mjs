#!/usr/bin/env node
// Edit/Write 후 자동 실행 — 파일 종류에 따라 포맷·검증 처리
// 윈도우/맥 모두 Node.js로 동작

import { readFileSync } from 'node:fs'
import { execSync } from 'node:child_process'
import path from 'node:path'

let input
try {
  input = JSON.parse(readFileSync(0, 'utf-8'))
} catch {
  process.exit(0)
}

const filePath = input?.tool_input?.file_path
if (!filePath) process.exit(0)

const ext = path.extname(filePath).toLowerCase()
const basename = path.basename(filePath)

const messages = []

try {
  // Prisma 스키마 변경 시 자동 포맷 + 클라이언트 재생성 안내
  if (basename === 'schema.prisma') {
    execSync('npx prisma format', { stdio: 'pipe' })
    messages.push('✅ Prisma 스키마 자동 포맷 완료')
    messages.push('💡 마이그레이션이 필요하면 /db-migrate <name> 사용')
  }

  // .env 파일 수정 감지 → 경고
  if (basename.startsWith('.env') && !basename.endsWith('.example')) {
    messages.push('⚠️  .env 파일이 수정되었습니다 — 절대 커밋하지 마세요')
  }

  // package.json 수정 → npm install 안내
  if (basename === 'package.json') {
    messages.push('💡 의존성이 변경되었으면 npm install 실행 필요')
  }

  // TypeScript 파일 수정 시 (선택적 빠른 타입 체크는 비용이 커서 생략)
  if (ext === '.ts' || ext === '.tsx') {
    // 빠른 검사만 — 전체 typecheck는 /check에서
  }
} catch (err) {
  messages.push(`⚠️  훅 실행 중 오류: ${err.message}`)
}

if (messages.length > 0) {
  console.log(messages.join('\n'))
}

process.exit(0)
