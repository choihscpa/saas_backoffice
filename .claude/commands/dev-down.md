---
description: 로컬 개발 환경 중지 (데이터는 보존)
allowed-tools: Bash(docker compose down)
---

로컬 Docker 서비스를 중지합니다. 데이터는 보존됩니다.

```
docker compose down
```

데이터까지 완전 삭제하려면 `docker compose down -v`를 사용하세요 (확인 후 실행).
