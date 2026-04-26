---
description: Prisma 마이그레이션 생성 및 적용
argument-hint: <migration-name>
allowed-tools: Bash(npx prisma:*), Bash(npm run db:*), Read, Edit
---

Prisma 마이그레이션을 안전하게 생성합니다.

마이그레이션 이름: `$ARGUMENTS`

다음 순서로 진행하세요.

1. **현재 스키마 변경사항 확인**
   ```
   git diff prisma/schema.prisma
   ```
   변경사항이 없으면 사용자에게 알리고 중단합니다.

2. **변경사항 위험도 평가**
   다음 위험 패턴이 있으면 경고하고 사용자 확인을 받습니다.
   - `DROP TABLE` 또는 모델 삭제 → 데이터 손실
   - 컬럼명 변경 → 마이그레이션이 DROP + ADD로 처리되어 데이터 손실 가능
   - `NOT NULL` 추가 시 기본값 없음 → 기존 행 충돌
   - 외래키 추가 → 기존 데이터 무결성 검증 필요

3. **마이그레이션 생성**
   ```
   npx prisma migrate dev --name $ARGUMENTS
   ```

4. **생성된 SQL 검토**
   `prisma/migrations/<latest>/migration.sql`을 읽어 사용자에게 핵심 변경사항을 한국어로 요약합니다.

5. **시드 영향 확인**
   `prisma/seed/index.ts`가 변경된 스키마에 맞는지 확인합니다. 깨졌으면 수정합니다.

마이그레이션 이름이 비어있으면 사용자에게 의미 있는 이름을 요청하세요 (예: `add_contract_renewal_fields`).
