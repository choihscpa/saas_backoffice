import { NextRequest } from 'next/server'
import type { JwtPayload } from './auth'

export function getUserFromHeaders(req: NextRequest): JwtPayload | null {
  const userId = req.headers.get('x-user-id')
  const role = req.headers.get('x-user-role')
  if (!userId || !role) return null

  return {
    sub: userId,
    email: '',
    name: '',
    role,
    departmentId: req.headers.get('x-user-dept')
      ? Number(req.headers.get('x-user-dept'))
      : null,
  }
}

const ROLE_LEVEL: Record<string, number> = {
  VIEWER: 1,
  MEMBER: 2,
  MANAGER: 3,
  ADMIN: 4,
}

export function hasRole(userRole: string, requiredRole: string): boolean {
  return (ROLE_LEVEL[userRole] ?? 0) >= (ROLE_LEVEL[requiredRole] ?? 99)
}
