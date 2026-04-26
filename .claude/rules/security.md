# 보안 규칙

이 프로젝트는 **계약·청구·급여**를 다루므로 보안 사고가 곧 법적 책임으로 이어진다. `security-auditor` 에이전트가 PR마다 점검한다.

## 인증 (Authentication)

### 비밀번호
- bcrypt 해시 (cost 10 이상) — `bcryptjs` 사용
- 평문 저장·로그 출력 절대 금지
- 비밀번호 정책: 최소 8자, 영숫자 혼용 (Phase 1 이후 강화)
- 비밀번호 재설정 토큰: 1회용, 30분 만료

### JWT
- Secret: 32자 이상 (운영은 `openssl rand -base64 32`)
- 만료: 8시간 (업무 시간 기준)
- `httpOnly`, `secure` (운영), `sameSite: 'lax'`
- Refresh Token은 Phase 2 이후 도입 — 그때 회전 적용

### SSO (Phase 7)
- OIDC 또는 SAML 2.0
- 세션 만료 시 자동 갱신

## 권한 (Authorization)

### Role 계층
```
ADMIN > MANAGER > MEMBER > VIEWER
```

`hasRole(userRole, 'MANAGER')`는 MANAGER **이상**을 의미한다.

### 데이터 격리 (800명 환경)
모든 쿼리는 다음 패턴 적용:

```ts
const where = {
  ...(hasRole(user.role, 'ADMIN') ? {} : { departmentId: user.departmentId }),
  ...(hasRole(user.role, 'MANAGER') ? {} : { applicantId: user.sub }),
}
```

MVP에서는 비활성화하되, 코드 구조는 미리 갖춘다.

### IDOR 방지
- `findUnique({ where: { id }})` 후 권한 검증 ❌
- `findFirst({ where: { id, ...permFilter }})` 한 번에 ✅

## 입력 검증

### 모든 외부 입력에 Zod
- POST/PATCH body
- GET query parameter
- 파일 업로드 메타데이터

### SQL Injection 방지
- Prisma ORM 사용 시 자동 방어
- `$queryRaw` 사용 시 반드시 템플릿 리터럴 — 문자열 연결 금지

```ts
// ❌
db.$queryRawUnsafe(`SELECT * FROM users WHERE id = '${userId}'`)

// ✅
db.$queryRaw`SELECT * FROM users WHERE id = ${userId}`
```

### XSS 방지
- React JSX 자동 이스케이프 신뢰
- `dangerouslySetInnerHTML` 사용 시 반드시 이유 주석 + sanitize
- PDF 템플릿 변수 바인딩 시 `escapeHtml` 필수

## 민감 정보

### 절대 노출 금지
- `User.passwordHash`
- `JWT_SECRET`, API 키
- 사업자등록번호 (`Customer.bizRegNo`) — 로그·응답에 마스킹
- 급여·자금 잔액 (`FundBalance.*`)

### 마스킹 표준
```ts
// 사업자번호: 123-45-67890 → 123-**-67890
function maskBizRegNo(no: string): string {
  return no.replace(/(\d{3}-)\d{2}(-\d{5})/, '$1**$2')
}

// 카드번호: 4242-4242-4242-4242 → ****-****-****-4242
function maskCardNo(no: string): string {
  return no.replace(/(\d{4}-){3}/, '****-****-****-')
}

// 이메일: john@example.com → j***@example.com
function maskEmail(email: string): string {
  const [local, domain] = email.split('@')
  return `${local[0]}***@${domain}`
}
```

### 응답에서 명시적 제외
```ts
const user = await db.user.findUnique({
  where: { id },
  select: {   // ✅ 명시적 select
    id: true,
    name: true,
    email: true,
    role: true,
    // passwordHash 제외
  },
})
```

## 파일 업로드

### 검증
- MIME 타입 확인 (서버 측)
- 파일 크기 제한 (PDF: 20MB, 이미지: 10MB)
- 확장자 화이트리스트
- 파일명 정규화 (디렉터리 트래버설 방지)

### 저장
- S3 호환 스토리지에 무작위 키로 저장 — 원본 파일명 노출 안 함
- 다운로드는 Presigned URL (1시간 만료)
- ACL: private

### 악성 파일
- 영수증 OCR은 OCR API 측에서 1차 검증
- 사용자 업로드 파일은 절대 같은 도메인에서 서빙 금지 (CDN 또는 별도 도메인)

## 감사 로그

### 의무 기록
- 모든 CREATE/UPDATE/DELETE
- 모든 APPROVE/REJECT
- LOGIN/LOGOUT (실패 포함)
- 민감 데이터 EXPORT (급여 다운로드 등)

### 무결성
- `auditLog` 테이블에 사용자가 직접 쓰기 권한 없음 (`writeAuditLog` 함수만)
- 보존 기간: 5년 (전자금융거래법, 세법)
- 5년 초과 시 Cold Storage로 자동 이동 (Phase 7)

## CSRF

- 1차: SameSite 쿠키 (lax)
- 2차: 상태 변경 API는 POST/PATCH/DELETE만 (GET으로 변경 작업 금지)
- 폼 토큰: Phase 2 이후 도입 (필요 시)

## Rate Limiting

Phase 4 이후 도입. Upstash Rate Limit 활용.

```ts
import { Ratelimit } from '@upstash/ratelimit'

// 로그인 시도 — 5회/15분
const loginLimiter = new Ratelimit({
  redis: getRedis(),
  limiter: Ratelimit.slidingWindow(5, '15 m'),
})
```

## 환경 변수

### 절대 커밋 금지
- `.env`, `.env.local`, `.env.*.local`
- `.gitignore` 등록 + Git Secret Scan

### 로테이션
- JWT_SECRET: 분기별
- 외부 API 키: 연 1회 또는 사고 시 즉시
- DB 비밀번호: 연 1회

## 한국 컴플라이언스

### 개인정보보호법 (PIPA)
- 수집·이용 동의 (가입 시)
- 보유 기간 명시 (퇴사 후 N년)
- 영향평가 (사용자 1만명 초과 시)
- 파기 절차

### 전자금융거래법
- 금융 데이터 접근은 별도 권한 (FINANCE 역할 또는 ADMIN)
- 거래 로그 5년 보관
- 망분리 (Phase 7 — 운영 시점에 검토)

### 세법 (전자세금계산서)
- 발행·수정·취소 이력 5년 보관
- 국세청 전송 실패 시 재시도 + 알림 의무
