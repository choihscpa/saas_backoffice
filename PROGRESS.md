# 구현 현황 (PROGRESS)

> 새 세션 시작 시 이 파일을 먼저 읽고 작업에 들어갈 것.
> 구현 완료 시 해당 항목을 `[x]`로 업데이트.

---

## 환경 · 실행

```bash
# 의존성 노드 경로 (PATH에 npm/npx 없을 때)
NODE=/Users/solver/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/bin/node
PRISMA=node_modules/.bin/prisma

# 개발 서버
$NODE node_modules/.bin/turbo dev

# 타입 체크
$NODE node_modules/.bin/tsc -p apps/web/tsconfig.json --noEmit

# DB 마이그레이션
cd saas_backoffice && $NODE $PRISMA migrate dev --name <이름>
```

**미들웨어 위치 주의**: `apps/web/src/middleware.ts` (src/ 내부).
`apps/web/middleware.ts`에 두면 Next.js가 인식 못 함 — 이미 수정 완료.

---

## 모듈 1: Contract-to-Cash

### ✅ 완료된 기능

#### 기준정보 (Master Data)
| 기능 | 주요 파일 |
|------|-----------|
| 고객사 CRUD | `api/ctc/customers/route.ts`, `[id]/route.ts` |
| 상품 CRUD | `api/ctc/products/route.ts`, `[id]/route.ts` |
| 고객사·상품 목록 UI | `(dashboard)/ctc/master-data/` |
| Client 구분 | 내 거래처 / 타회계사 거래처 구분, 타회계사는 고객사명·담당회계사만 필수 |

**Customer 모델 필드**: id, ownershipType, name, bizRegNo, representative, businessType, businessItem, externalAccountantName, contactName, contactTitle, contactEmail, contactPhone, address, memo, isActive

#### 계약서 (Contract Draft)
| 기능 | 주요 파일 |
|------|-----------|
| 계약 목록 | `(dashboard)/ctc/contract-draft/ContractsClient.tsx` |
| 계약 신규 작성 (3단계 위저드) | `contract-draft/new/NewContractClient.tsx` |
| 계약 상세 / 수정 | `contract-draft/[id]/ContractDetailClient.tsx` |
| docx 다운로드 | `api/ctc/contracts/[id]/download/route.ts` |
| 계약 상태 ACTIVE 전환 버튼 | ContractDetailClient 내 `handleActivate()` |
| 결재 요청 모달 (결재자 선택) | ContractDetailClient 내 `ApprovalRequestModal` |
| 결재선 스테퍼 표시 | ContractDetailClient 내 `ApprovalStepper` |
| 서명란 마스터데이터 자동입력 | NewContractClient — 고객사 선택 시 `/api/ctc/customers/[id]` 호출 |
| **결재표지 작성** | `contract-draft/[id]/ApprovalCoverPanel.tsx` — 계약구분 체크박스, 별첨, 비고 |
| **독립성준수검토표 A/B/C** | `contract-draft/[id]/IndependenceReviewPanel.tsx` — 일반사항·A·B 탭 |

**Contract 상태 흐름**: `DRAFT → PENDING_APPROVAL → APPROVED → PENDING_SIGN → ACTIVE → EXPIRED/TERMINATED`

**결재표지 · 독립성준수검토표**:
- Contract에 `approvalCoverData Json?`, `independenceReviewData Json?` 필드 추가 (마이그레이션 `20260518...`)
- 계약 상세 페이지에 탭 3개: 📄 계약서 / 📋 결재표지 / 🔍 독립성준수검토표
- 독립성준수검토표: 감사회사 여부 + WSJ/Non-WSJ 선택 → A/B/C 유형 자동 결정
  - A: 감사하는 회사 대상 비감사업무 (Q01~Q04, Y=문제)
  - B: WSJ 업무 제공 시 위험평가 (적격성/업무수행/보고 섹션)
  - C: 용역참여자확인표 (항상 해당)

**계약서 템플릿** (`lib/contract-templates.ts`):
- `BOOKKEEPING` (기장대리), `TAX_ADJUSTMENT` (세무조정), `SERVICE` (용역)
- `EXTERNAL_AUDIT`는 fileName 비어 있어 비활성 상태
- `계약일_일` 필드: `required: false` (나중에 기입 가능)
- 서명란 3개: `회사_상호`, `회사_주소`, `회사_대표이사` — 고객사 선택 시 자동 채워짐

#### 계약 결재 (Approval)
| 기능 | 주요 파일 |
|------|-----------|
| 결재 요청 제출 (POST) | `api/ctc/contracts/[id]/approval/route.ts` |
| 결재 처리 APPROVE/REJECT (PATCH) | `api/ctc/contracts/[id]/approval/[approvalId]/route.ts` |
| 결재 대기 목록 (관리자용) | `api/ctc/approvals/route.ts`, `(dashboard)/ctc/contract-approval/` |
| 내 결재 수신함 (본인 결재 건) | `api/mypage/approvals/route.ts`, `(dashboard)/mypage/approvals/` |
| 결재자 후보 목록 | `api/ctc/approvers/route.ts` (MANAGER/ADMIN 사용자 반환) |

**결재 규칙**: 금액별 자동 규칙 없음 — 요청자가 결재자를 직접 지정 (순서대로 step 1, 2, ...).
REJECT 시 계약 → `DRAFT`, 나머지 PENDING → `REJECTED`.

#### 청구 일정 (Billing Schedule)
| 기능 | 주요 파일 |
|------|-----------|
| 계약별 청구 일정 조회 | `api/ctc/contracts/[id]/billing-schedules/route.ts` GET |
| 마일스톤 기반 청구 일정 생성 | `api/ctc/contracts/[id]/billing-schedules/route.ts` POST |
| 전체 청구 일정 목록 (필터·페이징) | `api/ctc/billing-schedules/route.ts` |
| 청구 일정 수정 (수금 처리 등) | `api/ctc/billing-schedules/[id]/route.ts` PATCH |
| 청구서 발행 + 이메일 발송 | `api/ctc/billing-schedules/[id]/invoice/route.ts` |
| 세금계산서 발행 요청 이메일 | `api/ctc/billing-schedules/[id]/tax-invoice/route.ts` |
| 청구 일정 관리 UI | `(dashboard)/ctc/billing/BillingClient.tsx` |
| 회계기간 기준정보 | `api/ctc/fiscal-periods/route.ts`, `(dashboard)/ctc/fiscal-periods/` |
| 회계기간별 미수금 관리 | `api/ctc/collection/route.ts`, `(dashboard)/ctc/collection/` |
| 내부정산 대상 계약 정보 | 계약별 타회계사·회사담당자·용역 정보 입력, 미수금 관리 표시 |
| 내부용역리스트 | `api/ctc/internal-services/route.ts`, `(dashboard)/ctc/internal-services/` |

**BillingSchedule 모델 주요 필드**: id, contractId, note(착수금/잔금 등), billingDate, amount, status, invoiceNo, invoiceSentAt, taxInvoiceNo, paidAmount, paidAt

**마일스톤 날짜 규칙** (POST body `dateRule`):
```json
{ "type": "contract_date" }
{ "type": "contract_date_plus_days", "days": 14 }
{ "type": "specific", "date": "2026-12-31" }
```

**BillingStatus 흐름**: `SCHEDULED → INVOICED → PAID` (중간: `PARTIALLY_PAID`, 연체: `OVERDUE`)

**세금계산서 이메일**: 외부 고객이 아닌 **내부 담당 직원**에게 발송 (공급가액/부가세 분리 표시, 처리 절차 안내 포함)

**내부정산 대상 계약**:
- 타회계사 거래처의 내부정산 기준 고객사명, 담당 회계사, 회사 담당자·이메일, 용역, 메모를 계약에 저장
- 미수금 관리에서 내부정산 정보를 함께 표시하고 고객사·회계사·담당자·용역명으로 검색 가능

**내부용역리스트**:
- 계약 없이 내부정산이 필요한 건을 의뢰회사, 평가대상회사, 담당회계사, 용역명, 용역기간, 내부정산금액, 상태로 관리
- 타회계사 거래처 Client와 연결 가능하며, 연결 시 의뢰회사·담당회계사 자동 입력

**미수금 관리 표시 범위**:
- `SCHEDULED` 상태 청구 일정도 `청구 예정`으로 표시하여 청구서 발행 전 과거/예정 청구내역이 누락되지 않도록 함

**summary_contract**:
- `FiscalPeriod` 모델 추가: code, name, startDate, endDate, status, isDefault
- 계약은 시작일, 청구 일정은 청구일 기준으로 회계기간에 자동 연결
- 계약 목록, 청구 일정, 미수금 관리에서 회계기간 필터 제공
- 회계기간 화면에서 연도별 계약현황·청구일정·수금관리·거래처별 계약현황 요약 제공
- 제안서 게시판은 제거됨 (Proposal/ProposalItem 모델 및 메뉴 삭제)

---

### ❌ 미구현 항목 (CTC)

| 항목 | 비고 |
|------|------|
| 계약 갱신 (Renewal) | 만료 D-30 알림 이메일 템플릿 `renewalAlertHtml()` 존재 (`lib/mail.ts`) |
| 외부감사 계약서 | `.hwp → .docx` 변환 필요, `EXTERNAL_AUDIT` 템플릿 비활성 |
| 결재 리마인더 Cron | 24시간 미응답 자동 재알림 — Vercel Cron 설정 필요 |
| 날인 프로세스 (`PENDING_SIGN`) | 전자서명 연동 미설계 |
| 수금 대사 · ERP 연동 | Phase 6 이후 |
| 청구서 PDF 생성 | `invoiceUrl` 필드 있으나 실제 PDF 미구현 |
| 연체 자동 감지 Cron | `OVERDUE` 상태 자동 전환 미구현 |

---

## 모듈 2: 경비청구 (Expense)

### 🚧 1차 뼈대 구현 중 — 월별 작업 · 카드내역 · 결의서 생성

| 기능 | 주요 파일 |
|------|-----------|
| 월별 경비작업 대시보드 | `(dashboard)/expense/monthly/`, `api/expense/monthly/route.ts` |
| 카드내역 CSV/XLS/XLSX 업로드·수기 등록·분류 | `(dashboard)/expense/statements/`, `api/expense/card-statements/`, `api/expense/card-statements/upload/route.ts` |
| 카드내역 경비분류 목록 관리 | `(dashboard)/expense/categories/`, `api/expense/categories/` |
| 카드내역 자동분류 규칙 관리 | `(dashboard)/expense/rules/`, `api/expense/classification-rules/` |
| 분류 항목 기반 결의서 생성 | `(dashboard)/expense/vouchers/`, `api/expense/vouchers/generate/route.ts` |
| 출장비 청구 작성·목록 | `(dashboard)/expense/travel-claims/new`, `(dashboard)/expense/travel-claims/list`, `api/expense/travel-claims/` |
| 경비집계표 다운로드·담당자 요청 메일 | `api/expense/summary/export/route.ts`, `api/expense/monthly/request/route.ts` |

**1차 구현 범위**:
- 카드사 자동 로그인/다운로드 전, 월별 업무흐름과 데이터 구조를 먼저 구현
- 신한/현대/BC, 법인/개인 카드 구분 저장
- 개인사용 제외, 경비분류, 지출결의서 항목 묶음 생성
- CSV/XLS/XLSX 업로드 파서 추가 완료 — 카드사 자동 다운로드는 이후 단계에서 추가
- 카드사 원천데이터에 공급가액·부가세가 없거나 잘못 들어온 경우 카드내역 화면에서 승인금액·공급가액·부가세를 수동 보정 가능
- 자동분류 규칙은 DB 규칙을 먼저 적용하고, 매칭 없을 때 기본 업종/가맹점명 키워드 규칙을 적용
- 기존 업로드 내역은 카드내역 화면의 `자동분류 재적용`으로 현재 규칙을 다시 반영 가능
- 카드내역 입력·자동분류 규칙에서 사용하는 경비분류 선택지는 `분류 > 분류목록`에서 표시명·사용여부·정렬순서·메모를 관리
- 경비집계표는 항목별분류, 카드사별분류, 상세내역 시트로 엑셀 다운로드 및 메일 첨부 가능
- 기간 기본값은 현재 월 기준으로 표시하며, 개인사용 내역은 가계부 구분으로 정리해 개인가계부 엑셀 다운로드/공유 가능
- 월별 경비작업 화면에서 연간 경비청구 보고를 제공: KPI, 월별 청구금액, 분류×카드 피벗 누계, 개인사용분 집계
- 연간경비요약의 분류×카드 피벗 누계에서 분류명·금액 클릭 시 조건별 상세 카드내역을 화면 내 드릴다운으로 확인 가능
- 연간경비요약의 상단 분류×카드·개인사용분 집계는 선택 월 기준, 하단 총 누계는 선택 연도 기준으로 분리
- 경비청구 업무 흐름은 `연간경비요약 → 카드내역 집계 → 경비청구 요청메일 → 지출결의서` 순서로 정리
- 개인카드와 개인사용분은 별도 개념이다. 개인카드는 경비청구 대상에 포함될 수 있고, `개인사용분` 상태로 표시한 내역만 경비청구에서 제외한다.
- 연간경비요약에 개인사용분 KPI와 개인사용분 집계를 추가하고, 경비청구 요청메일 화면에서 청구월의 분류·카드별 내역 확인 후 요청 메일 발송 가능
- 출장비 메뉴는 `출장비 청구`와 `출장비 청구목록`으로 분리. 목록에서 PDF 생성·다운로드·메일 발송·삭제 가능

### 출장비 청구 모듈 계획

> 사례 파일: `25년 1월_대구_출장비지출.xlsx`.
> 현재 확인 경로: `/Users/solver/Library/CloudStorage/OneDrive-공유라이브러리-onedrive/10. Project/14_Automate/04_SAAS/saas-backoffice/apps/web/template/25년 1월_대구_출장비지출.xlsx`.
> 양식은 사례 파일의 서식을 그대로 사용한다. 화면·PDF 표시에서 결재란 한글이 깨지는 경우 `표시` 시트를 기준으로 결재란 텍스트와 배치를 복원한다.

#### 핵심 요구사항

| 항목 | 계획 |
|------|------|
| 출장비 청구 양식 | 사례 엑셀 서식 유지: 지출결의서, 여비청구서, 업무출장명령서, 출장복명서 |
| 결재란 표시 | 현재 표시 화면에서 결재란 한글 깨짐 발생. `표시` 시트의 결재란을 참조해 화면/PDF에 반영 |
| 증빙 첨부 | 철도 영수증, 비행기 영수증, 하이패스 내역, 기타 교통·숙박 증빙 첨부 |
| 경비청구 분리 | 카드내역 또는 경비분류가 `TRAVEL`인 건은 일반 경비청구 지출결의서가 아니라 출장비 청구 대상으로 라우팅 |
| 처리 모듈 | 출장비로 분류된 비용은 `/expense/vouchers` 일반경비 생성에서 제외하고 출장비 모듈에서 정산·결재 처리 |
| 식대·일비·숙박비 | `정액표` 시트 기준. 직위 숫자와 갑지 여부에 따라 정액이 달라지며, 정액표는 사용자가 수정 가능 |
| PDF 저장 | 4개 서식 작성 완료 시 PDF로 생성·저장 |
| 메일 발송 | 생성된 PDF를 첨부해 여직원에게 `출장비청구요청 - 출장기간` 제목으로 발송 |
| 출장여비 청구서 입력 | 별도 일자별 입력 표로 작성. 정액표 기준 행 생성 후 일자·구분·실비·정액·청구금액을 수정 가능 |

#### 사례 파일 분석 결과

| 시트 | 사용 범위 | 병합 수 | 용도 |
|------|-----------|---------|------|
| 지출결의서 | `B1:J29` | 8 | 출장비 지출결의서 본문 |
| 여비청구서 | `A1:P37` | 11 | 교통비·숙박비·식비·일비 계산 |
| 업무출장명령서 | `A1:I37` | 24 | 출장 명령 정보 |
| 출장복명서 | `B2:K25` | 25 | 출장 결과 보고 |
| 정액표 | `A1:I25` | 14 | 직위·갑지/을지 기준 정액표 |
| 택시비 | `A1:K12` | 0 | 택시 카드내역 보조자료 |
| 표시 | `A1:J14` | 12 | 결재란 표시 기준 |

**결재란 표시 시트**
- 결재란 헤더는 `표시!A1:J2` 영역을 기준으로 복원한다.
- 주요 텍스트: `감사부`, `담당`, `담당회계사`, `감사부이사`, `사무국`, `부장`, `경영본부장`, `대표이사`.
- 결재 상태 표시는 `표시!E6:E7`의 `□`, `■` 값을 참조한다.
- 결재자/직책 보조값은 `표시!C12:D13`, `표시!G12:G13` 영역을 참조한다.

**정액표 구조**
- 국내출장비: `정액표!A5:I16`
- 해외출장비: `정액표!A17:I25`
- 직위는 `정액표!B6:B25`, 교통비 기준은 `C`, 숙박비는 `D:E`, 식비는 `F:G`, 일비는 `H` 열.
- 숙박비·식비는 갑지/을지 구분이 있으며, 일비는 직위별 1일당 금액이다.
- 예시 국내 담당회계사(`정액표!B11`): 갑지 숙박비 `75,000`, 을지 숙박비 `50,000`, 갑지 식비 `50,000`, 을지 식비 `30,000`, 일비 `30,000`.

#### 업무 흐름 초안

```
1. 카드내역 업로드·수기 등록 또는 출장비 직접 작성
2. 자동분류 규칙 또는 사용자가 `TRAVEL`로 분류
3. 일반 경비청구 생성 대상에서 제외
4. 출장비 청구 초안으로 이동
5. 지출결의서 입력값 작성
6. 여비청구서 금액 산정: 정액표의 직위 숫자·갑지 여부 기준
7. 업무출장명령서·출장복명서 자동 채움
8. 철도/항공/하이패스/기타 증빙 첨부
9. 4개 서식을 사례 양식 그대로 PDF 생성·저장
10. 여직원에게 PDF 첨부 메일 발송
```

#### 서식별 필드 매핑

##### 1. 지출결의서

| 필드 | 입력/자동화 기준 |
|------|------------------|
| 금액 | 여비청구서 총액 자동 입력 |
| 내역 | 사용자가 입력 |
| 출장사실 입증자료 내용 | `{기차표 or 항공 or 하이패스}` 중 선택/입력 |
| 담당회계사 | 기본값 `최형섭`, 수정 가능 |
| 거래처명 | 사용자가 입력 가능 |
| 업무내용 | 사용자가 입력 가능 |
| 총계약금액 | 계약서 모듈에서 선택 계약 정보로 자동 입력 |
| 계약일 | 계약서 모듈에서 선택 계약 정보로 자동 입력 |
| 업무기간 | 사용자가 입력 가능 |
| 청구일 | 작성일자 자동 입력 |
| 신청인 | 기본값 `감사 90부 최형섭 (인)`, 수정 가능 |

##### 2. 여비청구서

| 필드 | 입력/자동화 기준 |
|------|------------------|
| 숙박비 | `정액표` 시트 기준 자동 산정 |
| 식비 | `정액표` 시트 기준 자동 산정 |
| 일비 | `정액표` 시트 기준 자동 산정 |
| 일자별 행 | 화면의 `출장여비 청구서` 표에서 일자별로 항공·철도, 자동차/하이패스, 택시, 숙박비, 식비, 일비를 입력 |
| 직위 숫자 | 사용자가 선택/입력, 정액표 lookup 키 |
| 갑지 여부 | 사용자가 선택/입력, 정액표 lookup 키 |
| 총액 | 교통비·숙박비·식비·일비 등 여비청구서 합계 |
| 정액표 변경 | `정액표` 시트가 수정될 수 있으므로 금액은 하드코딩하지 않고 템플릿/DB 설정값으로 관리 |

##### 3. 업무출장명령서

| 필드 | 입력/자동화 기준 |
|------|------------------|
| 기업체명 | 지출결의서 `거래처명` |
| 출장지 | 사용자가 입력 |
| 출장기간 | 지출결의서 `업무기간` |
| 출장자성명 | 사용자가 입력 |
| 출장사유 | 지출결의서 `업무내용` |
| 기타사항 | 사용자가 입력 |

##### 4. 출장복명서

| 필드 | 입력/자동화 기준 |
|------|------------------|
| 출장기간 일자 | 지출결의서 `업무기간`의 시작일·종료일 |
| 소속부서 | 기본값 `90부`, 수정 가능 |
| 성명 | 업무출장명령서 `출장자성명` |
| 기업체명 | 업무출장명령서 `기업체명` |
| 출장지 | 업무출장명령서 `출장지` |
| 출장목적 | 업무출장명령서 `출장사유` |
| 수행내용 | 업무출장명령서 `출장사유` |
| 날짜 | 작성일 |
| 출장자 | 업무출장명령서 `출장자성명` |

#### 데이터 모델 설계 방향

**신규 모델 후보**
- `TravelClaim` — 출장비 청구 헤더
  - 신청자, 부서, 계약 ID, 거래처명, 업무내용, 업무기간 시작/종료일, 청구일, 담당회계사, 신청인, 출장지, 출장자성명, 기타사항, 상태, 총 청구금액, PDF URL, 메일 발송 정보
- `TravelClaimItem` — 교통비·숙박비·식대·일비·통행료 등 세부 항목
  - 항목유형, 사용일, 실비금액, 정액표 적용금액, 최종청구금액, 연결 카드내역, 증빙
- `TravelEvidence` — 출장 증빙
  - 증빙유형: `RAIL_RECEIPT`, `FLIGHT_RECEIPT`, `HIPASS_STATEMENT`, `OTHER`
  - 파일명, 파일 URL, 연결 항목, 업로드자
- `TravelAllowanceRate` 또는 설정 테이블 — 정액표
  - 직위 숫자, 갑지 여부, 숙박비, 식비, 일비, 적용 시작일, 활성 여부
- `TravelClaimPdf` 또는 `TravelClaim.generatedPdfUrl`
  - 4개 서식을 합친 PDF 저장 위치, 생성 시각, 생성자

**기존 모델 연계**
- `CardStatement.expenseCategory = TRAVEL`인 건은 일반 `ExpenseVoucher` 생성 후보에서 제외
- `CardStatement`에 `travelClaimItemId` 또는 별도 조인 테이블을 추가해 출장비 청구 항목과 연결
- `ExpenseVoucher.type = TRAVEL`은 유지하되, 실제 처리는 별도 `TravelClaim` 중심으로 하고 ERP 전송 시 필요하면 출장비 전용 voucher를 생성하거나 참조
- 계약 선택 시 `Contract.amount`, `Contract.startDate` 또는 계약일 관련 필드를 참조해 지출결의서 `총계약금액`, `계약일`에 반영

#### 정산 규칙 초안

| 구분 | 산정 방식 |
|------|-----------|
| 교통비 | 철도·항공·하이패스 등 증빙 또는 카드내역 실비 기준 |
| 숙박비 | `정액표` 시트의 직위 숫자·갑지 여부 기준 |
| 식비 | `정액표` 시트의 직위 숫자·갑지 여부 기준 |
| 일비 | `정액표` 시트의 직위 숫자·갑지 여부 기준 |
| 정액표 | 사례 엑셀의 `정액표` 시트가 기준이며 수정 가능해야 함 |
| 합계 | 여비청구서 총액을 지출결의서 금액으로 자동 반영 |

#### PDF·메일 처리

| 항목 | 계획 |
|------|------|
| PDF 생성 | 지출결의서, 여비청구서, 업무출장명령서, 출장복명서를 사례 양식 그대로 렌더링 후 하나의 PDF로 저장 |
| 저장 위치 | 스토리지 추상화(`lib/storage.ts`)로 `saas-reports` 또는 별도 출장비 경로에 저장 |
| 메일 제목 | `출장비청구요청 - {출장기간}` |
| 메일 수신자 | 여직원 이메일 입력 또는 관리자 설정값 사용 |
| 첨부파일 | 생성된 출장비 PDF |
| 발송 모듈 | 기존 `sendMail()`/첨부 메일 패턴 재사용 |

#### 구현 단계

##### Phase TR-A — 양식 분석·분리 라우팅
- [x] `25년 1월_대구_출장비지출.xlsx` 실제 파일 확인
- [x] 시트 목록 확인: 지출결의서, 여비청구서, 업무출장명령서, 출장복명서, 정액표, 택시비, 표시
- [x] `표시` 시트를 기준으로 결재란 한글 깨짐 수정 기준 확정
- [x] 사례 양식의 병합셀, 사용 범위, 주요 시트 좌표 1차 매핑
- [x] 사례 파일을 현재 작업 저장소의 `apps/web/template/`에 보관
- [x] `TRAVEL` 분류 카드내역을 일반 경비청구 생성에서 제외
- [ ] 출장비 청구 후보 목록 화면 설계: 기간, 신청자, 카드사, 가맹점, 금액, 증빙 상태
- [ ] 자동분류 규칙에 철도/항공/하이패스 키워드 보강

##### Phase TR-B — 출장비 청구 CRUD
- [x] `TravelClaim`, `TravelClaimItem`, `TravelEvidence`, 정액표 설정 스키마 추가 + 마이그레이션
- [x] `/api/expense/travel-claims` GET/POST
- [ ] `/api/expense/travel-claims/[id]` GET/PATCH/DELETE
- [x] 계약 검색/선택으로 총계약금액·계약일 자동 반영
- [x] 지출결의서 입력 UI: 내역, 입증자료, 담당회계사, 거래처명, 업무내용, 업무기간, 신청인
- [x] 업무출장명령서 입력 UI: 출장지, 출장자성명, 기타사항
- [x] 출장복명서 입력 UI: 기본 자동 채움값 확인·수정
- [x] 직위 숫자·갑지 여부 입력 UI
- [ ] `TRAVEL` 카드내역을 출장비 청구 항목으로 연결

##### Phase TR-C — 증빙 첨부
- [ ] 철도 영수증 첨부
- [ ] 비행기 영수증 첨부
- [ ] 하이패스 내역 첨부
- [ ] 항목별 증빙 누락 상태 표시
- [x] 스토리지 추상화(`lib/storage.ts`) 기반 업로드 API 처리

##### Phase TR-D — 정액표 산정
- [x] 사례 엑셀 `정액표` 시트 구조를 파싱해 초기 정액표 데이터 생성
- [x] 직위 숫자·갑지 여부 기준 숙박비·식비·일비 lookup 함수 추가
- [ ] 정액표 수정 화면 또는 관리자 설정 추가
- [x] 여비청구서 총액 계산 후 지출결의서 금액에 반영
- [ ] 계산 근거를 화면과 감사 로그에 남김

##### Phase TR-E — PDF 생성·저장
- [x] 사례 엑셀 양식을 기반으로 4개 서식 렌더링
- [x] 결재란은 `표시` 시트 참조값으로 렌더링해 한글 깨짐 방지
- [x] `lib/pdf.ts` 기반 HTML→PDF 변환 경로 확정
- [x] 생성 PDF를 스토리지에 저장하고 `TravelClaim`에 key 보관
- [x] PDF 다운로드 API 추가

##### Phase TR-F — 결재·메일·ERP 연계
- [ ] 출장비 결재 요청·승인·반려 API
- [ ] 기존 `ExpenseApproval` 패턴 재사용 또는 `TravelApproval` 분리 여부 결정
- [x] 여직원 이메일 수신자 입력
- [x] `출장비청구요청 - {출장기간}` 제목으로 PDF 첨부 메일 발송 API
- [ ] ERP 입력용 포맷 생성
- [ ] 승인 완료 시 카드내역 상태를 출장비 처리 완료로 전환

#### 확인 필요 사항

- 현재 작업 저장소(`/Users/solver/vscode/saas_backoffice`)에도 출장비 템플릿 파일을 복사해 관리할지 여부
- 계약일은 `Contract.startDate`를 쓸지 별도 계약 체결일 필드를 추가할지 여부
- 여직원 메일 수신자 기본값
- 하이패스 내역 첨부 단위: 월별 전체 내역인지 출장 건별 발췌인지
- 항공·철도 영수증 OCR 필요 여부
- 출장비 결재선이 일반 경비청구와 동일한지 여부

---

### 비즈니스 현황

#### 사용 카드사

| 카드사 | 유형 | 청구 대상 |
|--------|------|-----------|
| 현대카드 | 개인 | 개인청구 (비용 중 일부만 법인) |
| 신한카드 | 법인 | 법인 직접 청구 |
| 신한카드 | 개인 | 개인청구 (비용 중 일부만 법인) |
| BC카드 | 개인 | 개인청구 (비용 중 일부만 법인) |

> **핵심**: 개인카드 내역에는 집에서 쓴 개인비용이 섞여 있어, **법인청구 vs 개인사용** 구분이 필수.

#### 현재 업무 흐름

```
1. 카드사 홈페이지 → 승인번호 포함 내역 CSV 다운로드 (매월)
2. 경비분류(식대/교통비/접대비 등) 별로 건수 집계
3. ibcenter.kr 접속 → 지출결의서 직접 입력
   - 한 줄 = 분류별 묶음: "[개인카드] 식대 37건" 형식
4. 카드사 내역 파일을 증빙으로 첨부 + 추가 증빙 첨부
5. 결재 요청 → 승인 → ERP 반영
```

#### ibcenter.kr 지출결의서 입력 필드 매핑

| 필드명 | 설명 | 자동화 가능 여부 |
|--------|------|-----------------|
| 제목 | 예: "2026년 5월 경비청구" | ✅ 자동 생성 |
| 지출사유 | 자유 입력 | 수동 |
| 사번 | 신청자 사번 | ✅ 로그인 사용자 |
| 부서코드/명 | 신청자 부서 | ✅ 로그인 사용자 |
| 대변계정 | 고정값 (미지급금 등) | ✅ 기본값 설정 |
| 증빙일자 | 지출 발생일 | ✅ 카드내역에서 |
| 지출내역 | "[개인카드] 식대 37건" 형식 | ✅ 자동 생성 |
| 수량/단위/단가 | 건수 / 건 / 합산금액 | ✅ 자동 집계 |
| 공급가액/세액/조정금액 | 금액 분리 | ✅ 자동 계산 |
| 부서코드/명 (항목별) | 차변 부서 | ✅ 기본값 |
| 계정코드(차변) | 복리후생비/여비교통비 등 | 수동 또는 기본값 |
| 종속계정코드/명 | 세부 계정 | 수동 또는 기본값 |
| 거래처코드 | 개인카드 소지자 코드 등 | 수동 또는 기본값 |
| 차량비용구분 | 해당 시 선택 | 수동 |

---

### DB 스키마 변경 계획

#### 신규 모델: `CardStatement` (카드내역)

```prisma
model CardStatement {
  id              String         @id @default(cuid())
  importBatchId   String         // 일괄 업로드 묶음 ID
  userId          String         // 업로드한 사용자
  user            User           @relation(...)
  cardCompany     CardCompany    // HYUNDAI / SHINHAN / BC
  cardType        CardOwnerType  // CORPORATE / PERSONAL
  cardLast4       String?        // 카드번호 끝 4자리
  approvalNo      String?        // 승인번호 (증빙 핵심)
  usedAt          DateTime       // 사용일시
  merchantName    String         // 가맹점명
  amount          Decimal        // 승인금액
  isPersonalUse   Boolean        @default(false) // 개인사용 여부 (true=법인청구 제외)
  expenseCategory ExpenseCategory? // 경비분류
  period          String         // YYYY-MM
  expenseItemId   String?        // 지출결의서 항목에 묶인 경우
  memo            String?
  createdAt       DateTime       @default(now())

  @@map("card_statements")
}

enum CardCompany { HYUNDAI SHINHAN BC }
enum CardOwnerType { CORPORATE PERSONAL }
enum ExpenseCategory {
  MEAL          // 식대
  TRANSPORT     // 교통비
  ENTERTAINMENT // 접대비
  SUPPLIES      // 소모품비
  TRAVEL        // 출장비
  WELFARE       // 복리후생
  OTHER         // 기타
}
```

#### 기존 모델 보강

**`ExpenseVoucher`에 추가할 필드**:
- `title String` — 제목 ("2026년 5월 경비청구")
- `reason String?` — 지출사유
- `period String` — 이미 있음
- `creditAccount String?` — 대변계정 코드
- `debitAccountCode String?` — 차변 계정코드
- `subAccountCode String?` — 종속계정코드
- `vendorCode String?` — 거래처코드

**`ExpenseItem`에 추가할 필드**:
- `groupLabel String` — "[개인카드] 식대 37건"
- `expenseCategory ExpenseCategory?` — 경비분류
- `quantity Int @default(1)` — 수량 (건수)
- `unit String @default("건")` — 단위
- `unitPrice Decimal` — 단가
- `supplyAmount Decimal` — 공급가액
- `taxAmount Decimal @default(0)` — 세액
- `adjustAmount Decimal @default(0)` — 조정금액
- `vehicleExpenseType String?` — 차량비용구분
- `isPersonalUse Boolean @default(false)` — 개인비용 여부

---

### 메뉴 구조 (구현 대상)

```
/expense
  /expense/card-import      카드내역 업로드 (CSV 파일 업로드 + 파싱)
  /expense/statements       카드내역 분류 (법인/개인 구분, 경비분류 지정)
  /expense/vouchers         지출결의서 목록
  /expense/vouchers/new     지출결의서 작성 (카드내역에서 항목 선택 → 자동 그룹핑)
  /expense/vouchers/[id]    지출결의서 상세 (결재선, 증빙 첨부, ibcenter 입력화면 미리보기)
```

---

### 구현 단계

#### Phase A — 카드내역 임포트 (우선)
- [ ] `CardStatement` 모델 추가 + 마이그레이션
- [ ] 카드사별 CSV 파서 (`lib/expense-csv-parser.ts`)
  - 현대카드 개인: 컬럼 순서 및 인코딩 (EUC-KR) 처리
  - 신한카드 법인/개인: 컬럼 순서 처리
  - BC카드: 컬럼 순서 처리
- [ ] `/api/expense/card-statements/import` POST — CSV 업로드 + 파싱 + 저장
- [ ] `/api/expense/card-statements` GET — 목록 (기간·카드사·분류·법인/개인 필터)
- [ ] `/api/expense/card-statements/[id]` PATCH — 개인사용 토글, 경비분류 지정
- [ ] `CardImportPage` + `StatementsPage` UI

#### Phase B — 지출결의서 작성
- [ ] `ExpenseVoucher`, `ExpenseItem` 스키마 보강 + 마이그레이션
- [ ] `/api/expense/vouchers` POST/GET
- [ ] `/api/expense/vouchers/[id]` GET/PATCH/DELETE
- [ ] 지출결의서 작성 UI
  - 기간 선택 → 해당 월 카드내역 중 미분류·미묶음 건 표시
  - 경비분류별 체크박스로 묶음 항목 자동 생성
  - ibcenter 입력 필드 매핑 폼
- [ ] `VoucherDetailPage` — 결재선, 증빙 첨부

#### Phase C — 결재 + 증빙
- [ ] `/api/expense/vouchers/[id]/approval` POST — 결재 요청
- [ ] `/api/expense/vouchers/[id]/approval/[approvalId]` PATCH — 승인/반려
- [ ] 파일 첨부 (카드사 내역서 원본 + 기타 증빙)
- [ ] ibcenter 입력화면 미리보기 (복사 가능한 형식으로 출력)

#### Phase D — ibcenter 내보내기
- [ ] 지출결의서 → ibcenter 입력 포맷 출력 (화면 표시 + 복사)
  - 각 항목을 ibcenter 행 단위로 정렬
  - ERP 전송 기록 (`erpVoucherNo`, `erpSentAt`)

---

### 카드사 CSV 포맷 파악 필요 항목

실제 구현 전 각 카드사 CSV 샘플 필요:
- **현대카드 개인**: 인코딩(EUC-KR 가능), 컬럼순서(승인일자/승인번호/가맹점명/금액)
- **신한카드 법인**: 사용일/승인번호/가맹점/이용금액
- **신한카드 개인**: 법인카드와 컬럼 동일 여부
- **BC카드**: 승인일/승인번호/가맹점/금액

> CSV 샘플 파일 제공 시 파서 정확도 높일 수 있음.

---

## 모듈 3: 내부자금대장

### ❌ 전체 미구현

DB 모델은 있음: `FundBalance`, `FundTransaction`, `InternalSettlement`.
API Route, UI 모두 없음.

---

## 관리자 (Admin)

### ✅ 완료

| 기능 | 파일 |
|------|------|
| 사용자 목록 / 생성 / 수정 / 비활성화 | `api/admin/users/`, `(dashboard)/admin/users/` |
| 부서 CRUD | `api/admin/departments/`, `(dashboard)/admin/departments/` |

---

## 공통 인프라

### ✅ 완료

| 항목 | 파일 | 비고 |
|------|------|------|
| JWT 인증 미들웨어 | `src/middleware.ts` | `x-user-id`, `x-user-role`, `x-user-dept` 헤더 주입 |
| 로그인 / 로그아웃 | `api/auth/login`, `api/auth/logout` | httpOnly 쿠키 `session` |
| 감사 로그 | `lib/audit.ts` | `writeAuditLog()` |
| 이메일 추상화 | `lib/mail.ts` | `MAIL_PROVIDER=smtp|resend` |
| 청구서 번호 채번 | `lib/billing-numbering.ts` | `INV-YYYYMM-NNNN` |
| 계약 번호 채번 | `lib/contract-numbering.ts` | 별도 패턴 |
| docx 렌더링 | `lib/contract-renderer.ts` | `{{변수명}}` 치환 |
| UI 컴포넌트 | `components/ui/` | Badge, Button, Input, Modal, Select, Toast, ConfirmDialog, Pagination |

### 이메일 템플릿 (`lib/mail.ts`)
- `approvalRequestHtml()` — 결재 요청
- `invoiceHtml()` — 청구서 발송 (고객사 담당자 수신)
- `taxInvoiceRequestHtml()` — 세금계산서 발행 요청 (내부 직원 수신)
- `renewalAlertHtml()` — 계약 만료 알림

---

## DB 스키마 핵심 포인트

```
NumberingSequence — 채번용. id = 'INV-YYYYMM' 형식으로 사용
ContractTemplate  — 업로드된 docx 파일 경로 저장
BillingSchedule.note — 착수금/잔금 등 항목 라벨 (nullable)
```

**마이그레이션 이력 요약**:
- 최초 스키마 + 시드 데이터
- `add_note_to_billing_schedule` — BillingSchedule에 note 필드 추가 (2026-05-14)

---

## API 패턴 (반드시 준수)

```ts
export async function POST(req: NextRequest) {
  // 1. 인증
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  // 2. 권한
  if (!hasRole(user.role, 'MANAGER')) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  // 3. Zod 검증
  const body = await req.json().catch(() => null)
  const parsed = Schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })

  // 4. 비즈니스 로직 (트랜잭션)
  // 5. writeAuditLog()
  // 6. NextResponse.json({ data: result })
}
```

**Role 계층**: `ADMIN > MANAGER > MEMBER > VIEWER`
`hasRole(role, 'MANAGER')` = MANAGER 이상 전체 허용

---

## 다음 작업 권장 순서

1. **연체 Cron** — `SCHEDULED` 상태 중 billingDate 경과 건을 `OVERDUE`로 자동 전환
2. **계약 갱신 알림** — 만료 D-30 이메일 (`renewalAlertHtml` 이미 있음)
3. **외부감사 계약서** — docx 변환 후 `EXTERNAL_AUDIT` 템플릿 활성화
4. **경비청구 모듈** — `ExpenseVoucher` 기반, Approval 패턴 동일하게 적용. 출장비는 `25년 1월_대구_출장비지출.xlsx` 양식 분석 후 별도 `TravelClaim` 흐름으로 분리
5. **내부자금대장** — `FundBalance`, `FundTransaction` 기반

---

## 테스트 계정

비밀번호 전체 공통: `Password1!`

| 역할 | 이메일 |
|------|--------|
| ADMIN | admin@example.com |
| MANAGER | manager.mgt@example.com |
| MEMBER | member.sales1@example.com |
| VIEWER | ceo@example.com |
