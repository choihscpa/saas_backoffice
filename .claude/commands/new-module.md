---
description: 새 모듈(메뉴) 풀 스택 스캐폴딩 — Prisma 모델 + API + 페이지
argument-hint: <module-name> (예: ctc/master-data)
allowed-tools: Read, Write, Edit, Glob, Bash(npx prisma:*)
---

새 모듈을 풀 스택으로 스캐폴딩합니다.

요청 모듈: `$ARGUMENTS`

이 작업은 복잡하므로 `module-scaffold` 스킬이 있다면 사용하고, 없다면 다음 절차를 따릅니다.

## 1단계 — 메뉴 정의 확인

`../SaaS 백오피스 메뉴 구성안.md`에서 해당 모듈 섹션을 찾아 다음을 추출합니다.
- 데이터 항목 (필수/선택)
- URL 라우팅
- 자동화 포인트
- 권한 요구사항

## 2단계 — Prisma 모델 추가

`prisma/schema.prisma`에 모델을 추가합니다.
- `id`, `createdAt`, `updatedAt` 기본 포함
- `departmentId Int?` 추가 (800명 확장 대비)
- 금액은 `Decimal(15, 2)`
- 상태는 enum 사용

## 3단계 — 마이그레이션 생성

```
npx prisma migrate dev --name add_<module>_models
```

## 4단계 — API Route 생성

표준 CRUD 5종 생성:
- `GET    /api/<module>`        목록 (페이지네이션·필터·검색)
- `POST   /api/<module>`        생성
- `GET    /api/<module>/[id]`   상세
- `PATCH  /api/<module>/[id]`   수정
- `DELETE /api/<module>/[id]`   삭제 (soft delete 권장)

각 Route는 CLAUDE.md의 표준 패턴(인증·권한·검증·감사로그)을 따릅니다.

## 5단계 — 페이지 생성

`apps/web/src/app/(dashboard)/<module>/`에 다음 페이지 생성:
- `page.tsx` — 목록 + 검색 + 페이지네이션
- `new/page.tsx` — 신규 생성 폼
- `[id]/page.tsx` — 상세
- `[id]/edit/page.tsx` — 수정

UI는 Tailwind + shadcn/ui 컴포넌트를 사용합니다 (없으면 기본 HTML).

## 6단계 — 검증

```
npm run typecheck
npm run lint
```

## 7단계 — 보고

사용자에게 다음을 한국어로 보고합니다.
- 생성된 파일 목록
- 적용된 권한 매트릭스
- 다음에 해야 할 작업 (시드 데이터 추가, 테스트 등)
- 주의사항 (자동화 포인트가 외부 API를 요구하면 별도 작업 필요)
