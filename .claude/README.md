# .claude/ — Claude Code 프로젝트 설정

이 디렉터리는 Claude Code(클로드 코드 CLI)가 이 프로젝트에서 일관되게 동작하도록 만드는 설정·자동화 자산이다.

## 디렉터리 구조

```
.claude/
├── settings.json          ← 권한·훅·환경변수 (커밋됨)
├── settings.local.json    ← 개인 설정 (gitignored)
│
├── commands/              ← 슬래시 커맨드
│   ├── dev-up.md          /dev-up      로컬 환경 시작
│   ├── dev-down.md        /dev-down    로컬 환경 중지
│   ├── check.md           /check       타입체크 + 린트
│   ├── db-migrate.md      /db-migrate  Prisma 마이그레이션
│   ├── seed-reset.md      /seed-reset  로컬 DB 초기화
│   ├── new-api.md         /new-api     API Route 스캐폴딩
│   └── new-module.md      /new-module  모듈 풀스택 스캐폴딩
│
├── agents/                ← 서브에이전트 (Task tool로 호출)
│   ├── prisma-architect.md   스키마 설계·마이그레이션 검토
│   ├── route-builder.md      API Route Handler 작성
│   ├── security-auditor.md   보안 점검 (RBAC, IDOR 등)
│   └── module-reviewer.md    명세 준수 검토
│
├── skills/                ← 워크플로 스킬
│   ├── module-scaffold/      새 모듈 풀스택 스캐폴딩
│   ├── approval-workflow/    결재 워크플로 구현
│   └── pdf-generation/       PDF 자동 생성
│
├── rules/                 ← 코딩 규칙 (CLAUDE.md 보조)
│   ├── coding-conventions.md   파일·타입스크립트·React 규칙
│   ├── security.md             보안 규칙 (PIPA·전자금융)
│   └── ui-patterns.md          UI/UX 가이드
│
└── hooks/                 ← Node.js 훅 (윈도우/맥 공통)
    ├── post-edit.mjs         Edit/Write 후 자동 처리
    ├── guard-bash.mjs        위험 명령 차단
    ├── inject-context.mjs    Docker·DB 상태 자동 주입
    └── status-line.mjs       상태바 표시
```

## 사용 방법

### 슬래시 커맨드
Claude Code 채팅창에서 `/` 입력 후 자동완성:
- `/dev-up` — 로컬 개발 환경 시작
- `/check` — 커밋 전 검증
- `/new-module ctc/master-data` — 새 모듈 스캐폴딩

### 서브에이전트
복잡한 작업은 Claude가 자동으로 적절한 에이전트를 호출한다. 명시적으로 부르려면:
> "prisma-architect 에이전트로 Contract 모델에 갱신 기능 추가해줘"

### 스킬
설명에 트리거 키워드가 있으면 자동 활성화. 예:
> "결재 승인 기능 추가해줘" → `approval-workflow` 스킬 자동 적용

## 훅 동작 요약

| 시점 | 훅 | 동작 |
|------|----|------|
| 파일 수정 후 | post-edit.mjs | schema.prisma 자동 포맷, .env 경고 |
| Bash 실행 전 | guard-bash.mjs | 위험 명령 차단 (`rm -rf /`, `migrate reset --force` 등) |
| 사용자 프롬프트 | inject-context.mjs | DB·Docker 키워드 시 상태 자동 주입 |
| 상태바 | status-line.mjs | 브랜치, Docker 상태 표시 |

## 크로스 플랫폼

모든 훅은 **Node.js**(`.mjs`)로 작성되어 윈도우·맥·리눅스에서 동일하게 동작한다.
Bash·PowerShell 스크립트는 사용하지 않는다.

## MCP 서버

`.mcp.json` (프로젝트 루트)에 정의:
- **filesystem** — 프로젝트 파일 시스템 접근
- **postgres** — 로컬 DB 직접 쿼리 (스키마 확인, 데이터 조회)
- **github** — PR·이슈 관리 (`GITHUB_TOKEN` 환경변수 필요)

## 신규 자산 추가 가이드

### 새 슬래시 커맨드
1. `commands/<name>.md` 생성
2. frontmatter에 `description`, `argument-hint`, `allowed-tools`
3. 본문에 단계별 절차 (한국어)

### 새 서브에이전트
1. `agents/<name>.md` 생성
2. frontmatter에 `name`, `description`, `tools`, `model`
3. 본문에 역할·원칙·작업 절차

### 새 스킬
1. `skills/<name>/SKILL.md` 생성
2. frontmatter는 `name`, `description`만 (`---` 닫기 후 마크다운)
3. description에 트리거 키워드 명확히 (자동 활성화 조건)

## 참고

- `CLAUDE.md` — 프로젝트 전체 컨텍스트 (자동 로드됨)
- `SETUP.md` — 로컬 개발 환경 세팅
- 상위 디렉터리의 메뉴 구성안·매핑표·개발계획안 — 명세 기준
