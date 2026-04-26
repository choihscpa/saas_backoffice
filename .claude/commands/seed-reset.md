---
description: DB 초기화 + 시드 재실행 (로컬 전용 — 운영 차단됨)
allowed-tools: Bash(npm run db:*), Bash(npx prisma:*)
---

로컬 DB를 초기화하고 시드를 재실행합니다.

⚠️ **사전 확인**: 운영 환경(`NODE_ENV=production`)에서는 절대 실행하지 마세요.

다음 절차를 따릅니다.

1. **현재 환경 확인**
   ```
   echo $DATABASE_URL
   ```
   `localhost`가 아니면 즉시 중단하고 사용자에게 보고합니다.

2. **사용자 확인**
   "로컬 DB의 모든 데이터가 삭제됩니다. 진행하시겠습니까?"라고 명시적으로 질문합니다.

3. **초기화 실행**
   ```
   npx prisma migrate reset --force --skip-seed
   ```

4. **시드 실행**
   ```
   npm run db:seed
   ```

5. **결과 보고**
   생성된 테스트 계정 정보를 다시 안내합니다.
