# 개발 환경 세팅 가이드

Windows / Mac 모두 동일한 절차로 진행합니다.

---

## 사전 준비 (최초 1회)

| 도구 | 버전 | 설치 링크 | 확인 명령 |
|------|------|-----------|-----------|
| Node.js | 20 LTS | https://nodejs.org | `node -v` |
| Docker Desktop | 최신 | https://www.docker.com/products/docker-desktop | `docker -v` |
| Git | 최신 | https://git-scm.com | `git -v` |

> **Windows 추가**: Git 설치 시 "Use Git from Git Bash" 선택, 줄바꿈은 "Checkout as-is, commit Unix-style" 선택

---

## 1단계 — 저장소 클론 & 패키지 설치

```bash
git clone <저장소 URL> saas-backoffice
cd saas-backoffice
npm install
```

---

## 2단계 — 환경 변수 설정

```bash
# .env.example을 복사해서 .env 생성
# Windows
copy .env.example .env

# Mac / Linux
cp .env.example .env
```

로컬 개발은 `.env.example` 기본값 그대로 사용 가능합니다.

---

## 3단계 — 로컬 서비스 실행 (Docker)

```bash
docker compose up -d
```

| 서비스 | 접속 URL | 용도 |
|--------|----------|------|
| PostgreSQL | localhost:5432 | 데이터베이스 |
| Redis | localhost:6379 | 캐시 |
| Mailhog | http://localhost:8025 | 이메일 확인 (웹 UI) |
| MinIO | http://localhost:9001 | 파일 스토리지 (웹 콘솔) |

MinIO 웹 콘솔 로그인: `minioadmin` / `minio1234!`

---

## 4단계 — DB 마이그레이션 & 시드

```bash
# Prisma 클라이언트 생성
npm run db:generate

# 마이그레이션 실행
npm run db:migrate

# 테스트 계정 및 샘플 데이터 생성
npm run db:seed
```

### 생성되는 테스트 계정

| 역할 | 이메일 | 비밀번호 |
|------|--------|----------|
| ADMIN | admin@example.com | Password1! |
| MANAGER | manager.mgt@example.com | Password1! |
| MEMBER | member.sales1@example.com | Password1! |
| VIEWER | ceo@example.com | Password1! |

---

## 5단계 — 개발 서버 실행

```bash
npm run dev
```

브라우저에서 http://localhost:3000 접속

---

## Prisma Studio (DB 관리 GUI)

```bash
npm run db:studio
# http://localhost:5555 자동 오픈
```

---

## 자주 쓰는 명령어

```bash
# 로컬 서비스 중지
docker compose down

# 로컬 서비스 + 데이터 완전 초기화
docker compose down -v

# DB 초기화 후 재시드
npm run db:reset

# 새 마이그레이션 생성 (스키마 변경 후)
npm run db:migrate

# 타입 체크
npm run typecheck

# 린트
npm run lint
```

---

## 운영 배포 (Vercel + Neon — $0)

### 최초 1회 세팅

**1. Neon DB 생성**
1. https://neon.tech 가입
2. 프로젝트 생성 → Connection String 복사
3. Vercel 환경 변수에 `DATABASE_URL` 등록

**2. Vercel 배포**
1. https://vercel.com 가입 → GitHub 연결
2. `saas-backoffice` 저장소 Import
3. Root Directory: `apps/web`
4. 환경 변수 등록 (`.env.example` 참고)
5. Deploy

**3. 환경 변수 등록 (Vercel Dashboard)**

```
DATABASE_URL          = neon connection string
JWT_SECRET            = openssl rand -base64 32 로 생성
MAIL_PROVIDER         = resend
RESEND_API_KEY        = Resend 대시보드에서 발급
STORAGE_ENDPOINT      = Cloudflare R2 엔드포인트
STORAGE_ACCESS_KEY    = R2 API 토큰
STORAGE_SECRET_KEY    = R2 API 시크릿
NEXT_PUBLIC_APP_URL   = https://your-app.vercel.app
```

**4. 운영 DB 마이그레이션**

```bash
# 로컬에서 운영 DB에 마이그레이션 실행
DATABASE_URL="<neon-connection-string>" npm run db:migrate:prod
DATABASE_URL="<neon-connection-string>" npm run db:seed
```

---

## 브랜치 전략

```
main     ← 운영 자동 배포
develop  ← 스테이징 자동 배포
feature/* ← PR 생성 시 Preview URL 자동 생성
```

---

## 800명 전환 시 변경 사항

코드 수정 없이 환경 변수만 교체합니다.

| 항목 | 변경 내용 |
|------|-----------|
| `DATABASE_URL` | Neon → AWS RDS 연결 문자열 |
| `UPSTASH_*` | Upstash → AWS ElastiCache URL |
| `STORAGE_ENDPOINT` | R2 → AWS S3 (제거 후 리전만 설정) |
| `MAIL_PROVIDER` | resend → ses |
| 배포 대상 | Vercel → ECS Fargate (Dockerfile 제공) |

---

## 트러블슈팅

**Docker가 안 켜질 때**
- Windows: Docker Desktop 관리자 권한 실행, WSL2 활성화 확인
- Mac: Docker Desktop 실행 후 고래 아이콘 확인

**포트 충돌 (5432, 6379 등)**
```bash
# 사용 중인 포트 확인
# Windows
netstat -ano | findstr :5432
# Mac
lsof -i :5432
```

**Prisma 클라이언트 오류**
```bash
npm run db:generate
```

**npm install 실패 (Windows)**
```bash
# 관리자 권한으로 터미널 실행 후
npm install --legacy-peer-deps
```
