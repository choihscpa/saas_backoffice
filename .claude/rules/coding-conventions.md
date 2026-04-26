# 코딩 컨벤션

CLAUDE.md를 보충하는 상세 규칙. 충돌 시 CLAUDE.md가 우선.

## 파일 · 폴더

| 대상 | 규칙 | 예시 |
|------|------|------|
| 디렉터리 | kebab-case | `master-data/`, `contract-approval/` |
| TS 파일 (모듈) | kebab-case | `numbering-utils.ts`, `mail-templates.ts` |
| TSX 파일 (컴포넌트) | PascalCase | `ContractTable.tsx`, `ApprovalLine.tsx` |
| 테스트 파일 | `*.test.ts` 동일 위치 | `numbering.test.ts` |
| API Route | `route.ts` (Next.js 규칙) | `app/api/contracts/route.ts` |

## TypeScript

### 절대 금지
- `any` — `unknown` 사용 후 narrowing
- `as` 타입 단언 남발 — 정말 필요한 경우만
- `// @ts-ignore` — 절대 금지, `// @ts-expect-error`로 한정
- 함수 반환 타입 생략 (export 함수에 한해)

### 권장
- `interface` 대신 `type` 사용 (일관성)
- 유니온은 `|` 줄바꿈
- enum 대신 `as const` + union (Prisma enum은 예외)

```ts
// ❌
type Status = 'draft' | 'active' | 'closed'

// ✅
const STATUS = ['DRAFT', 'ACTIVE', 'CLOSED'] as const
type Status = typeof STATUS[number]
```

## React / Next.js

### 컴포넌트
- 함수형만 사용 (class 금지)
- props 타입은 `type Props = { ... }`로 명명
- 'use client'는 필요한 컴포넌트에만 (가능한 RSC 우선)

### 데이터 페칭
- 서버 컴포넌트에서: `db` 직접 호출 또는 `fetch`
- 클라이언트에서: TanStack Query 도입 후 `useQuery` (Phase 2 이후)
- API Route fetch 시 `next: { revalidate: N }` 또는 `cache: 'no-store'` 명시

### 폼
- React Hook Form + Zod
- `react-hook-form/resolvers/zod` 어댑터 사용
- 에러 메시지는 Zod 스키마에 한국어로 정의

## 데이터베이스

### 쿼리
- 트랜잭션 필요 시 `db.$transaction(async (tx) => ...)` 사용
- `select` 또는 `include` 명시 — 전체 컬럼 select 금지 (특히 사용자 테이블)
- `findUnique` 우선, 못 찾을 가능성 있으면 `findFirst`

### Soft Delete
법적 보관 의무 있는 엔티티는 hard delete 금지:
- Contract, BillingSchedule, ExpenseVoucher, AuditLog → 영구 보존
- Customer, Product → `isActive: false`
- Notification, NumberingSequence → hard delete OK

## 에러 처리

### API Route
```ts
try {
  // 비즈니스 로직
} catch (err) {
  console.error('[모듈명.동작]', err)   // 로그는 영문 식별자 + 객체
  return NextResponse.json(
    { error: '처리 중 오류가 발생했습니다' },   // 사용자 메시지는 한국어
    { status: 500 }
  )
}
```

### 절대 하지 말 것
- 에러 메시지에 SQL/스택트레이스 노출
- `catch (e) {}` 빈 캐치 — 최소한 로그는 남길 것
- 상태 코드 200으로 에러 응답 — 항상 적절한 HTTP 코드

## 주석

### 작성 원칙
기본은 **주석을 쓰지 않는다**. 코드 자체로 의도가 드러나야 한다.

쓸 때는 다음 경우에만:
- **WHY** — 왜 이렇게 했는지 (자명하지 않은 비즈니스 결정)
- **WORKAROUND** — 외부 라이브러리 버그 회피
- **TODO** — 향후 작업 (이슈 번호 또는 사람 이름 포함)

```ts
// ✅ 좋은 주석
// 한국 회계 기준상 부가세는 공급가액의 10% (2024년 현재)
const vat = supplyAmount * 0.1

// TODO(@dev): 800명 환경 전환 시 departmentId 필터 활성화 — Phase 7
const contracts = await db.contract.findMany({ /* ... */ })

// ❌ 나쁜 주석
// 부가세 계산
const vat = supplyAmount * 0.1   // 자명함

// 함수 시작
function calculate() { /* ... */ }   // 함수 본문이 시작이라는 건 누구나 앎
```

## Git 커밋

### 메시지 형식
```
<type>: <subject> (50자 이내)

<body — 필요 시>
- 변경 이유
- 영향 범위

<footer — 필요 시>
- Closes #123
```

### Type
- `feat` — 새 기능
- `fix` — 버그 수정
- `refactor` — 리팩터링
- `docs` — 문서
- `chore` — 빌드·설정
- `test` — 테스트

### 한국어 커밋 메시지 OK
일관성만 유지. 제목은 한국어, 본문도 한국어.

### 절대 하지 말 것
- 의미 없는 메시지 (`update`, `fix`, `wip`)
- 여러 변경을 한 커밋에 — 분리
- 커밋 메시지에 비밀번호·토큰 언급
