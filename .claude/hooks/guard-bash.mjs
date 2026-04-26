#!/usr/bin/env node
// Bash 실행 전 위험 명령 차단

import { readFileSync } from 'node:fs'

let input
try {
  input = JSON.parse(readFileSync(0, 'utf-8'))
} catch {
  process.exit(0)
}

const command = input?.tool_input?.command ?? ''

// 차단 패턴 — 매치되면 exit code 2로 차단
const DENY_PATTERNS = [
  // 운영 DB 초기화 위험
  { pattern: /prisma\s+migrate\s+reset.*--force/, reason: '운영 DB 초기화 위험 — /seed-reset 명령 사용' },

  // 강제 푸시
  { pattern: /git\s+push\s+(-f|--force)/, reason: 'force push 차단 — 사용자 명시적 승인 후 실행' },

  // 무차별 삭제
  { pattern: /rm\s+-rf\s+\//, reason: '루트 삭제 차단' },
  { pattern: /rm\s+-rf\s+~/, reason: '홈 디렉터리 삭제 차단' },

  // 환경변수 노출 위험
  { pattern: /cat\s+\.env(\s|$)/, reason: '.env 파일 직접 출력 금지 — 대신 .env.example 참조' },
  { pattern: /cat\s+\.env\.local/, reason: '.env.local 파일 직접 출력 금지' },

  // 글로벌 패키지 설치 (모노레포 일관성 깨짐)
  { pattern: /npm\s+install\s+-g/, reason: '글로벌 npm 설치 금지 — 프로젝트 의존성으로 추가' },
  { pattern: /npm\s+i\s+-g/, reason: '글로벌 npm 설치 금지' },

  // 운영 환경변수로 마이그레이션
  { pattern: /DATABASE_URL=.*prod.*\s+npm\s+run\s+db:reset/, reason: '운영 DB reset 차단' },
]

for (const { pattern, reason } of DENY_PATTERNS) {
  if (pattern.test(command)) {
    console.error(`🚫 명령 차단: ${reason}`)
    console.error(`차단된 명령: ${command}`)
    process.exit(2)
  }
}

// 경고 패턴 — 차단하지 않지만 알림
const WARN_PATTERNS = [
  { pattern: /docker\s+compose\s+down\s+-v/, reason: '⚠️  -v 플래그는 데이터까지 삭제합니다' },
  { pattern: /git\s+commit.*--no-verify/, reason: '⚠️  --no-verify는 커밋 훅을 건너뜁니다' },
]

for (const { pattern, reason } of WARN_PATTERNS) {
  if (pattern.test(command)) {
    console.error(reason)
  }
}

process.exit(0)
