---
description: 새 API Route Handler 스캐폴딩 (인증·검증·감사로그 포함)
argument-hint: <method> <path> (예: POST /ctc/contracts)
allowed-tools: Read, Write, Edit, Glob
---

새 Next.js API Route를 표준 패턴으로 생성합니다.

요청: `$ARGUMENTS`

다음 순서로 진행하세요.

1. **요청 파싱**
   - HTTP 메서드 (GET/POST/PATCH/DELETE)
   - 경로 (예: `/ctc/contracts/[id]`)
   - 동적 세그먼트 식별

2. **CLAUDE.md의 표준 패턴 참고**
   `apps/web/src/app/api/auth/login/route.ts`를 레퍼런스로 사용합니다.

3. **파일 생성**
   `apps/web/src/app/api/<path>/route.ts` 위치에 생성합니다.

4. **필수 포함 요소**
   - `getUserFromHeaders` 인증 체크 (단, GET이고 공개 엔드포인트면 생략)
   - `hasRole` 권한 체크 — 사용자에게 어떤 역할이 필요한지 확인
   - Zod 스키마로 입력 검증 (POST/PATCH 필수)
   - `db.$transaction`으로 묶기 (다중 쓰기인 경우)
   - `writeAuditLog` 호출 (변경 작업이면 필수)
   - 한국어 에러 메시지

5. **검증**
   ```
   npm run typecheck
   ```

생성 완료 후 사용자에게 다음을 보고합니다.
- 생성된 파일 경로
- 추가된 권한 체크 수준
- 사용자가 다음에 해야 할 작업 (UI 컴포넌트, 테스트 등)
