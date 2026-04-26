#!/usr/bin/env node
// Claude Code 상태바 — 현재 브랜치, DB 연결, Docker 상태 표시
// 윈도우/맥 동일 동작

import { execSync } from 'node:child_process'

function safe(cmd, fallback = '') {
  try {
    return execSync(cmd, { encoding: 'utf-8', timeout: 1000, stdio: ['pipe', 'pipe', 'ignore'] }).trim()
  } catch {
    return fallback
  }
}

const branch = safe('git rev-parse --abbrev-ref HEAD', '?')
const changed = safe('git status --porcelain | wc -l', '0').trim()
const dirty = Number(changed) > 0 ? '*' : ''

// Docker 서비스 개수
const dockerCount = safe('docker compose ps -q | wc -l', '0').trim()
const dockerStatus = Number(dockerCount) > 0 ? `🐳${dockerCount}` : '○'

const parts = [
  `📁 saas-backoffice`,
  `🌿 ${branch}${dirty}`,
  dockerStatus,
]

console.log(parts.join('  ·  '))
