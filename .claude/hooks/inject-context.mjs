#!/usr/bin/env node
// 사용자 프롬프트 제출 시 프로젝트 상태 자동 주입
// 컨텍스트가 길어지지 않도록 30줄 이내로 유지

import { readFileSync, existsSync } from 'node:fs'
import { execSync } from 'node:child_process'

let input
try {
  input = JSON.parse(readFileSync(0, 'utf-8'))
} catch {
  process.exit(0)
}

const userPrompt = input?.prompt ?? ''

// 특정 키워드가 있을 때만 컨텍스트 주입 (불필요한 토큰 낭비 방지)
const TRIGGERS = [
  /db|database|마이그레이션|migrate|prisma/i,
  /docker|로컬|local/i,
  /배포|deploy|vercel/i,
]

const shouldInject = TRIGGERS.some((re) => re.test(userPrompt))
if (!shouldInject) process.exit(0)

const lines = []

try {
  // Docker 상태 확인
  const dockerStatus = execSync('docker compose ps --format "{{.Service}}:{{.State}}" 2>nul || docker compose ps --format "{{.Service}}:{{.State}}" 2>/dev/null', {
    encoding: 'utf-8',
    timeout: 3000,
  }).trim()

  if (dockerStatus) {
    lines.push('## 🐳 Docker 상태')
    dockerStatus.split('\n').slice(0, 5).forEach((s) => lines.push(`  ${s}`))
  } else {
    lines.push('## 🐳 Docker: 실행 중인 서비스 없음')
  }
} catch {
  lines.push('## 🐳 Docker: 확인 불가 (Docker Desktop 미실행 가능)')
}

try {
  // 마지막 마이그레이션
  const migrations = execSync('node -e "console.log(require(\'fs\').readdirSync(\'prisma/migrations\').sort().slice(-1)[0] || \'없음\')"', {
    encoding: 'utf-8',
    timeout: 2000,
  }).trim()

  if (migrations) {
    lines.push(`## 📦 최근 마이그레이션: ${migrations}`)
  }
} catch {
  // 무시
}

if (lines.length > 0) {
  // additional_context 형식으로 출력
  const context = lines.join('\n')
  console.log(JSON.stringify({
    hookSpecificOutput: {
      hookEventName: 'UserPromptSubmit',
      additionalContext: context,
    },
  }))
}

process.exit(0)
