// 계약서 템플릿 메타데이터 — UI 폼 자동생성과 docx 변수 매핑에 사용
import { ContractType } from '@prisma/client'

export type FieldType = 'text' | 'number' | 'date' | 'textarea' | 'currency'

export type TemplateField = {
  name: string // {{변수명}} 의 변수명
  label: string // UI 라벨
  type: FieldType
  required: boolean
  group: string // 폼 그룹 분류
  placeholder?: string
  defaultValue?: string
  helpText?: string
}

export type TemplateMeta = {
  type: ContractType
  name: string
  version: string
  fileName: string // contract-templates/ 아래 파일명
  fields: TemplateField[]
}

// ─────────────────────────────────────────
// 공통 필드 (3개 양식 모두)
// ─────────────────────────────────────────
const COMMON_FIELDS: TemplateField[] = [
  { name: '회사명', label: '회사명 (본문)', type: 'text', required: true, group: '회사정보', placeholder: '예: 샘플전자' },
  { name: '계약일_년', label: '계약일 (년)', type: 'number', required: true, group: '계약일자', placeholder: '2026' },
  { name: '계약일_월', label: '계약일 (월)', type: 'number', required: true, group: '계약일자', placeholder: '4' },
  { name: '계약일_일', label: '계약일 (일)', type: 'number', required: false, group: '계약일자', placeholder: '26', helpText: '나중에 기입 가능 — 공란 시 "○○일"로 표시' },
  { name: '회사_상호', label: '회사 상호 (서명란)', type: 'text', required: true, group: '서명란', placeholder: '예: 주식회사 샘플전자' },
  { name: '회사_주소', label: '사무실 소재지', type: 'text', required: true, group: '서명란', placeholder: '예: 서울특별시 강남구 ...' },
  { name: '회사_대표이사', label: '대표이사', type: 'text', required: true, group: '서명란', placeholder: '예: 홍길동 (인)' },
]

// ─────────────────────────────────────────
// 계약서별 메타데이터
// ─────────────────────────────────────────
export const TEMPLATES: Record<ContractType, TemplateMeta> = {
  BOOKKEEPING: {
    type: 'BOOKKEEPING',
    name: '기장대리계약서',
    version: '2025년',
    fileName: '기장대리계약서_template.docx',
    fields: [
      ...COMMON_FIELDS,
      { name: '계약기간_년수', label: '계약 유효기간 (년)', type: 'number', required: true, group: '계약조건', defaultValue: '1', helpText: '예: 1 → 계약일로부터 1년' },
      { name: '해지통보_개월', label: '해지 통보 기한 (개월)', type: 'number', required: true, group: '계약조건', defaultValue: '2' },
      { name: '월정액보수', label: '월 기장료 (원)', type: 'currency', required: true, group: '용역보수', placeholder: '500,000' },
      { name: '월정액_지급일', label: '매월 지급일', type: 'number', required: true, group: '용역보수', placeholder: '25', helpText: '매월 N일까지 지급' },
      { name: '사무용비용_연간', label: '연간 사무용 비용 (원)', type: 'currency', required: true, group: '용역보수', placeholder: '100,000' },
    ],
  },

  TAX_ADJUSTMENT: {
    type: 'TAX_ADJUSTMENT',
    name: '세무조정계약서',
    version: '2025년',
    fileName: '세무조정계약서_template.docx',
    fields: [
      ...COMMON_FIELDS,
      { name: '기수', label: '사업연도 기수', type: 'number', required: true, group: '사업연도', placeholder: '15' },
      { name: '사업연도_시작', label: '사업연도 시작일', type: 'text', required: true, group: '사업연도', placeholder: '2026년 1월 1일' },
      { name: '사업연도_종료', label: '사업연도 종료일', type: 'text', required: true, group: '사업연도', placeholder: '2026년 12월 31일' },
      { name: '세무조정계산서_부수', label: '제출 부수', type: 'number', required: true, group: '제출조건', defaultValue: '3' },
      { name: '제출기한', label: '제출 마감일', type: 'text', required: true, group: '제출조건', placeholder: '2027년 3월 31일' },
      { name: '용역보수_한글', label: '용역보수 (한글 표기)', type: 'text', required: true, group: '용역보수', placeholder: '5,000,000' },
      { name: '용역보수_숫자', label: '용역보수 (숫자)', type: 'currency', required: true, group: '용역보수', placeholder: '5,000,000' },
    ],
  },

  SERVICE: {
    type: 'SERVICE',
    name: '용역계약서',
    version: '2025년 (재무자문/세무자문용)',
    fileName: '용역계약서_template.docx',
    fields: [
      ...COMMON_FIELDS,
      { name: '용역종류', label: '용역 종류', type: 'text', required: true, group: '용역내용', placeholder: '재무자문', helpText: '예: 재무자문, 세무자문, 가치평가' },
      { name: '용역내용', label: '용역 상세 내용', type: 'text', required: true, group: '용역내용', placeholder: '재무자문 용역' },
      { name: '용역범위_상세', label: '용역의 범위 (제2조)', type: 'textarea', required: true, group: '용역내용', helpText: '여러 줄 입력 가능. 줄바꿈은 항목으로 구분됨', placeholder: '① 재무 데이터 분석\n② 보고서 작성\n③ 월간 리포트' },
      { name: '용역수행방법', label: '업무처리 기준 및 방법', type: 'textarea', required: false, group: '용역내용', placeholder: '① 회사 자료 검토\n② 월 1회 정기 회의', helpText: '선택 사항 — 공란 시 계약서에서 해당 항목이 비어 표시됩니다' },
      { name: '계약시작일', label: '계약 시작일', type: 'text', required: true, group: '계약기간', placeholder: '2026년 5월 1일' },
      { name: '계약종료일', label: '계약 종료일', type: 'text', required: true, group: '계약기간', placeholder: '2026년 12월 31일' },
      { name: '용역보수_한글', label: '용역보수 (한글 표기)', type: 'text', required: true, group: '용역보수', placeholder: '10,000,000' },
      { name: '용역보수_숫자', label: '용역보수 (숫자)', type: 'currency', required: true, group: '용역보수', placeholder: '10,000,000' },
      { name: '착수금_지급일', label: '착수금 지급일', type: 'text', required: true, group: '대금지급', placeholder: '계약일로부터 14일 이내', helpText: '예: 계약일로부터 14일 이내 / 2026년 6월 30일까지' },
      { name: '착수금_금액', label: '착수금 금액 (원)', type: 'currency', required: true, group: '대금지급', placeholder: '3,000,000' },
      { name: '중도금_지급일', label: '중도금 지급일', type: 'text', required: false, group: '대금지급', placeholder: '2026년 8월 31일' },
      { name: '중도금_금액', label: '중도금 금액 (원)', type: 'currency', required: false, group: '대금지급', placeholder: '4,000,000' },
      { name: '잔금_지급일', label: '잔금 지급일', type: 'text', required: true, group: '대금지급', placeholder: '용역 완료 후 30일 이내', helpText: '예: 용역 완료 후 30일 이내 / 2026년 12월 31일까지' },
      { name: '잔금_금액', label: '잔금 금액 (원)', type: 'currency', required: true, group: '대금지급', placeholder: '3,000,000' },
    ],
  },

  EXTERNAL_AUDIT: {
    type: 'EXTERNAL_AUDIT',
    name: '외부감사계약서',
    version: '업로드',
    fileName: '', // 업로드 파일로 관리
    fields: [],
  },

  VOLUNTARY_AUDIT: {
    type: 'VOLUNTARY_AUDIT',
    name: '임의감사계약서',
    version: '업로드',
    fileName: '', // 업로드 파일로 관리
    fields: [],
  },
}

// ─────────────────────────────────────────
// 헬퍼
// ─────────────────────────────────────────
export function getTemplate(type: ContractType): TemplateMeta {
  return TEMPLATES[type]
}

export function getActiveTemplates(): TemplateMeta[] {
  return Object.values(TEMPLATES).filter((t) => t.fileName !== '')
}

// 폼에서 그룹별로 필드 묶기
export function groupFields(fields: TemplateField[]): Record<string, TemplateField[]> {
  const grouped: Record<string, TemplateField[]> = {}
  for (const f of fields) {
    if (!grouped[f.group]) grouped[f.group] = []
    grouped[f.group].push(f)
  }
  return grouped
}

export const CONTRACT_TYPE_LABEL: Record<ContractType, string> = {
  BOOKKEEPING: '기장대리',
  TAX_ADJUSTMENT: '세무조정',
  SERVICE: '용역 (재무자문/세무자문)',
  EXTERNAL_AUDIT: '외부감사',
  VOLUNTARY_AUDIT: '임의감사',
}
