---
name: module-scaffold
description: SaaS 백오피스의 새 모듈(메뉴) 풀스택 스캐폴딩. Prisma 모델 + 마이그레이션 + 5종 API Route + 페이지 4종(목록/생성/상세/수정)을 표준 패턴으로 일관되게 생성한다. 새 메뉴 화면 구현, "기준정보 관리 모듈 만들어줘", "/ctc/master-data 스캐폴딩" 같은 요청 시 사용한다.
---

# 모듈 스캐폴딩 스킬

새 모듈(예: `/ctc/master-data`, `/expense/voucher`)을 풀스택으로 일관되게 생성하는 절차다.

## 입력 형식

사용자로부터 다음을 수집한다.

1. **모듈 경로** — 예: `ctc/master-data` (URL 경로와 동일)
2. **주 엔티티 이름** — 예: `Customer` (PascalCase, 단수형)
3. **메뉴 구성안 섹션 번호** — 예: `3.1` (참조용)

부족하면 사용자에게 한 번에 모두 질문한다 (3번 질문 금지).

## 7단계 절차

### Step 1 — 명세 추출
`../SaaS 백오피스 메뉴 구성안.md`에서 해당 섹션을 읽고 다음을 추출:
- 데이터 항목 표 (필수/선택)
- URL 라우팅 목록
- 자동화 포인트
- 권한 요구사항 (명시되지 않으면 기본 매트릭스 적용)

### Step 2 — Prisma 모델 추가
`prisma/schema.prisma`에 모델을 추가한다.

**필수 포함 필드**
```prisma
model <Entity> {
  id           String   @id @default(cuid())
  // ... 도메인 필드 ...
  departmentId Int?     // 800명 확장 대비
  createdAt    DateTime @default(now())
  updatedAt    DateTime @updatedAt

  @@map("<entity_plural_snake_case>")
}
```

**필드 작성 규칙**
- 금액: `Decimal @db.Decimal(15, 2)`
- 상태: `enum`으로 정의
- 외래키: 명시적 인덱스
- 텍스트(긴): `String @db.Text`

### Step 3 — 마이그레이션
```bash
npx prisma migrate dev --name add_<entity>_models
npx prisma generate
```

### Step 4 — API Route 5종 생성

`apps/web/src/app/api/<module>/` 하위에 다음 파일을 만든다.

**4-1. `route.ts` — 목록 + 생성**
- `GET`: 페이지네이션 (`?page=1&pageSize=20`), 검색 (`?q=...`), 필터 (`?status=...`)
- `POST`: 생성 (Zod 검증, 감사 로그, 201 응답)

**4-2. `[id]/route.ts` — 상세/수정/삭제**
- `GET`: 단건 조회 (IDOR 방지 — 권한 따라 필터)
- `PATCH`: 수정 (변경 전/후 diff를 감사 로그에)
- `DELETE`: soft delete (`isActive: false`) — 법적 보관 의무 있는 엔티티는 거부

모든 Route는 [route-builder](../../agents/route-builder.md) 패턴을 따른다.

### Step 5 — 페이지 4종 생성

`apps/web/src/app/(dashboard)/<module>/` 하위에:

**5-1. `page.tsx` — 목록**
- 테이블 + 검색바 + 페이지네이션
- "신규" 버튼 → `/new`

**5-2. `new/page.tsx` — 생성**
- React Hook Form + Zod 검증
- 성공 시 `/[id]`로 리다이렉트

**5-3. `[id]/page.tsx` — 상세**
- 읽기 전용 + "수정" 버튼

**5-4. `[id]/edit/page.tsx` — 수정**
- 생성 폼 재사용 (props로 mode 전달)

UI 컴포넌트는 `apps/web/src/components/<module>/` 하위에 분리한다.

### Step 6 — 검증
```bash
npm run typecheck
npm run lint
```

실패 시 즉시 중단하고 원인을 분석한다.

### Step 7 — 사용자 보고

다음 형식으로 한국어 보고:

```
## 모듈 스캐폴딩 완료: <module>

### 생성된 파일
- 모델: prisma/schema.prisma (<Entity> 추가)
- 마이그레이션: prisma/migrations/<timestamp>_add_<entity>_models/
- API: apps/web/src/app/api/<module>/{route.ts, [id]/route.ts}
- 페이지: apps/web/src/app/(dashboard)/<module>/{page.tsx, new/, [id]/}
- 컴포넌트: apps/web/src/components/<module>/

### 권한 매트릭스 적용
- 목록·상세: VIEWER 이상
- 생성·수정: MEMBER 이상
- 삭제: MANAGER 이상

### 자동화 포인트 — 구현 상태
- ✅ 구현: ...
- ⏸️ 보류 (외부 API 필요): ...

### 다음 단계
1. 시드 데이터 추가: prisma/seed/index.ts
2. UI 디테일 보강 (디자인 시스템 적용)
3. E2E 테스트 작성
```

## 주의사항

- **메뉴 구성안 섹션을 못 찾으면 중단** — 추측해서 만들지 말 것
- **기존 파일 덮어쓰기 금지** — 이미 있으면 사용자에게 확인
- **모듈명에 언더스코어 사용 금지** — kebab-case 통일 (`master-data` ✅, `master_data` ❌)
- **세그먼트 이름은 명세와 동일하게** — 임의 변경 금지
