---
description: 커밋 전 전체 검증 (typecheck + lint + build)
allowed-tools: Bash(npm run:*)
---

커밋 전 전체 코드 검증을 수행합니다.

다음 순서로 실행하고, 각 단계 결과를 보고합니다. 실패 시 즉시 중단하고 원인을 분석합니다.

1. **타입 체크**
   ```
   npm run typecheck
   ```

2. **린트**
   ```
   npm run lint
   ```

3. **Prisma 스키마 검증**
   ```
   npx prisma validate
   ```

4. **빌드 (선택, 마지막에 한 번)**
   ```
   npm run build
   ```

전부 통과하면 "✅ 모든 검증 통과 — 커밋 가능"을 출력합니다.
실패한 단계가 있으면 해당 에러를 분석하고 수정 방안을 제시합니다.
