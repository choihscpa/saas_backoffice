// 감사 로그 — 모든 데이터 변경에 자동 기록
import { db } from './db'
import { headers } from 'next/headers'

type AuditAction =
  | 'CREATE' | 'UPDATE' | 'DELETE'
  | 'APPROVE' | 'REJECT'
  | 'LOGIN' | 'LOGOUT'
  | 'EXPORT' | 'VIEW'

type AuditOptions = {
  userId?: string
  action: AuditAction
  resourceType: string
  resourceId: string
  changes?: Record<string, unknown>
  before?: Record<string, unknown>
  after?: Record<string, unknown>
}

export async function writeAuditLog(opts: AuditOptions) {
  try {
    const headersList = headers()
    const ip =
      headersList.get('x-forwarded-for')?.split(',')[0].trim() ??
      headersList.get('x-real-ip') ??
      'unknown'
    const userAgent = headersList.get('user-agent') ?? ''

    await db.auditLog.create({
      data: {
        userId: opts.userId,
        action: opts.action,
        resourceType: opts.resourceType,
        resourceId: opts.resourceId,
        changes: (opts.changes ?? (opts.before || opts.after
          ? { before: opts.before ?? null, after: opts.after ?? null }
          : undefined)) as Parameters<typeof db.auditLog.create>[0]['data']['changes'],
        ipAddress: ip,
        userAgent,
      },
    })
  } catch (err) {
    // 감사 로그 실패가 메인 로직을 막으면 안 됨
    console.error('[audit] 로그 기록 실패', err)
  }
}

// diff 헬퍼 — before/after 비교
export function diffObjects(
  before: Record<string, unknown>,
  after: Record<string, unknown>
): Record<string, { before: unknown; after: unknown }> {
  const diff: Record<string, { before: unknown; after: unknown }> = {}
  const keys = new Set([...Object.keys(before), ...Object.keys(after)])
  for (const key of keys) {
    if (before[key] !== after[key]) {
      diff[key] = { before: before[key], after: after[key] }
    }
  }
  return diff
}
