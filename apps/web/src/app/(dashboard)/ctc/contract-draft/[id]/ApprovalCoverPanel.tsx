'use client'

import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useEffect, useState } from 'react'
import { ApprovalCoverPreview } from './ApprovalCoverPreview'

// 계약구분 — 보고서발행/미발행 구분 (2025.02.26 개정 서식 기준)
// rows: 테이블의 행 단위. 같은 rows[n].items 배열에 있는 항목들은 한 행에 나란히 표시됨.
export const CONTRACT_TYPE_GROUPS = [
  {
    reportType: '보고서발행' as const,
    groups: [
      {
        group: '실사용역',
        rows: [
          { items: [{ key: '자산/부채실사', hasNote: false }, { key: '기타재무실사', hasNote: false }] },
        ],
      },
      {
        group: '평가용역',
        rows: [
          { items: [{ key: '상증법가치평가', hasNote: false }, { key: '미래가치평가', hasNote: false }, { key: '합병비율평가', hasNote: false }] },
          { items: [{ key: '기타자산평가', hasNote: false }, { key: '자본시장법상 외부평가', hasNote: false }] },
        ],
      },
      {
        group: '기타용역',
        rows: [
          { items: [{ key: '기업진단', hasNote: false }] },
          { items: [{ key: '임의용역[보고서발행]', hasNote: true }] },
        ],
      },
      {
        group: '세무용역',
        rows: [
          { items: [{ key: '세무조정', hasNote: false }] },
        ],
      },
    ],
  },
  {
    reportType: '보고서미발행' as const,
    groups: [
      {
        group: '기타용역',
        rows: [
          { items: [{ key: '임의용역[보고서미발행]', hasNote: true }] },
        ],
      },
      {
        group: '세무용역',
        rows: [
          { items: [{ key: '심사청구', hasNote: false }, { key: '기장', hasNote: false }] },
          { items: [{ key: '기타세무', hasNote: true }] },
        ],
      },
      {
        group: '기타',
        rows: [
          { items: [{ key: '고문', hasNote: false }, { key: '자문', hasNote: true }] },
        ],
      },
    ],
  },
] as const

const NOTE_ITEMS = ['임의용역[보고서발행]', '임의용역[보고서미발행]', '기타세무', '자문'] as const

export type ApprovalCoverData = {
  // 용역의뢰인(용역계약자)
  companyName: string
  isRequesterAuditClient: boolean
  // 용역대상자
  isTargetAuditClient: boolean
  // 계약구분
  checkedTypes: string[]
  typeNotes: Record<string, string>
  // 계약 정보
  contractAmount: string
  erpEntered: boolean
  // 감사부 정보
  auditStaff: string           // 감사부직원 이름 (예: 이유진)
  auditStaffExt: string        // 내선번호
  auditDept: string            // 감사부 코드 (예: 90A)
  auditDirector: string        // 감사부이사 이름
  servicePerformer: string     // 용역수임자 이름
  // 준법감시인
  complianceMonitorDate: string
  // 별첨
  includeContract: boolean
  includeIndependenceReview: boolean
  includeConsentForm: boolean
  includeCapitalMarketEval: boolean
  includeOther: boolean
  otherAttachments: string
  // 비고
  memo: string
}

type Contract = {
  customer: { name: string }
  amount: string
  startDate: string
  endDate: string
  createdAt: string
  templateData: Record<string, string> | null
  approvalCoverData: ApprovalCoverData | null
}

type Props = {
  contractId: string
  contract: Contract
  onSaved: () => void
}

const DEFAULT_DATA: ApprovalCoverData = {
  companyName: '',
  isRequesterAuditClient: false,
  isTargetAuditClient: false,
  checkedTypes: [],
  typeNotes: {},
  contractAmount: '',
  erpEntered: false,
  auditStaff: '',
  auditStaffExt: '',
  auditDept: '',
  auditDirector: '',
  servicePerformer: '',
  complianceMonitorDate: '',
  includeContract: true,
  includeIndependenceReview: true,
  includeConsentForm: false,
  includeCapitalMarketEval: false,
  includeOther: false,
  otherAttachments: '',
  memo: '',
}

export function ApprovalCoverPanel({ contractId, contract, onSaved }: Props) {
  const toast = useToast()
  const [data, setData] = useState<ApprovalCoverData>(DEFAULT_DATA)
  const [saving, setSaving] = useState(false)
  const [showPreview, setShowPreview] = useState(false)

  useEffect(() => {
    const base: Partial<ApprovalCoverData> = {
      companyName: contract.customer.name,
      contractAmount: Number(contract.amount).toLocaleString('ko-KR'),
    }
    if (contract.approvalCoverData) {
      setData({ ...DEFAULT_DATA, ...base, ...contract.approvalCoverData })
    } else {
      setData({ ...DEFAULT_DATA, ...base })
    }
  }, [contract])

  function toggleType(key: string) {
    setData((prev) => ({
      ...prev,
      checkedTypes: prev.checkedTypes.includes(key)
        ? prev.checkedTypes.filter((t) => t !== key)
        : [...prev.checkedTypes, key],
    }))
  }

  function setTypeNote(key: string, note: string) {
    setData((prev) => ({ ...prev, typeNotes: { ...prev.typeNotes, [key]: note } }))
  }

  async function handleSave() {
    setSaving(true)
    try {
      const res = await fetch(`/api/ctc/contracts/${contractId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approvalCoverData: data }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '저장 실패')
        return
      }
      toast.success('결재표지가 저장되었습니다')
      onSaved()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setSaving(false)
    }
  }

  const period =
    `${format(new Date(contract.startDate), 'yyyy.MM.dd', { locale: ko })} ~ ${format(new Date(contract.endDate), 'yyyy.MM.dd', { locale: ko })}`
  const contractDate =
    contract.templateData?.계약일_년 && contract.templateData?.계약일_월
      ? `${contract.templateData.계약일_년}년 ${contract.templateData.계약일_월}월${contract.templateData.계약일_일 ? ` ${contract.templateData.계약일_일}일` : ''}`
      : format(new Date(contract.createdAt), 'yyyy년 M월 d일', { locale: ko })

  return (
    <div className="space-y-5">
      {/* 자동 입력 요약 */}
      <div className="rounded-md border border-blue-100 bg-blue-50 p-4 text-sm">
        <div className="mb-2 font-semibold text-blue-800">📋 계약 정보 (자동 입력)</div>
        <div className="grid grid-cols-2 gap-3 text-blue-900">
          <div>
            <span className="text-xs text-blue-600">용역수행기간</span>
            <div className="font-medium">{period}</div>
          </div>
          <div>
            <span className="text-xs text-blue-600">계약체결일</span>
            <div className="font-medium">{contractDate}</div>
          </div>
        </div>
      </div>

      {/* 감사부직원 / 내선 */}
      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="mb-3 font-semibold text-gray-800">감사부 직원 정보</div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="form-label">감사부직원 이름</label>
            <input
              type="text"
              className="form-input"
              placeholder="예: 이유진"
              value={data.auditStaff}
              onChange={(e) => setData((d) => ({ ...d, auditStaff: e.target.value }))}
            />
          </div>
          <div>
            <label className="form-label">내선번호</label>
            <input
              type="text"
              className="form-input"
              placeholder="예: 1234"
              value={data.auditStaffExt}
              onChange={(e) => setData((d) => ({ ...d, auditStaffExt: e.target.value }))}
            />
          </div>
        </div>
      </div>

      {/* 용역의뢰인(용역계약자) */}
      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="mb-3 font-semibold text-gray-800">회사명</div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="form-label">용역의뢰인 (용역계약자) <span className="text-red-500">*</span></label>
            <input
              type="text"
              className="form-input"
              value={data.companyName}
              onChange={(e) => setData((d) => ({ ...d, companyName: e.target.value }))}
              placeholder="용역의뢰인 회사명"
            />
          </div>
          <div>
            <label className="form-label">당법인 감사대상 여부 (용역의뢰인)</label>
            <div className="flex gap-4 pt-2">
              {[true, false].map((v) => (
                <label key={String(v)} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="requesterAudit"
                    checked={data.isRequesterAuditClient === v}
                    onChange={() => setData((d) => ({ ...d, isRequesterAuditClient: v }))}
                  />
                  {v ? '여 (감사대상)' : '부 (비감사)'}
                </label>
              ))}
            </div>
          </div>
          <div>
            <div className="text-xs text-gray-500">용역대상자</div>
            <div className="mt-1 font-medium text-gray-900">{contract.customer.name}</div>
          </div>
          <div>
            <label className="form-label">당법인 감사대상 여부 (용역대상자)</label>
            <div className="flex gap-4 pt-2">
              {[true, false].map((v) => (
                <label key={String(v)} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="targetAudit"
                    checked={data.isTargetAuditClient === v}
                    onChange={() => setData((d) => ({ ...d, isTargetAuditClient: v }))}
                  />
                  {v ? '여 (감사대상)' : '부 (비감사)'}
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 계약구분 — 보고서발행/미발행 구분 */}
      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="mb-3 font-semibold text-gray-800">계 약 구 분</div>
        <p className="mb-4 text-xs text-gray-500">해당하는 항목을 모두 체크하세요.</p>
        <div className="space-y-4">
          {CONTRACT_TYPE_GROUPS.map(({ reportType, groups }) => (
            <div key={reportType}>
              <div className="mb-2 rounded bg-gray-100 px-3 py-1 text-xs font-bold text-gray-700">
                {reportType === '보고서발행' ? '▣ 보고서 발행' : '□ 보고서 미발행'}
              </div>
              <div className="space-y-3 pl-3">
                {groups.map(({ group, rows }) => (
                  <div key={group}>
                    <div className="mb-1.5 text-xs font-semibold text-gray-600">— {group}</div>
                    <div className="space-y-1 pl-3">
                      {rows.map((row, ri) => (
                        <div key={ri} className="flex flex-wrap items-start gap-x-5 gap-y-1">
                          {row.items.map(({ key, hasNote }) => (
                            <div key={key}>
                              <label className="flex cursor-pointer items-center gap-2">
                                <input
                                  type="checkbox"
                                  className="h-4 w-4 rounded border-gray-300 text-blue-700"
                                  checked={data.checkedTypes.includes(key)}
                                  onChange={() => toggleType(key)}
                                />
                                <span className="text-sm text-gray-700">{key}</span>
                              </label>
                              {hasNote && data.checkedTypes.includes(key) && (
                                <input
                                  type="text"
                                  className="form-input mt-1 w-full text-xs"
                                  placeholder="내용 입력"
                                  value={data.typeNotes[key] ?? ''}
                                  onChange={(e) => setTypeNote(key, e.target.value)}
                                />
                              )}
                            </div>
                          ))}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* 감사부 / 감사부이사 / 용역수임자 */}
      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="mb-3 font-semibold text-gray-800">감사부 / 용역수임자</div>
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="form-label">감사부 코드</label>
            <input
              type="text"
              className="form-input"
              placeholder="예: 90A"
              value={data.auditDept}
              onChange={(e) => setData((d) => ({ ...d, auditDept: e.target.value }))}
            />
          </div>
          <div>
            <label className="form-label">감사부이사</label>
            <input
              type="text"
              className="form-input"
              placeholder="예: 최형섭"
              value={data.auditDirector}
              onChange={(e) => setData((d) => ({ ...d, auditDirector: e.target.value }))}
            />
          </div>
          <div>
            <label className="form-label">용역수임자</label>
            <input
              type="text"
              className="form-input"
              placeholder="예: 최형섭"
              value={data.servicePerformer}
              onChange={(e) => setData((d) => ({ ...d, servicePerformer: e.target.value }))}
            />
          </div>
        </div>
      </div>

      {/* 계약금액 / ERP 입력여부 */}
      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="mb-3 font-semibold text-gray-800">계약 금액 및 ERP</div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="form-label">계약금액 (VAT별도)</label>
            <div className="relative">
              <input
                type="text"
                className="form-input pr-8"
                placeholder="예: 5,000,000"
                value={data.contractAmount}
                onChange={(e) => setData((d) => ({ ...d, contractAmount: e.target.value }))}
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">원</span>
            </div>
          </div>
          <div>
            <label className="form-label">ERP 입력여부</label>
            <div className="flex gap-4 pt-2">
              {[true, false].map((v) => (
                <label key={String(v)} className="flex cursor-pointer items-center gap-2 text-sm">
                  <input
                    type="radio"
                    name="erpEntered"
                    checked={data.erpEntered === v}
                    onChange={() => setData((d) => ({ ...d, erpEntered: v }))}
                  />
                  {v ? '여 (입력)' : '부 (미입력)'}
                </label>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* 별첨 */}
      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="mb-3 font-semibold text-gray-800">별 첨</div>
        <div className="space-y-2">
          {[
            { field: 'includeContract' as const, label: '용역계약서 (계약체결일 전에 검토요청 하여야 함)' },
            { field: 'includeIndependenceReview' as const, label: '용역업무 독립성준수검토표 및 위험평가검토표 (Sev 1200)' },
          ].map(({ field, label }) => (
            <label key={field} className="flex items-start gap-2">
              <input
                type="checkbox"
                className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-700"
                checked={data[field]}
                onChange={(e) => setData((d) => ({ ...d, [field]: e.target.checked }))}
              />
              <span className="text-sm">{label}</span>
            </label>
          ))}
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-700"
              checked={data.includeConsentForm}
              onChange={(e) => setData((d) => ({ ...d, includeConsentForm: e.target.checked }))}
            />
            <span className="text-sm">
              용역수행동의서 또는 용역수행협의서 (Sev 2000)
              <span className="ml-1 text-xs text-gray-500">(거래처가 감사업체인 경우 필수)</span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-700"
              checked={data.includeCapitalMarketEval}
              onChange={(e) => setData((d) => ({ ...d, includeCapitalMarketEval: e.target.checked }))}
            />
            <span className="text-sm">
              자본시장법에 따른 외부평가 업무 수임평가서
              <span className="ml-1 text-xs text-gray-500">(자본시장법 외부평가업무 계약 시)</span>
            </span>
          </label>
          <label className="flex items-start gap-2">
            <input
              type="checkbox"
              className="mt-0.5 h-4 w-4 rounded border-gray-300 text-blue-700"
              checked={data.includeOther}
              onChange={(e) => setData((d) => ({ ...d, includeOther: e.target.checked }))}
            />
            <span className="text-sm">기타</span>
          </label>
          {data.includeOther && (
            <input
              type="text"
              className="form-input ml-6 w-full"
              placeholder="기타 첨부 내용 입력"
              value={data.otherAttachments}
              onChange={(e) => setData((d) => ({ ...d, otherAttachments: e.target.value }))}
            />
          )}
        </div>
      </div>

      {/* 준법감시인 검토일 */}
      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="mb-3 font-semibold text-gray-800">준법감시인 검토일</div>
        <input
          type="date"
          className="form-input w-48"
          value={data.complianceMonitorDate}
          onChange={(e) => setData((d) => ({ ...d, complianceMonitorDate: e.target.value }))}
        />
      </div>

      {/* 비고 */}
      <div className="rounded-md border border-gray-200 bg-white p-4">
        <label className="block font-semibold text-gray-800">비 고</label>
        <textarea
          className="form-input mt-2 w-full"
          rows={3}
          placeholder="특이사항이 있으면 입력하세요"
          value={data.memo}
          onChange={(e) => setData((d) => ({ ...d, memo: e.target.value }))}
        />
      </div>

      {/* 선택된 계약구분 미리보기 */}
      {data.checkedTypes.length > 0 && (
        <div className="rounded-md border border-amber-100 bg-amber-50 p-4 text-sm">
          <div className="mb-1 font-semibold text-amber-800">✅ 선택된 계약구분</div>
          <div className="flex flex-wrap gap-2">
            {data.checkedTypes.map((t) => (
              <span key={t} className="rounded bg-amber-200 px-2 py-0.5 text-xs text-amber-900">
                {t}{data.typeNotes[t] ? ` (${data.typeNotes[t]})` : ''}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button variant="outline" onClick={() => setShowPreview(true)}>
          👁️ 미리보기
        </Button>
        <Button
          variant="outline"
          onClick={() => window.open(`/api/ctc/contracts/${contractId}/approval-cover/excel`, '_blank')}
        >
          📥 Excel 다운로드
        </Button>
        <Button variant="primary" onClick={handleSave} loading={saving}>
          💾 결재표지 저장
        </Button>
      </div>

      {showPreview && (
        <ApprovalCoverPreview
          data={data}
          customerName={contract.customer.name}
          period={period}
          contractDate={contractDate}
          onClose={() => setShowPreview(false)}
        />
      )}
    </div>
  )
}

export { NOTE_ITEMS }
