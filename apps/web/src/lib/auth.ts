import { SignJWT, jwtVerify } from 'jose'
import { cookies } from 'next/headers'
import { NextRequest } from 'next/server'

export type JwtPayload = {
  sub: string          // userId
  email: string
  name: string
  role: string
  departmentId: number | null
}

const JWT_SECRET = new TextEncoder().encode(
  process.env.JWT_SECRET ?? 'change-me-in-production-min-32-chars!!'
)
const COOKIE_NAME = 'session'
const TOKEN_EXPIRES = '8h'   // 업무 시간 기준

export async function signToken(payload: JwtPayload): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime(TOKEN_EXPIRES)
    .sign(JWT_SECRET)
}

export async function verifyToken(token: string): Promise<JwtPayload | null> {
  try {
    const { payload } = await jwtVerify(token, JWT_SECRET)
    return payload as unknown as JwtPayload
  } catch {
    return null
  }
}

// Server Component / Route Handler에서 현재 사용자 조회
export async function getCurrentUser(): Promise<JwtPayload | null> {
  const cookieStore = cookies()
  const token = cookieStore.get(COOKIE_NAME)?.value
  if (!token) return null
  return verifyToken(token)
}

// middleware가 주입한 헤더에서 사용자 정보 추출 (Route Handler용)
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

export function setSessionCookie(token: string) {
  cookies().set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/',
    maxAge: 60 * 60 * 8,   // 8시간
  })
}

export function clearSessionCookie() {
  cookies().delete(COOKIE_NAME)
}

// Role 체계 — 숫자가 높을수록 권한 높음
const ROLE_LEVEL: Record<string, number> = {
  VIEWER: 1,
  MEMBER: 2,
  MANAGER: 3,
  ADMIN: 4,
}

export function hasRole(userRole: string, requiredRole: string): boolean {
  return (ROLE_LEVEL[userRole] ?? 0) >= (ROLE_LEVEL[requiredRole] ?? 99)
}
