---
description: 로컬 개발 환경 실행 (Docker + Next.js)
allowed-tools: Bash(docker compose:*), Bash(npm run dev), Bash(npm run db:*)
---

로컬 개발 환경을 시작합니다.

다음 순서대로 실행하세요.

1. **Docker 서비스 상태 확인**
   ```
   docker compose ps
   ```
   이미 실행 중이면 2번부터, 아니면 다음 명령으로 시작:
   ```
   docker compose up -d
   ```

2. **DB 연결 확인 후 마이그레이션 적용**
   ```
   npm run db:migrate
   ```

3. **시드 데이터가 비어있으면 시드 실행**
   ```
   npm run db:seed
   ```

4. **개발 서버 시작 (백그라운드)**
   ```
   npm run dev
   ```

각 단계의 결과를 사용자에게 한 줄씩 보고하고, 마지막에 다음 정보를 요약해주세요.

- 앱 접속: http://localhost:3000
- Mailhog: http://localhost:8025
- MinIO 콘솔: http://localhost:9001
- Prisma Studio 명령: `npm run db:studio`
