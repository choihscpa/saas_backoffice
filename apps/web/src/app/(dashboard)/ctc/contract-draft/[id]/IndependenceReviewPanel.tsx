'use client'

import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useEffect, useState } from 'react'
import { IndependenceReviewPreview } from './IndependenceReviewPreview'

type YNA = 'Y' | 'N' | 'NA' | ''
type YN = 'Y' | 'N' | ''

// WSJ 업무 종류
export const WSJ_TYPES = [
  { key: 'WSJ_희생조사보고서', label: '회생, 조사보고서' },
  { key: 'WSJ_미래가치평가', label: '미래가치평가' },
  { key: 'WSJ_상증평가', label: '상증법평가 (이익추정 포함)' },
  { key: 'WSJ_자산부채실사', label: '자산부채실사 (기업가치 확인)' },
  { key: 'WSJ_가치평가', label: '가치평가 (무형자산, 비상장주식, 영업권 등)' },
  { key: 'WSJ_합병비율평가', label: '합병비율평가' },
  { key: 'WSJ_사업타당성평가', label: '사업타당성평가' },
  { key: 'WSJ_영업양수도검토', label: '영업양수도 적정성검토' },
  { key: 'WSJ_현물출자조사보고서', label: '현물출자 조사보고서' },
  { key: 'WSJ_기타', label: '기타 주관적 판단 반영 업무' },
] as const

// Non-WSJ 업무 종류
export const NONWSJ_TYPES = [
  { key: 'NWSJ_상증평가', label: '상증법평가 (이익추정 없는 경우)' },
  { key: 'NWSJ_자산부채실사', label: '자산부채실사 (단순 확인)' },
  { key: 'NWSJ_투자자금실사', label: '투자자금실사' },
  { key: 'NWSJ_합의된절차보고서', label: '합의된절차보고서' },
  { key: 'NWSJ_기업가치계산보고서', label: '기업가치계산보고서' },
  { key: 'NWSJ_세무조정계산서', label: '세무조정계산서' },
  { key: 'NWSJ_세무기타', label: '세무기타 (세무조사, 세무자문, 세무고문 — 보고서 미발행)' },
  { key: 'NWSJ_회계기타', label: '회계기타 (회계자문, 회계고문 — 보고서 미발행)' },
  { key: 'NWSJ_원가배분', label: '원가배분' },
  { key: 'NWSJ_재무제표작성지원', label: '재무제표작성지원' },
  { key: 'NWSJ_MA인수자문', label: 'M&A 등 인수자문' },
  { key: 'NWSJ_기타', label: '기타 업무' },
] as const

// Section A 질문 (Y = 독립성 문제 / N/NA = 정상)
export const SECTION_A_QUESTIONS = [
  {
    key: 'A_Q01',
    label:
      '① 당 법인은 감사하는 회사에 대하여 감사계약체결 기간 중에 법령에서 금지하는 비감사업무(회계기록 작성, 내부감사 대행, 재무정보체제 구축·운영, 자산매도·매수 관련 업무 등)를 제공하려고 하는가?',
    hint: 'Y → 독립성 문제 (계약 재검토 필요)',
  },
  {
    key: 'A_Q02',
    label:
      '② 당 법인은 감사하는 회사에 대하여 비감사업무 수행 전 감사(감사위원회)와 협의하지 못하였거나, 이해상충 소지가 높은 업무에 대한 동의를 얻지 못하였는가?',
    hint: 'Y → 절차 이행 필요',
  },
  {
    key: 'A_Q03',
    label:
      '③ 감사(감사위원회)와의 협의사항 및 동의 관련 사항을 문서화하지 못하였는가? (보존기간 8년)',
    hint: 'Y → 문서화 필요',
  },
  {
    key: 'A_Q04',
    label:
      '④ 당 법인은 감사하는 회사에 대하여 윤리기준(290)에서 금지하는 비감사업무(경영의사결정 역할, 자산 보관, 직원 파견 등)를 제공하려고 하는가?',
    hint: 'Y → 독립성 문제 (계약 재검토 필요)',
  },
] as const

// Section B — I. 적격성 질문 (Y = 위험)
export const SECTION_B_I_QUESTIONS = [
  {
    key: 'B_Q1_1',
    label: '1. 평가업무 수행 시 공정성, 객관성 및 정당한 주의의무를 유지하지 아니하고 업무를 수행하였는가?',
    hint: 'Y → 위험',
  },
  {
    key: 'B_Q1_2',
    label: '2. 평가과정에서 획득한 정보와 결과를 정당한 사유 없이 누설하거나 목적 외 사용하였는가?',
    hint: 'Y → 위험',
  },
  {
    key: 'B_Q1_3',
    label: '3. 성공보수조건으로 외부평가계약을 체결하였는가?',
    hint: 'Y → 위험',
  },
  {
    key: 'B_Q1_4',
    label: '4. 수행하려는 비감사업무가 위험이 높은 용역(사업타당성검토, 고평가 자산 등)에 해당하는가?',
    hint: 'Y → 위험 (추가 절차 필요)',
  },
] as const

// Section B — II. 업무수행 질문 (Y = 정상 / N = 위험)
export const SECTION_B_II_QUESTIONS = [
  { key: 'B_Q2_1', label: '1. 내부 승인이 이루어진 계약서에 따라 계약체결을 완료하였는가?' },
  { key: 'B_Q2_2', label: '2. 평가 대상자산을 실지조사 등으로 확인하였는가?' },
  { key: 'B_Q2_3', label: '3. 공정시장가치(FMV) 원칙 적용 및 부적절한 평가 사례를 회피하고 있는가?' },
  { key: 'B_Q2_4', label: '4. 타전문가 업무 활용 시 가정·방법의 적정성을 검토하였는가?' },
  { key: 'B_Q2_5', label: '5. 타전문가의 적격성과 객관성을 평가하였는가?' },
  { key: 'B_Q2_6', label: '6. 타전문가 업무 인용 시 동의를 받고 문서화하였는가?' },
  { key: 'B_Q2_7', label: '7. 회사 제시 기초자료의 객관성·적정성을 확인하기 위해 상당한 주의를 기울였는가?' },
  { key: 'B_Q2_8', label: '8. 가정·기초변수가 합리적 근거에 기반하며 부적절한 평가 사례를 회피하고 있는가?' },
  { key: 'B_Q2_9', label: '9. 대상자산 특성을 고려한 평가접근법을 사용하며 부적절한 사례를 회피하고 있는가?' },
  { key: 'B_Q2_10', label: '10. 가치 조정(유동성 할인, 지배력 할증, 전환증권 등) 필요 여부를 고려하였는가?' },
  { key: 'B_Q2_11', label: '11. 최근 거래가격·과거 평가실적과 비교 검토 및 가치 조정 여부를 고려하였는가?' },
] as const

// Section B — III. 보고 질문 (Y = 정상 / N = 위험)
export const SECTION_B_III_QUESTIONS = [
  { key: 'B_Q3_1', label: '1. 평가의견서에 이용자가 이해할 수 있도록 충분한 정보를 제공하였는가?' },
  { key: 'B_Q3_2', label: '2. 수행 절차 등의 문서화가 이루어지고 담당이사의 검토가 이루어졌는가?' },
] as const

// Section B — IV. 기타 질문 (Y = 정상 / N = 위험 / N/A = 해당없음)
export const SECTION_B_IV_QUESTIONS = [
  { key: 'B_Q4_1', label: '1. 부동산에 대한 평가를 할 때 실지조사에 의하여 대상자산을 확인하였으며 부적절한 평가사례를 회피하고 있는가?' },
  { key: 'B_Q4_2', label: '2. 부동산에 대한 평가시 선순위 채권자유무, 완성된 건물인지 여부 등 대상자산의 가치에 영향을 줄 수 있는 사유가 있는지를 확인하여 평가에 반영하였는가?' },
  { key: 'B_Q4_3', label: '3. 토지의 평가는 유사 표준지의 공시지가를 이용하여 지가변동률·물가상승률 등을 종합적으로 참고하여 평가하였는가?' },
  { key: 'B_Q4_4', label: '4. 건물의 평가는 자산접근법 또는 시장접근법을 우선 고려하였으며 이익접근법 사용 시 그 근거를 문서화하였는가?' },
  { key: 'B_Q4_5', label: '5. 건설중인 건물·설치중인 기계장치에 대한 가치평가 시 자산접근법을 우선 고려하였으며 다른 방법 사용 시 근거를 문서화하였는가?' },
  { key: 'B_Q4_6', label: '6. 산림의 평가는 임지와 입목을 구분하여 평가하였는가?' },
  { key: 'B_Q4_7', label: '7. 임지는 토지평가방법, 입목은 자산접근법 또는 시장접근법으로 적용하였는가?' },
  { key: 'B_Q4_8', label: '8. 광산이나 유전광구 등 자원관련 자산 평가 시 관련 업계의 일반적인 평가·보고기준에 따라 업무를 수행하였는가?' },
  { key: 'B_Q4_9', label: '9. 채권에 대한 평가 시 연체발생여부, 채권 발행인의 재무상태 등을 고려한 원리금 상환가능성을 고려하였는가?' },
  { key: 'B_Q4_10', label: '10. 특허를 포함한 지적재산권에 대한 평가 시 관련법상 인정되는 존속기간 등을 고려하였는가?' },
] as const

export type IndependenceReviewData = {
  // I. 일반사항
  targetCompany: string       // 용역대상회사
  targetPeriod: string        // 용역대상기간
  serviceIsWSJ: boolean | null // 업무 유형 (WSJ vs Non-WSJ)
  wsjTypes: string[]          // 선택된 WSJ 업무 유형
  wsjOtherNote: string        // WSJ 기타 세부내용
  nonWsjTypes: string[]       // 선택된 Non-WSJ 업무 유형
  nonWsjOtherNote: string     // Non-WSJ 기타 세부내용
  requesterIsAuditCompany: boolean | null  // 의뢰회사 감사여부
  requesterRelation: string               // 의뢰회사 관계 (*1, *2)
  requesterAuditType: string              // 의뢰회사 감사하는 회사 종류
  targetIsAuditCompany: boolean | null    // 대상회사 감사여부
  targetRelation: string                  // 대상회사 관계
  targetAuditType: string                 // 대상회사 감사하는 회사 종류
  reportDate: string          // 용역보고서 일자
  manager: string             // 담당이사
  participants: string        // 용역참여공인회계사
  conflictOfInterest: YN      // 이해상충 여부
  disclosure: YN              // 공시 여부

  // 검토표 유형 (자동 결정)
  sectionTypes: ('A' | 'B' | 'C')[]

  // Section A 답변 (A_Q01 ~ A_Q04)
  sectionA: Record<string, YNA>
  sectionASignDate: string

  // Section B 답변
  sectionB: Record<string, YNA>
  sectionBSignDate: string
}

const DEFAULT_DATA: IndependenceReviewData = {
  targetCompany: '',
  targetPeriod: '',
  serviceIsWSJ: null,
  wsjTypes: [],
  wsjOtherNote: '',
  nonWsjTypes: [],
  nonWsjOtherNote: '',
  requesterIsAuditCompany: null,
  requesterRelation: '',
  requesterAuditType: '',
  targetIsAuditCompany: null,
  targetRelation: '',
  targetAuditType: '',
  reportDate: '',
  manager: '',
  participants: '',
  conflictOfInterest: '',
  disclosure: '',
  sectionTypes: [],
  sectionA: {},
  sectionASignDate: '',
  sectionB: {
    // I. 적격성: 모두 N
    B_Q1_1: 'N', B_Q1_2: 'N', B_Q1_3: 'N', B_Q1_4: 'N',
    // II. 업무수행: 1번만 Y, 나머지 N/A
    B_Q2_1: 'Y',
    B_Q2_2: 'NA', B_Q2_3: 'NA', B_Q2_4: 'NA', B_Q2_5: 'NA',
    B_Q2_6: 'NA', B_Q2_7: 'NA', B_Q2_8: 'NA', B_Q2_9: 'NA', B_Q2_10: 'NA', B_Q2_11: 'NA',
    // III. 보고: 모두 Y
    B_Q3_1: 'Y', B_Q3_2: 'Y',
    // IV. 기타: 모두 N/A
    B_Q4_1: 'NA', B_Q4_2: 'NA', B_Q4_3: 'NA', B_Q4_4: 'NA', B_Q4_5: 'NA',
    B_Q4_6: 'NA', B_Q4_7: 'NA', B_Q4_8: 'NA', B_Q4_9: 'NA', B_Q4_10: 'NA',
  },
  sectionBSignDate: '',
}

type ContractInfo = {
  customer: { name: string }
  startDate: string
  endDate: string
  independenceReviewData: IndependenceReviewData | null
}

type Props = {
  contractId: string
  contract: ContractInfo
  onSaved: () => void
}

function YNASelect({
  value,
  onChange,
  includeNA = false,
}: {
  value: YNA | YN
  onChange: (v: YNA | YN) => void
  includeNA?: boolean
}) {
  const options: { v: string; label: string; color: string }[] = [
    { v: '', label: '선택', color: 'text-gray-400' },
    { v: 'Y', label: 'Y', color: 'text-red-600 font-bold' },
    { v: 'N', label: 'N', color: 'text-emerald-600 font-bold' },
    ...(includeNA ? [{ v: 'NA', label: 'N/A', color: 'text-gray-500' }] : []),
  ]
  return (
    <select
      className="rounded border border-gray-300 px-2 py-1 text-sm focus:border-blue-500 focus:outline-none"
      value={value}
      onChange={(e) => onChange(e.target.value as YNA | YN)}
    >
      {options.map((o) => (
        <option key={o.v} value={o.v} className={o.color}>
          {o.label}
        </option>
      ))}
    </select>
  )
}

function SectionHeader({ title }: { title: string }) {
  return (
    <div className="mt-6 border-l-4 border-blue-600 bg-blue-50 px-4 py-2 text-sm font-bold text-blue-900">
      {title}
    </div>
  )
}

function QuestionRow({
  label,
  hint,
  value,
  onChange,
  includeNA = false,
}: {
  label: string
  hint?: string
  value: YNA | YN
  onChange: (v: YNA | YN) => void
  includeNA?: boolean
}) {
  const isRisk =
    (value === 'Y' && hint?.includes('위험')) ||
    (value === 'Y' && hint?.includes('문제')) ||
    (value === 'N' && !hint)

  return (
    <div
      className={`flex items-start justify-between gap-3 rounded p-3 text-sm ${
        isRisk ? 'bg-red-50' : 'bg-white'
      } border border-gray-100`}
    >
      <div className="flex-1">
        <div className="text-gray-800">{label}</div>
        {hint && <div className="mt-0.5 text-xs text-gray-400">{hint}</div>}
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <YNASelect value={value} onChange={onChange} includeNA={includeNA} />
        {isRisk && (
          <span className="rounded bg-red-100 px-1.5 py-0.5 text-xs text-red-600">⚠ 검토필요</span>
        )}
      </div>
    </div>
  )
}

export function IndependenceReviewPanel({ contractId, contract, onSaved }: Props) {
  const toast = useToast()
  const [data, setData] = useState<IndependenceReviewData>(DEFAULT_DATA)
  const [saving, setSaving] = useState(false)
  const [activeSection, setActiveSection] = useState<'general' | 'A' | 'B'>('general')
  const [showPreview, setShowPreview] = useState(false)

  useEffect(() => {
    const base: IndependenceReviewData = {
      ...DEFAULT_DATA,
      targetCompany: contract.customer.name,
      targetPeriod: `${format(new Date(contract.startDate), 'yyyy.MM.dd', { locale: ko })} ~ ${format(new Date(contract.endDate), 'yyyy.MM.dd', { locale: ko })}`,
    }
    if (contract.independenceReviewData) {
      setData({ ...base, ...contract.independenceReviewData })
    } else {
      setData(base)
    }
  }, [contract])

  // 검토표 유형 자동 결정 — C는 비감사회사 + Non-WSJ 조합에서만 작성
  const computedSections = (() => {
    const sections: ('A' | 'B' | 'C')[] = []
    const isAudit = data.requesterIsAuditCompany === true || data.targetIsAuditCompany === true
    if (isAudit) sections.push('A')
    if (data.serviceIsWSJ === true) sections.push('B')
    if (!isAudit && data.serviceIsWSJ === false) sections.push('C')
    return sections
  })()

  function update<K extends keyof IndependenceReviewData>(key: K, value: IndependenceReviewData[K]) {
    setData((prev) => ({ ...prev, [key]: value }))
  }

  function toggleWSJ(key: string) {
    setData((prev) => ({
      ...prev,
      wsjTypes: prev.wsjTypes.includes(key)
        ? prev.wsjTypes.filter((t) => t !== key)
        : [...prev.wsjTypes, key],
    }))
  }

  function toggleNonWSJ(key: string) {
    setData((prev) => ({
      ...prev,
      nonWsjTypes: prev.nonWsjTypes.includes(key)
        ? prev.nonWsjTypes.filter((t) => t !== key)
        : [...prev.nonWsjTypes, key],
    }))
  }

  function setAnswerA(key: string, val: YNA) {
    setData((prev) => ({ ...prev, sectionA: { ...prev.sectionA, [key]: val } }))
  }

  function setAnswerB(key: string, val: YNA) {
    setData((prev) => ({ ...prev, sectionB: { ...prev.sectionB, [key]: val } }))
  }

  async function handleSave() {
    const saveData: IndependenceReviewData = { ...data, sectionTypes: computedSections }
    setSaving(true)
    try {
      const res = await fetch(`/api/ctc/contracts/${contractId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ independenceReviewData: saveData }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '저장 실패')
        return
      }
      toast.success('독립성준수검토표가 저장되었습니다')
      onSaved()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setSaving(false)
    }
  }

  const sectionTabs = [
    { key: 'general', label: 'Ⅰ. 일반사항' },
    ...(computedSections.includes('A') ? [{ key: 'A', label: 'A – 독립성준수검토표' }] : []),
    ...(computedSections.includes('B') ? [{ key: 'B', label: 'B – 위험평가검토표' }] : []),
  ] as { key: 'general' | 'A' | 'B'; label: string }[]

  // 검토표 유형 배지
  const sectionBadge = computedSections.filter((s) => s !== 'C')

  return (
    <div className="space-y-4">
      {/* 유형 표시 */}
      <div className="flex items-center gap-2 rounded-md border border-blue-100 bg-blue-50 p-3 text-sm">
        <span className="font-semibold text-blue-800">적용 검토표:</span>
        {computedSections.map((s) => (
          <span
            key={s}
            className={`rounded px-2 py-0.5 text-xs font-bold ${
              s === 'A'
                ? 'bg-emerald-100 text-emerald-800'
                : s === 'B'
                  ? 'bg-orange-100 text-orange-800'
                  : 'bg-gray-100 text-gray-700'
            }`}
          >
            {s === 'A'
              ? 'A – 독립성준수검토표'
              : s === 'B'
                ? 'B – 위험평가검토표'
                : 'C – 용역참여자확인표'}
          </span>
        ))}
        {sectionBadge.length === 0 && (
          <span className="text-gray-500">C – 용역참여자확인표만 해당 (일반사항 먼저 입력하세요)</span>
        )}
      </div>

      {/* 섹션 탭 */}
      <div className="flex border-b border-gray-200">
        {sectionTabs.map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveSection(tab.key)}
            className={`px-4 py-2 text-sm font-medium ${
              activeSection === tab.key
                ? 'border-b-2 border-blue-700 text-blue-700'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* ─── I. 일반사항 ─── */}
      {activeSection === 'general' && (
        <div className="space-y-4">
          <SectionHeader title="Ⅰ. 일반사항" />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">용역대상회사 <span className="text-red-500">*</span></label>
              <input
                className="form-input"
                value={data.targetCompany}
                onChange={(e) => update('targetCompany', e.target.value)}
                placeholder="용역을 제공할 대상회사"
              />
            </div>
            <div>
              <label className="form-label">용역대상기간 <span className="text-red-500">*</span></label>
              <input
                className="form-input"
                value={data.targetPeriod}
                onChange={(e) => update('targetPeriod', e.target.value)}
                placeholder="예: 2026.01.01 ~ 2026.12.31"
              />
            </div>
            <div>
              <label className="form-label">담당이사 <span className="text-red-500">*</span></label>
              <input
                className="form-input"
                value={data.manager}
                onChange={(e) => update('manager', e.target.value)}
                placeholder="담당이사 성명"
              />
            </div>
            <div>
              <label className="form-label">용역참여공인회계사 <span className="text-red-500">*</span></label>
              <input
                className="form-input"
                value={data.participants}
                onChange={(e) => update('participants', e.target.value)}
                placeholder="성명 (쉼표 구분 시 여러 명 입력 가능)"
              />
            </div>
            <div>
              <label className="form-label">용역보고서 일자</label>
              <input
                type="date"
                className="form-input"
                value={data.reportDate}
                onChange={(e) => update('reportDate', e.target.value)}
              />
            </div>
          </div>

          {/* 이해상충·공시 */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">이해상충(Conflict) 여부</label>
              <select
                className="form-input"
                value={data.conflictOfInterest}
                onChange={(e) => update('conflictOfInterest', e.target.value as YN)}
              >
                <option value="">선택</option>
                <option value="Y">Y — 있음</option>
                <option value="N">N — 없음</option>
              </select>
            </div>
            <div>
              <label className="form-label">공시 여부</label>
              <select
                className="form-input"
                value={data.disclosure}
                onChange={(e) => update('disclosure', e.target.value as YN)}
              >
                <option value="">선택</option>
                <option value="Y">Y — 해당</option>
                <option value="N">N — 비해당</option>
              </select>
            </div>
          </div>

          {/* 용역 유형 선택 */}
          <SectionHeader title="용역의 종류" />
          <div className="flex gap-4">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="serviceType"
                checked={data.serviceIsWSJ === true}
                onChange={() => update('serviceIsWSJ', true)}
              />
              <span className="text-sm font-medium">WSJ 업무 (#1) — 주관적 판단이 반영된 업무</span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="radio"
                name="serviceType"
                checked={data.serviceIsWSJ === false}
                onChange={() => update('serviceIsWSJ', false)}
              />
              <span className="text-sm font-medium">Non-WSJ 업무 (#2) — 누가 해도 동일한 결과</span>
            </label>
          </div>

          {data.serviceIsWSJ === true && (
            <div className="rounded border border-gray-200 bg-gray-50 p-3">
              <div className="mb-2 text-xs font-semibold text-gray-600">WSJ 업무 종류 (해당 항목 선택)</div>
              <div className="grid grid-cols-2 gap-1.5">
                {WSJ_TYPES.map(({ key, label }) => (
                  <label key={key} className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4"
                      checked={data.wsjTypes.includes(key)}
                      onChange={() => toggleWSJ(key)}
                    />
                    <span className="text-sm text-gray-700">{label}</span>
                  </label>
                ))}
              </div>
              {data.wsjTypes.includes('WSJ_기타') && (
                <input
                  className="form-input mt-2"
                  placeholder="기타 WSJ 업무 내용"
                  value={data.wsjOtherNote}
                  onChange={(e) => update('wsjOtherNote', e.target.value)}
                />
              )}
            </div>
          )}

          {data.serviceIsWSJ === false && (
            <div className="rounded border border-gray-200 bg-gray-50 p-3">
              <div className="mb-2 text-xs font-semibold text-gray-600">Non-WSJ 업무 종류 (해당 항목 선택)</div>
              <div className="grid grid-cols-2 gap-1.5">
                {NONWSJ_TYPES.map(({ key, label }) => (
                  <label key={key} className="flex items-start gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      className="mt-0.5 h-4 w-4"
                      checked={data.nonWsjTypes.includes(key)}
                      onChange={() => toggleNonWSJ(key)}
                    />
                    <span className="text-sm text-gray-700">{label}</span>
                  </label>
                ))}
              </div>
              {data.nonWsjTypes.includes('NWSJ_기타') && (
                <input
                  className="form-input mt-2"
                  placeholder="기타 Non-WSJ 업무 내용"
                  value={data.nonWsjOtherNote}
                  onChange={(e) => update('nonWsjOtherNote', e.target.value)}
                />
              )}
            </div>
          )}

          {/* 의뢰회사 감사여부 */}
          <SectionHeader title="감사 관계 확인 (검토표 유형 결정)" />
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded border border-gray-200 bg-white p-3">
              <div className="mb-2 text-sm font-semibold text-gray-700">용역의뢰회사 ({contract.customer.name})</div>
              <div className="flex gap-4">
                <label className="flex items-center gap-1.5 cursor-pointer text-sm">
                  <input
                    type="radio"
                    name="reqAudit"
                    checked={data.requesterIsAuditCompany === true}
                    onChange={() => update('requesterIsAuditCompany', true)}
                  />
                  감사하는 회사
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-sm">
                  <input
                    type="radio"
                    name="reqAudit"
                    checked={data.requesterIsAuditCompany === false}
                    onChange={() => update('requesterIsAuditCompany', false)}
                  />
                  비감사회사
                </label>
              </div>
              {data.requesterIsAuditCompany === true && (
                <div className="mt-2 space-y-1">
                  <input
                    className="form-input"
                    placeholder="관계 (*1, *2 — 예: (1), (2))"
                    value={data.requesterRelation}
                    onChange={(e) => update('requesterRelation', e.target.value)}
                  />
                  <input
                    className="form-input"
                    placeholder="감사하는 회사 종류"
                    value={data.requesterAuditType}
                    onChange={(e) => update('requesterAuditType', e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="rounded border border-gray-200 bg-white p-3">
              <div className="mb-2 text-sm font-semibold text-gray-700">용역대상회사 ({data.targetCompany || '미입력'})</div>
              <div className="flex gap-4">
                <label className="flex items-center gap-1.5 cursor-pointer text-sm">
                  <input
                    type="radio"
                    name="tgtAudit"
                    checked={data.targetIsAuditCompany === true}
                    onChange={() => update('targetIsAuditCompany', true)}
                  />
                  감사하는 회사
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer text-sm">
                  <input
                    type="radio"
                    name="tgtAudit"
                    checked={data.targetIsAuditCompany === false}
                    onChange={() => update('targetIsAuditCompany', false)}
                  />
                  비감사회사
                </label>
              </div>
              {data.targetIsAuditCompany === true && (
                <div className="mt-2 space-y-1">
                  <input
                    className="form-input"
                    placeholder="관계 (*1, *2)"
                    value={data.targetRelation}
                    onChange={(e) => update('targetRelation', e.target.value)}
                  />
                  <input
                    className="form-input"
                    placeholder="감사하는 회사 종류"
                    value={data.targetAuditType}
                    onChange={(e) => update('targetAuditType', e.target.value)}
                  />
                </div>
              )}
            </div>
          </div>

          {/* 검토표 유형 안내 */}
          <div className="rounded-md border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
            <table className="w-full text-center">
              <thead>
                <tr className="border-b border-gray-300">
                  <th className="py-1 text-left">감사 관계</th>
                  <th>업무 유형</th>
                  <th>A – 독립성</th>
                  <th>B – 위험평가</th>
                  <th>C – 참여자</th>
                </tr>
              </thead>
              <tbody>
                <tr><td className="py-1 text-left">감사하는 회사</td><td>WSJ</td><td>✅</td><td>✅</td><td>✅</td></tr>
                <tr><td className="py-1 text-left">감사하는 회사</td><td>Non-WSJ</td><td>✅</td><td>—</td><td>✅</td></tr>
                <tr><td className="py-1 text-left">비감사회사</td><td>WSJ</td><td>—</td><td>✅</td><td>✅</td></tr>
                <tr><td className="py-1 text-left">비감사회사</td><td>Non-WSJ</td><td>—</td><td>—</td><td>✅</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── Section A ─── */}
      {activeSection === 'A' && (
        <div className="space-y-3">
          <SectionHeader title="A – 독립성준수검토표 (감사하는 회사에 대하여 비감사업무 제공 시)" />
          <p className="text-xs text-gray-500">
            해당여부 란에 Y 표시가 있으면 독립성 문제 → 담당자 교체·계약 해지 등 조치가 필요합니다.
            모두 N 또는 N/A인 경우에만 독립성 문제 없음으로 판정됩니다.
          </p>

          <div className="space-y-2">
            {SECTION_A_QUESTIONS.map((q) => (
              <QuestionRow
                key={q.key}
                label={q.label}
                hint={q.hint}
                value={(data.sectionA[q.key] as YNA) ?? ''}
                onChange={(v) => setAnswerA(q.key, v as YNA)}
                includeNA
              />
            ))}
          </div>

          <SectionHeader title="Ⅱ. 용역참여자 독립성 확인 (서명)" />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">서명 일자</label>
              <input
                type="date"
                className="form-input"
                value={data.sectionASignDate}
                onChange={(e) => update('sectionASignDate', e.target.value)}
              />
            </div>
          </div>
          <div className="rounded border border-gray-200 bg-gray-50 p-3 text-xs text-gray-600">
            아래 서명한 공인회계사는 독립성이 유지되고 있음을 확인합니다.<br />
            (실제 서명은 출력본에서 수기 서명)
          </div>
          <div className="rounded border border-gray-100 bg-white p-3">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs text-gray-500">
                  <th className="py-1 text-left">구분</th>
                  <th>성명</th>
                  <th>서명 일자</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-gray-100">
                  <td className="py-2 text-gray-600">용역참여공인회계사</td>
                  <td className="text-center text-gray-800">{data.participants || '—'}</td>
                  <td className="text-center text-gray-600">{data.sectionASignDate || '—'}</td>
                </tr>
                <tr>
                  <td className="py-2 text-gray-600">담당이사</td>
                  <td className="text-center text-gray-800">{data.manager || '—'}</td>
                  <td className="text-center text-gray-600">{data.sectionASignDate || '—'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ─── Section B ─── */}
      {activeSection === 'B' && (
        <div className="space-y-3">
          <SectionHeader title="B – 위험평가검토표 (감사·비감사회사 모두, WSJ 업무 제공 시)" />
          <p className="text-xs text-gray-500">
            I.의 해당여부 란에 Y, Ⅱ.~Ⅳ.의 해당여부 란에 N이 있으면 위험 → 적절한 조치가 필요합니다.
          </p>

          <div className="text-xs font-semibold text-gray-700 mt-2">Ⅰ. 적격성 등 (Y = 위험)</div>
          <div className="space-y-2">
            {SECTION_B_I_QUESTIONS.map((q) => (
              <QuestionRow
                key={q.key}
                label={q.label}
                hint={q.hint}
                value={(data.sectionB[q.key] as YNA) ?? 'N'}
                onChange={(v) => setAnswerB(q.key, v as YNA)}
                includeNA
              />
            ))}
          </div>

          <div className="text-xs font-semibold text-gray-700 mt-4">Ⅱ. 업무수행 (N = 위험)</div>
          <div className="space-y-2">
            {SECTION_B_II_QUESTIONS.map((q) => (
              <QuestionRow
                key={q.key}
                label={q.label}
                value={(data.sectionB[q.key] as YNA) ?? 'NA'}
                onChange={(v) => setAnswerB(q.key, v as YNA)}
                includeNA
              />
            ))}
          </div>

          <div className="text-xs font-semibold text-gray-700 mt-4">Ⅲ. 보고 (N = 위험)</div>
          <div className="space-y-2">
            {SECTION_B_III_QUESTIONS.map((q) => (
              <QuestionRow
                key={q.key}
                label={q.label}
                value={(data.sectionB[q.key] as YNA) ?? 'Y'}
                onChange={(v) => setAnswerB(q.key, v as YNA)}
                includeNA
              />
            ))}
          </div>

          <div className="text-xs font-semibold text-gray-700 mt-4">
            Ⅳ. 기타 (N = 위험)
            <span className="ml-1 font-normal text-gray-400">(*) 평가대상자산이 기타자산인 경우</span>
          </div>
          <div className="space-y-2">
            {SECTION_B_IV_QUESTIONS.map((q) => (
              <QuestionRow
                key={q.key}
                label={q.label}
                value={(data.sectionB[q.key] as YNA) ?? 'NA'}
                onChange={(v) => setAnswerB(q.key, v as YNA)}
                includeNA
              />
            ))}
          </div>

          <SectionHeader title="Ⅴ. 서명" />
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">서명 일자</label>
              <input
                type="date"
                className="form-input"
                value={data.sectionBSignDate}
                onChange={(e) => update('sectionBSignDate', e.target.value)}
              />
            </div>
          </div>
          <div className="rounded border border-gray-100 bg-white p-3">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-gray-200 text-xs text-gray-500">
                  <th className="py-1 text-left">구분</th>
                  <th>성명</th>
                  <th>서명 일자</th>
                </tr>
              </thead>
              <tbody>
                <tr className="border-b border-gray-100">
                  <td className="py-2 text-gray-600">용역참여공인회계사</td>
                  <td className="text-center text-gray-800">{data.participants || '—'}</td>
                  <td className="text-center text-gray-600">{data.sectionBSignDate || '—'}</td>
                </tr>
                <tr>
                  <td className="py-2 text-gray-600">담당이사</td>
                  <td className="text-center text-gray-800">{data.manager || '—'}</td>
                  <td className="text-center text-gray-600">{data.sectionBSignDate || '—'}</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={() => setShowPreview(true)}>
          👁️ 미리보기
        </Button>
        <Button variant="primary" onClick={handleSave} loading={saving}>
          💾 독립성준수검토표 저장
        </Button>
      </div>

      {showPreview && (
        <IndependenceReviewPreview
          data={{ ...data, sectionTypes: computedSections }}
          computedSections={computedSections}
          requesterCompany={contract.customer.name}
          onClose={() => setShowPreview(false)}
        />
      )}
    </div>
  )
}
