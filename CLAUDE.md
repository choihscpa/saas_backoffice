# SaaS 백오피스 프로젝트

> **새 세션 시작 시**: `PROGRESS.md`를 먼저 읽을 것 — 현재 구현 현황, 미구현 항목, 다음 작업 순서가 정리되어 있음.

## 프로젝트 개요

3개 모듈로 구성된 사내 백오피스 자동화 SaaS다.

- **모듈 1 — Contract-to-Cash**: 제안 → 계약 → 청구 → 수금
- **모듈 2 — 경비청구**: 카드내역 → OCR → 결의서 → ERP 전송
- **모듈 3 — 내부자금대장**: 식권·급여·경조사비 잔액 관리

상세 메뉴 구성은 `../SaaS 백오피스 메뉴 구성안.md` 참고.

## 단계별 목표

- **MVP (현재)**: 20명 사용자, $0 인프라 (Vercel + Neon + Upstash + R2 + Resend)
- **확장**: 800명 사용자, AWS 전환 (RDS + ECS + ElastiCache + S3)

코드는 환경 변수만 바꾸면 두 환경에서 모두 동작하도록 설계한다. 인프라 종속 코드를 작성하지 않는다.

## 기술 스택

- **언어**: TypeScript 5.4+, Node.js 20 LTS
- **프레임워크**: Next.js 14 (App Router) — 프론트와 API Route를 한 앱에서 운영
- **DB**: PostgreSQL 16 + Prisma ORM
- **인증**: 자체 JWT (jose) + bcryptjs — NextAuth 사용 안 함
- **검증**: Zod (모든 API 입력 검증 필수)
- **스토리지**: S3 호환 (로컬 MinIO / 운영 R2 / 확장 S3)
- **이메일**: Resend (운영) / Mailhog (로컬)
- **모노레포**: Turborepo + npm workspaces
- **UI**: Tailwind CSS + shadcn/ui (필요 시 추가)

## 폴더 구조

```
saas-backoffice/
├── apps/web/src/
│   ├── app/                  Next.js App Router
│   │   ├── (auth)/           로그인 페이지
│   │   ├── (dashboard)/      인증 후 페이지
│   │   └── api/              API Route Handlers
│   ├── components/           UI 컴포넌트
│   └── lib/                  공통 유틸 (db, auth, redis, storage, mail, audit)
├── prisma/
│   ├── schema.prisma         전체 모듈 스키마
│   └── seed/                 시드 데이터
└── packages/                 공유 패키지 (필요 시)
```

## 코드 작성 규칙

### 언어
- **주석은 한국어** — 코드 식별자(변수·함수명)는 영어, 주석·로그·에러 메시지는 한국어
- 사용자에게 보이는 모든 메시지(에러, 알림, 상태)는 한국어

### 네이밍
- 파일: `kebab-case.ts`
- 컴포넌트: `PascalCase.tsx`
- 함수·변수: `camelCase`
- 상수: `UPPER_SNAKE_CASE`
- DB 테이블: `snake_case` (Prisma `@@map`으로 매핑)

### Next.js Route Handler 패턴

API Route는 반드시 다음 패턴을 따른다.

```ts
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { db } from '@/lib/db'
import { getUserFromHeaders, hasRole } from '@/lib/auth'
import { writeAuditLog } from '@/lib/audit'

const Schema = z.object({ /* ... */ })

export async function POST(req: NextRequest) {
  // 1. 인증 — middleware에서 주입한 헤더 사용
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // 2. 권한 — Role 기반 체크
  if (!hasRole(user.role, 'MANAGER')) {
    return NextResponse.json({ error: 'Forbidden' }, { status: 403 })
  }

  // 3. 검증 — Zod로 입력 검증
  const body = await req.json().catch(() => null)
  const parsed = Schema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  // 4. 비즈니스 로직
  const result = await db.$transaction(async (tx) => { /* ... */ })

  // 5. 감사 로그
  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'Contract',
    resourceId: result.id,
  })

  return NextResponse.json({ data: result })
}
```

### 절대 하지 말 것

- `process.env.X`를 비즈니스 로직에서 직접 참조 — `lib/` 모듈에서만 사용
- `any` 타입 사용 — `unknown` 후 narrowing
- API Route에서 `db` 직접 노출 — 항상 권한 체크 후 응답
- 사용자 입력을 검증 없이 DB에 저장 — Zod 필수
- 비밀번호·토큰을 로그·에러 메시지에 포함
- `console.log` 운영 코드에 남기기 — 디버깅 후 제거
- 800명 환경을 가정한 인프라 종속 코드 (예: AWS SDK 직접 호출)

## 데이터 모델 원칙

- 모든 핵심 테이블에 `departmentId` 컬럼 보유 (800명 확장 대비)
- MVP에서는 `departmentId` 필터링을 비활성화하지만, 컬럼·인덱스는 유지
- 모든 변경 작업은 `auditLog` 자동 기록
- 금액 필드는 `Decimal(15, 2)` 통일
- 상태 필드는 enum 사용, 문자열 허용 안 함

## 환경 분기 원칙

코드에서 분기하지 않고 환경 변수 기반 라이브러리 추상화로 처리한다.

- DB: `lib/db.ts` — `DATABASE_URL`만 바뀜
- Redis: `lib/redis.ts` — 로컬은 `REDIS_URL`, 운영은 `UPSTASH_*`
- 스토리지: `lib/storage.ts` — `STORAGE_ENDPOINT`만 바뀜
- 메일: `lib/mail.ts` — `MAIL_PROVIDER` (smtp/resend)

## 작업 흐름

### 새 기능 추가
1. `prisma/schema.prisma` 수정 → `npm run db:migrate -- --name <name>`
2. `apps/web/src/app/api/<resource>/route.ts` Route Handler 작성
3. `apps/web/src/components/<resource>/` UI 작성
4. 페이지 라우트는 `apps/web/src/app/(dashboard)/<resource>/page.tsx`

### 커밋 전 필수
- `npm run typecheck` 통과
- `npm run lint` 통과
- 새 API는 최소한 정상 케이스 한 건 수동 테스트

### 사용 금지 명령
- `git push --force` (확인 후에만)
- `npm run db:reset` 운영 환경에서 (절대)
- `prisma migrate reset --force` 운영 환경에서

## 모듈 구현 우선순위

매핑표 기준 보유 자료가 많은 순서로 진행한다.

1. `/admin/users`, `/admin/settings` — 기반
2. `/ctc/master-data` — 고객사·상품·단가표
3. `/ctc/contract-draft` — 보유 템플릿 가장 많음
4. `/ctc/contract-approval` — 결재표지 자료 보유
5. `/ctc/billing`, `/ctc/collection` — 청구·수금 관리
6. 이후 경비·내부자금대장 순

## 테스트 계정

시드 후 사용 가능 (전체 비밀번호: `Password1!`)

| 역할 | 이메일 |
|------|--------|
| ADMIN | admin@example.com |
| MANAGER | manager.mgt@example.com |
| MEMBER | member.sales1@example.com |
| VIEWER | ceo@example.com |

## 참고 문서

- **`PROGRESS.md`** — ⭐ 구현 현황 · 미구현 항목 · 다음 작업 순서 (새 세션 시작 시 필독)
- `../SaaS 백오피스 메뉴 구성안.md` — 전체 메뉴·자동화 정의
- `../SaaS 백오피스 메뉴별 자료 매핑표.md` — 보유 자료 매핑
- `../SaaS 백오피스 개발계획안.md` — Phase별 개발 계획
- `SETUP.md` — 로컬 환경 세팅
