# Codex 작업 지침

이 저장소에서 Codex로 작업할 때는 아래 순서로 컨텍스트를 잡는다.

1. `CLAUDE.md`를 읽고 프로젝트 규칙, 기술 스택, 금지 사항을 따른다.
2. `PROGRESS.md`를 읽고 현재 구현 상태, 미구현 항목, 다음 작업 순서를 확인한다.
3. 변경 전 `git status --short`로 사용자 변경사항을 확인하고, 관련 없는 변경은 건드리지 않는다.

## 핵심 규칙

- 사용자에게 보이는 문구, 주석, 에러 메시지는 한국어로 작성한다.
- Next.js API Route는 `CLAUDE.md`의 인증 -> 권한 -> Zod 검증 -> 비즈니스 로직 -> 감사 로그 패턴을 따른다.
- 비즈니스 로직에서 `process.env`를 직접 참조하지 말고 `apps/web/src/lib/` 추상화 모듈을 사용한다.
- `any` 타입을 피하고, 필요한 경우 `unknown`에서 narrowing한다.
- 새 DB 변경은 `prisma/schema.prisma`와 migration을 함께 관리한다.
- 커밋 전에는 가능한 범위에서 타입 체크와 린트를 실행한다.

## 현재 우선순위

상세 현황은 항상 `PROGRESS.md`가 기준이다. 현재 권장 순서는 다음과 같다.

1. 연체 Cron
2. 계약 갱신 알림
3. 외부감사 계약서 템플릿 활성화
4. 경비청구 모듈
5. 내부자금대장

## 실행 명령

이 환경에서 `npm`/`npx`가 PATH에 없으면 아래 Node 경로를 사용한다.

```bash
NODE=/Users/solver/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node
PRISMA=node_modules/.bin/prisma
```

자주 쓰는 명령:

```bash
$NODE node_modules/.bin/turbo dev
$NODE node_modules/.bin/turbo run typecheck
$NODE node_modules/.bin/turbo run lint
$NODE $PRISMA migrate dev --name <name>
```

개별 웹 앱 타입 체크:

```bash
$NODE node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit
```

## 주의할 파일

- 미들웨어 위치는 `apps/web/src/middleware.ts`다. `apps/web/middleware.ts`에 두면 Next.js가 인식하지 못한다.
- 계약 템플릿 로직은 `apps/web/src/lib/contract-templates.ts`를 먼저 확인한다.
- 이메일 템플릿은 `apps/web/src/lib/mail.ts`에 있다.
- 청구서 번호 채번은 `apps/web/src/lib/billing-numbering.ts`를 사용한다.

## 테스트 계정

비밀번호는 모두 `Password1!`이다.

| 역할 | 이메일 |
|------|--------|
| ADMIN | admin@example.com |
| MANAGER | manager.mgt@example.com |
| MEMBER | member.sales1@example.com |
| VIEWER | ceo@example.com |
