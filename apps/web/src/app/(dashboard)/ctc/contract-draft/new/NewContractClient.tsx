'use client'

import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/Toast'
import type { TemplateField, TemplateMeta } from '@/lib/contract-templates'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

type ContractType = 'BOOKKEEPING' | 'TAX_ADJUSTMENT' | 'SERVICE' | 'EXTERNAL_AUDIT' | 'VOLUNTARY_AUDIT'

type Customer = { id: string; name: string; representative?: string; address?: string }
type TemplateInfo = TemplateMeta & { templateId: string | null }
type MiddlePayment = { id: string; paymentDate: string; amount: string }
type AuditBillingMilestone = { id: string; note: string; billingDate: string; amount: string }

const TYPE_OPTIONS = [
  { value: 'BOOKKEEPING', label: '기장대리계약서' },
  { value: 'TAX_ADJUSTMENT', label: '세무조정계약서' },
  { value: 'SERVICE', label: '용역계약서 (재무자문/세무자문)' },
  { value: 'EXTERNAL_AUDIT', label: '외부감사계약서 (업로드)' },
  { value: 'VOLUNTARY_AUDIT', label: '임의감사계약서 (업로드)' },
]

const AUDIT_UPLOAD_TYPES = new Set<ContractType>(['EXTERNAL_AUDIT', 'VOLUNTARY_AUDIT'])

function isAuditUploadType(type: ContractType | ''): type is 'EXTERNAL_AUDIT' | 'VOLUNTARY_AUDIT' {
  return type !== '' && AUDIT_UPLOAD_TYPES.has(type)
}

function createAuditBillingMilestone(note = '착수금'): AuditBillingMilestone {
  return {
    id: `audit-${Date.now()}-${Math.random().toString(36).slice(2)}`,
    note,
    billingDate: '',
    amount: '',
  }
}

export function NewContractClient() {
  const router = useRouter()
  const toast = useToast()

  const [step, setStep] = useState<1 | 2 | 3>(1)
  const [contractType, setContractType] = useState<ContractType | ''>('')
  const [customers, setCustomers] = useState<Customer[]>([])
  const [customerId, setCustomerId] = useState('')
  const [template, setTemplate] = useState<TemplateInfo | null>(null)
  const [formData, setFormData] = useState<Record<string, string>>({})
  const [contractMeta, setContractMeta] = useState({
    contractNo: '',
    amount: '',
    startDate: '',
    endDate: '',
    paymentTerms: '',
    isInternalSettlementTarget: false,
    settlementCustomerName: '',
    settlementAccountantName: '',
    settlementCompanyContactName: '',
    settlementCompanyContactEmail: '',
    settlementServiceName: '',
    settlementMemo: '',
  })
  const [middlePayments, setMiddlePayments] = useState<MiddlePayment[]>([
    { id: 'middle-1', paymentDate: '', amount: '' },
  ])
  const [uploadedContractFile, setUploadedContractFile] = useState<File | null>(null)
  const [auditBillingMilestones, setAuditBillingMilestones] = useState<AuditBillingMilestone[]>([
    createAuditBillingMilestone(),
  ])
  const [showPaymentTerms, setShowPaymentTerms] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const isAuditContract = isAuditUploadType(contractType)
  const auditBillingTotal = useMemo(
    () => auditBillingMilestones.reduce((sum, item) => sum + parseCurrency(item.amount), 0),
    [auditBillingMilestones],
  )

  // 고객사 목록 로드
  useEffect(() => {
    fetch('/api/ctc/customers?limit=100&isActive=true&ownershipType=OWN')
      .then((r) => r.json())
      .then((j) =>
        setCustomers(
          (j.data ?? []).map((c: { id: string; name: string; representative?: string }) => ({
            id: c.id,
            name: c.name,
            representative: c.representative,
          })),
        ),
      )
  }, [])

  // 고객사 선택 시 상세 정보 로드 → 서명란 자동 입력
  useEffect(() => {
    if (!customerId) return
    fetch(`/api/ctc/customers/${customerId}`)
      .then((r) => r.json())
      .then((j) => {
        const c = j.data
        if (!c) return
        setFormData((prev) => ({
          ...prev,
          회사명: c.name ?? '',
          회사_상호: c.name ?? '',
          회사_주소: c.address ?? '',
          회사_대표이사: c.representative ? `${c.representative} (인)` : '',
        }))
      })
  }, [customerId])

  // 계약 유형 변경 시 템플릿 메타 로드
  useEffect(() => {
    if (!contractType) {
      setTemplate(null)
      return
    }
    if (isAuditUploadType(contractType)) {
      setTemplate(null)
      setFormData({})
      return
    }
    fetch(`/api/ctc/templates?type=${contractType}`)
      .then((r) => r.json())
      .then((j) => {
        setTemplate(j.data)
        const now = new Date()
        // 기본값 적용
        const init: Record<string, string> = {}
        for (const f of j.data.fields as TemplateField[]) {
          if (f.defaultValue) init[f.name] = f.defaultValue
        }
        // 계약일(년·월) — 작성 시점으로 자동 입력
        init['계약일_년'] = String(now.getFullYear())
        init['계약일_월'] = String(now.getMonth() + 1)
        // 계약시작일 — "계약일" 문구 자동 입력
        const hasStartDate = (j.data.fields as TemplateField[]).some((f) => f.name === '계약시작일')
        if (hasStartDate) init['계약시작일'] = '계약일'
        setFormData(init)
      })
  }, [contractType])

  const grouped = useMemo(() => {
    if (!template) return {}
    const groups: Record<string, TemplateField[]> = {}
    for (const f of template.fields) {
      ;(groups[f.group] = groups[f.group] || []).push(f)
    }
    return groups
  }, [template])

  function update(name: string, value: string) {
    setFormData((d) => ({ ...d, [name]: value }))
  }

  function addMiddlePayment() {
    setMiddlePayments((prev) => [
      ...prev,
      { id: `middle-${Date.now()}`, paymentDate: '', amount: '' },
    ])
  }

  function removeMiddlePayment(id: string) {
    setMiddlePayments((prev) =>
      prev.length > 1 ? prev.filter((payment) => payment.id !== id) : prev,
    )
  }

  function updateMiddlePayment(id: string, patch: Partial<MiddlePayment>) {
    setMiddlePayments((prev) =>
      prev.map((payment) => (payment.id === id ? { ...payment, ...patch } : payment)),
    )
  }

  function addAuditBillingMilestone() {
    setAuditBillingMilestones((prev) => [...prev, createAuditBillingMilestone('청구금액')])
  }

  function removeAuditBillingMilestone(id: string) {
    setAuditBillingMilestones((prev) => prev.length > 1 ? prev.filter((item) => item.id !== id) : prev)
  }

  function updateAuditBillingMilestone(id: string, patch: Partial<AuditBillingMilestone>) {
    setAuditBillingMilestones((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    )
  }

  function buildTemplateData(): Record<string, string> {
    if (contractType !== 'SERVICE') return formData

    const normalized = normalizeMiddlePaymentData(formData, middlePayments)
    setFormData(normalized)
    return normalized
  }

  function validateStep1() {
    if (!contractType) return '계약서 유형을 선택해주세요'
    if (!customerId) return '고객사를 선택해주세요'
    return null
  }

  function validateStep2() {
    if (isAuditUploadType(contractType)) return null
    if (!template) return '템플릿이 로드되지 않았습니다'
    const nextFormData = buildTemplateData()
    for (const f of template.fields) {
      if (f.required && !nextFormData[f.name]?.toString().trim()) {
        return `필수 항목 누락: ${f.label}`
      }
    }
    return null
  }

  function validateStep3() {
    if (!contractMeta.amount || Number(contractMeta.amount.replace(/,/g, '')) <= 0)
      return '계약 금액을 입력하세요'
    if (!contractMeta.startDate) return '계약 시작일을 입력하세요'
    if (!contractMeta.endDate) return '계약 종료일을 입력하세요'
    if (new Date(contractMeta.startDate) >= new Date(contractMeta.endDate))
      return '종료일은 시작일 이후여야 합니다'
    if (isAuditUploadType(contractType)) {
      if (!uploadedContractFile) return '업로드할 감사 계약서를 선택하세요'
      for (const [idx, milestone] of auditBillingMilestones.entries()) {
        const order = idx + 1
        if (!milestone.note.trim()) return `${order}번째 청구일정의 항목명을 입력하세요`
        if (!milestone.billingDate) return `${order}번째 청구일정의 청구일을 입력하세요`
        if (parseCurrency(milestone.amount) <= 0) return `${order}번째 청구일정의 금액을 입력하세요`
      }
    }
    return null
  }

  async function handleSubmit() {
    const err = validateStep3()
    if (err) {
      toast.error(err)
      return
    }
    if (!isAuditUploadType(contractType) && !template?.templateId) {
      toast.error('템플릿이 없습니다')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/ctc/contracts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...(contractMeta.contractNo.trim() && { contractNo: contractMeta.contractNo.trim() }),
          contractType,
          customerId,
          ...(template?.templateId && { templateId: template.templateId }),
          amount: parseCurrency(contractMeta.amount),
          startDate: contractMeta.startDate,
          endDate: contractMeta.endDate,
          paymentTerms: contractMeta.paymentTerms || undefined,
          isInternalSettlementTarget: contractMeta.isInternalSettlementTarget,
          settlementCustomerName: contractMeta.isInternalSettlementTarget ? contractMeta.settlementCustomerName : undefined,
          settlementAccountantName: contractMeta.isInternalSettlementTarget ? contractMeta.settlementAccountantName : undefined,
          settlementCompanyContactName: contractMeta.isInternalSettlementTarget ? contractMeta.settlementCompanyContactName : undefined,
          settlementCompanyContactEmail: contractMeta.isInternalSettlementTarget ? contractMeta.settlementCompanyContactEmail : undefined,
          settlementServiceName: contractMeta.isInternalSettlementTarget ? contractMeta.settlementServiceName : undefined,
          settlementMemo: contractMeta.isInternalSettlementTarget ? contractMeta.settlementMemo : undefined,
          templateData: isAuditUploadType(contractType) ? {} : buildTemplateData(),
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '저장 실패')
        return
      }
      const contractId = json.data.id as string

      if (isAuditUploadType(contractType)) {
        if (uploadedContractFile) {
          const form = new FormData()
          form.append('file', uploadedContractFile)
          const uploadRes = await fetch(`/api/ctc/contracts/${contractId}/upload-doc`, {
            method: 'POST',
            body: form,
          })
          const uploadJson = await uploadRes.json().catch(() => null)
          if (!uploadRes.ok) {
            toast.error(uploadJson?.error ?? '계약서 파일 업로드 실패')
            return
          }
        }

        const scheduleRes = await fetch(`/api/ctc/contracts/${contractId}/billing-schedules`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            milestones: auditBillingMilestones.map((item) => ({
              note: item.note.trim(),
              amount: parseCurrency(item.amount),
              dateRule: { type: 'specific', date: item.billingDate },
            })),
          }),
        })
        const scheduleJson = await scheduleRes.json().catch(() => null)
        if (!scheduleRes.ok) {
          toast.error(scheduleJson?.error ?? '청구일정 생성 실패')
          return
        }
      }

      toast.success('계약이 작성되었습니다')
      router.push(`/ctc/contract-draft/${contractId}`)
    } catch (e) {
      console.error(e)
      toast.error('네트워크 오류')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">📝 신규 계약서 작성</h1>
        <Button variant="outline" onClick={() => router.push('/ctc/contract-draft')}>
          ← 목록으로
        </Button>
      </div>

      {/* 진행 단계 표시 */}
      <div className="flex items-center justify-center gap-4 rounded-md border border-gray-200 bg-white p-4">
        <Step n={1} label="유형·고객사 선택" current={step} />
        <Sep />
        <Step n={2} label={isAuditContract ? '계약서 업로드' : '계약 내용 입력'} current={step} />
        <Sep />
        <Step n={3} label="계약 정보 확정" current={step} />
      </div>

      {step === 1 && (
        <div className="space-y-4 rounded-md border border-gray-200 bg-white p-6">
          <h2 className="text-lg font-semibold">1단계 — 유형·고객사 선택</h2>

          <Select
            label="계약서 유형"
            required
            placeholder="선택하세요"
            options={TYPE_OPTIONS}
            value={contractType}
            onChange={(e) => setContractType(e.target.value as ContractType)}
          />

          <Select
            label="고객사"
            required
            placeholder="선택하세요"
            options={customers.map((c) => ({ value: c.id, label: c.name }))}
            value={customerId}
            onChange={(e) => setCustomerId(e.target.value)}
          />

          {contractType && (
            <div className="rounded bg-blue-50 p-3 text-sm text-blue-900">
              💡 선택된 양식: <strong>{TYPE_OPTIONS.find((o) => o.value === contractType)?.label}</strong>
              {template && (
                <span className="ml-2 text-blue-700">— 입력 필드 {template.fields.length}개</span>
              )}
              {isAuditContract && (
                <span className="ml-2 text-blue-700">— 계약서 파일과 청구일정을 다음 단계에서 입력</span>
              )}
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button
              variant="primary"
              onClick={() => {
                const err = validateStep1()
                if (err) return toast.error(err)
                setStep(isAuditUploadType(contractType) ? 3 : 2)
              }}
            >
              다음 →
            </Button>
          </div>
        </div>
      )}

      {step === 2 && template && (
        <div className="space-y-4 rounded-md border border-gray-200 bg-white p-6">
          <h2 className="text-lg font-semibold">
            2단계 — 계약 내용 입력 ({template.name})
          </h2>

          {Object.entries(grouped).map(([groupName, fields]) => (
            <div key={groupName} className="space-y-3 border-l-4 border-blue-200 bg-gray-50 p-4">
              <h3 className="text-sm font-semibold text-gray-700">📌 {groupName}</h3>
              <div className="grid grid-cols-2 gap-3">
                {fields
                  .filter((f) => !(contractType === 'SERVICE' && MIDDLE_PAYMENT_FIELDS.has(f.name)))
                  .map((f) => (
                  <FieldInput
                    key={f.name}
                    field={f}
                    value={formData[f.name] ?? ''}
                    onChange={(v) => update(f.name, v)}
                  />
                ))}
                {contractType === 'SERVICE' && groupName === '대금지급' && (
                  <MiddlePaymentEditor
                    payments={middlePayments}
                    onAdd={addMiddlePayment}
                    onRemove={removeMiddlePayment}
                    onUpdate={updateMiddlePayment}
                  />
                )}
              </div>
            </div>
          ))}

          <div className="flex justify-between pt-2">
            <Button variant="outline" onClick={() => setStep(1)}>
              ← 이전
            </Button>
            <Button
              variant="primary"
              onClick={() => {
                const err = validateStep2()
                if (err) return toast.error(err)

                // 2단계 입력값 → 3단계 자동 기입
                const next = { ...contractMeta }

                // 계약 금액: 유형별 원천 필드
                const amountSrc =
                  contractType === 'BOOKKEEPING' ? '월정액보수'
                  : contractType === 'TAX_ADJUSTMENT' ? '용역보수_숫자'
                  : contractType === 'SERVICE' ? '용역보수_숫자'
                  : null
                if (amountSrc && formData[amountSrc]) next.amount = formData[amountSrc]

                // 계약 시작일
                let startIso = ''
                if (contractType === 'SERVICE') {
                  startIso = fromKoreanDate(formData['계약시작일'] ?? '')
                } else if (contractType === 'TAX_ADJUSTMENT') {
                  startIso = fromKoreanDate(formData['사업연도_시작'] ?? '')
                } else if (contractType === 'BOOKKEEPING') {
                  const y = formData['계약일_년']
                  const mo = formData['계약일_월']
                  const d = formData['계약일_일'] || '1'
                  if (y && mo) startIso = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`
                }
                if (startIso) next.startDate = startIso

                // 계약 종료일
                let endIso = ''
                if (contractType === 'SERVICE') {
                  endIso = fromKoreanDate(formData['계약종료일'] ?? '')
                } else if (contractType === 'TAX_ADJUSTMENT') {
                  endIso = fromKoreanDate(formData['사업연도_종료'] ?? '')
                } else if (contractType === 'BOOKKEEPING') {
                  const y = formData['계약일_년']
                  const mo = formData['계약일_월']
                  const d = formData['계약일_일'] || '1'
                  const years = parseInt(formData['계약기간_년수'] ?? '1', 10) || 1
                  if (y && mo) {
                    const dt = new Date(`${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
                    dt.setFullYear(dt.getFullYear() + years)
                    dt.setDate(dt.getDate() - 1)
                    endIso = dt.toISOString().slice(0, 10)
                  }
                }
                if (endIso) next.endDate = endIso

                setContractMeta(next)
                setStep(3)
              }}
            >
              다음 →
            </Button>
          </div>
        </div>
      )}

      {step === 3 && (
        <div className="space-y-4 rounded-md border border-gray-200 bg-white p-6">
          <h2 className="text-lg font-semibold">3단계 — 계약 정보 확정</h2>
          <p className="text-sm text-gray-500">
            관리·결재용 메타 정보입니다.
            {isAuditContract ? ' 감사 계약서는 업로드한 파일로 관리됩니다.' : ' (실제 계약서 본문에는 위 단계 입력값이 사용됩니다)'}
          </p>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="계약번호"
              placeholder="비워두면 자동 채번됩니다"
              value={contractMeta.contractNo}
              onChange={(e) => setContractMeta({ ...contractMeta, contractNo: e.target.value })}
            />
            <div>
              <label className="form-label">
                계약 금액 (원, 부가세 별도) <span className="text-red-500">*</span>
              </label>
              <input
                className="form-input"
                type="text"
                inputMode="numeric"
                placeholder="6,000,000"
                value={contractMeta.amount}
                onChange={(e) => setContractMeta({ ...contractMeta, amount: formatCurrency(e.target.value) })}
              />
              {contractType === 'BOOKKEEPING' && contractMeta.amount && (
                <p className="mt-1 text-xs text-amber-600">기장대리는 월정액보수 기준 — 연간 총액으로 수정 가능합니다</p>
              )}
            </div>
            <Input
              label="계약 시작일"
              required
              type="date"
              value={contractMeta.startDate}
              onChange={(e) => setContractMeta({ ...contractMeta, startDate: e.target.value })}
            />
            <Input
              label="계약 종료일"
              required
              type="date"
              value={contractMeta.endDate}
              onChange={(e) => setContractMeta({ ...contractMeta, endDate: e.target.value })}
            />
            <div className="flex items-start pt-6">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-600">
                <input
                  type="checkbox"
                  className="h-4 w-4 rounded border-gray-300"
                  checked={showPaymentTerms}
                  onChange={(e) => {
                    setShowPaymentTerms(e.target.checked)
                    if (!e.target.checked) setContractMeta((m) => ({ ...m, paymentTerms: '' }))
                  }}
                />
                월별 결제 조건 있음
              </label>
            </div>
            {showPaymentTerms && (
              <div className="col-span-2">
                <Input
                  label="결제 조건"
                  placeholder="예: 매월 25일 송금"
                  value={contractMeta.paymentTerms}
                  onChange={(e) => setContractMeta({ ...contractMeta, paymentTerms: e.target.value })}
                />
              </div>
            )}
          </div>

          <div className="space-y-3 rounded-md border border-gray-200 bg-gray-50 p-4">
            <div>
              <h3 className="text-sm font-semibold text-gray-800">내부정산 정보</h3>
              <p className="mt-1 text-xs text-gray-500">
                타회계사 거래처처럼 내부정산이 필요한 경우 담당자와 용역 정보를 기록합니다.
              </p>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-gray-300"
                checked={contractMeta.isInternalSettlementTarget}
                onChange={(e) => setContractMeta({ ...contractMeta, isInternalSettlementTarget: e.target.checked })}
              />
              내부정산 대상 계약
            </label>
            {contractMeta.isInternalSettlementTarget && (
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="내부정산 고객사"
                  value={contractMeta.settlementCustomerName}
                  onChange={(e) => setContractMeta({ ...contractMeta, settlementCustomerName: e.target.value })}
                />
                <Input
                  label="담당 회계사"
                  value={contractMeta.settlementAccountantName}
                  onChange={(e) => setContractMeta({ ...contractMeta, settlementAccountantName: e.target.value })}
                />
                <Input
                  label="회사 담당자"
                  value={contractMeta.settlementCompanyContactName}
                  onChange={(e) => setContractMeta({ ...contractMeta, settlementCompanyContactName: e.target.value })}
                />
                <Input
                  label="회사 담당자 이메일"
                  type="email"
                  value={contractMeta.settlementCompanyContactEmail}
                  onChange={(e) => setContractMeta({ ...contractMeta, settlementCompanyContactEmail: e.target.value })}
                />
                <Input
                  label="용역"
                  value={contractMeta.settlementServiceName}
                  onChange={(e) => setContractMeta({ ...contractMeta, settlementServiceName: e.target.value })}
                />
                <div>
                  <label className="form-label">메모</label>
                  <textarea
                    className="form-input"
                    rows={2}
                    value={contractMeta.settlementMemo}
                    onChange={(e) => setContractMeta({ ...contractMeta, settlementMemo: e.target.value })}
                  />
                </div>
              </div>
            )}
          </div>

          {isAuditContract && (
            <div className="space-y-4 rounded-md border border-blue-100 bg-blue-50 p-4">
              <div>
                <h3 className="text-sm font-semibold text-blue-900">감사 계약서 파일</h3>
                <p className="mt-1 text-xs text-blue-700">
                  외부감사/임의감사는 계약내용 입력 없이 업로드한 계약서 파일을 기준으로 관리합니다.
                </p>
              </div>
              <div>
                <label className="form-label">
                  계약서 파일 <span className="text-red-500">*</span>
                </label>
                <input
                  className="form-input"
                  type="file"
                  accept=".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                  onChange={(e) => setUploadedContractFile(e.target.files?.[0] ?? null)}
                />
                {uploadedContractFile && (
                  <p className="mt-1 text-xs text-blue-700">
                    선택됨: {uploadedContractFile.name}
                  </p>
                )}
              </div>

              <div className="space-y-3 rounded-md border border-blue-200 bg-white p-3">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-semibold text-gray-800">청구일정</h3>
                    <p className="mt-1 text-xs text-gray-500">
                      계약서 업로드와 함께 청구 항목, 청구일, 금액을 등록합니다.
                    </p>
                  </div>
                  <button
                    type="button"
                    className="text-xs text-blue-600 hover:underline"
                    onClick={addAuditBillingMilestone}
                  >
                    + 청구일정 추가
                  </button>
                </div>

                {auditBillingMilestones.map((milestone, idx) => (
                  <div
                    key={milestone.id}
                    className="grid gap-2 md:grid-cols-[1fr_160px_180px_auto] md:items-end"
                  >
                    <Input
                      label={`${idx + 1}번째 항목명`}
                      required
                      placeholder="예: 착수금"
                      value={milestone.note}
                      onChange={(e) => updateAuditBillingMilestone(milestone.id, { note: e.target.value })}
                    />
                    <Input
                      label="청구일"
                      required
                      type="date"
                      value={milestone.billingDate}
                      onChange={(e) => updateAuditBillingMilestone(milestone.id, { billingDate: e.target.value })}
                    />
                    <div>
                      <label className="form-label">
                        금액 <span className="text-red-500">*</span>
                      </label>
                      <input
                        className="form-input"
                        type="text"
                        inputMode="numeric"
                        placeholder="3,000,000"
                        value={milestone.amount}
                        onChange={(e) =>
                          updateAuditBillingMilestone(milestone.id, {
                            amount: formatCurrency(e.target.value),
                          })
                        }
                      />
                    </div>
                    <button
                      type="button"
                      className="mb-1 rounded border border-gray-200 px-3 py-2 text-xs text-red-500 hover:border-red-200 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-gray-300"
                      disabled={auditBillingMilestones.length === 1}
                      onClick={() => removeAuditBillingMilestone(milestone.id)}
                    >
                      삭제
                    </button>
                  </div>
                ))}

                <div className="rounded bg-gray-50 px-3 py-2 text-right text-sm font-semibold text-gray-800">
                  청구일정 합계: {auditBillingTotal.toLocaleString('ko-KR')}원
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-between pt-2">
            <Button variant="outline" onClick={() => setStep(isAuditContract ? 1 : 2)}>
              ← 이전
            </Button>
            <Button variant="primary" onClick={handleSubmit} loading={submitting}>
              💾 저장
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}

function formatCurrency(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '')
  if (!digits) return ''
  return Number(digits).toLocaleString('ko-KR')
}

function parseCurrency(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '')
  if (!digits) return 0
  return Number(digits)
}

// 한글 날짜 텍스트 → ISO 날짜 (예: "2026년 5월 1일" → "2026-05-01")
function fromKoreanDate(raw: string): string {
  const m = raw.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  const m2 = raw.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/)
  if (m2) return `${m2[1]}-${m2[2].padStart(2, '0')}-${m2[3].padStart(2, '0')}`
  return ''
}

// 숫자(또는 구분자) 입력 → "YYYY년 M월 D일" 변환
// 예: "20261231" → "2026년 12월 31일" / "2026-12-31" → "2026년 12월 31일"
function toKoreanDate(raw: string): string {
  const digitsOnly = raw.replace(/[^\d]/g, '')
  if (digitsOnly.length === 8) {
    const y = digitsOnly.slice(0, 4)
    const m = parseInt(digitsOnly.slice(4, 6), 10)
    const d = parseInt(digitsOnly.slice(6, 8), 10)
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}년 ${m}월 ${d}일`
    }
  }
  // YYYY-MM-DD 또는 YYYY.MM.DD 패턴
  const match = raw.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/)
  if (match) {
    const m = parseInt(match[2], 10)
    const d = parseInt(match[3], 10)
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${match[1]}년 ${m}월 ${d}일`
    }
  }
  return raw
}

// 한국어 날짜 포맷을 적용할 필드명 목록
const KOREAN_DATE_FIELDS = new Set([
  '계약종료일', '사업연도_시작', '사업연도_종료', '제출기한',
])

// 숫자 → 한글 금액 변환 (예: 10000000 → 천만원)
function toKoreanAmount(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '')
  if (!digits) return raw
  const num = parseInt(digits, 10)
  if (isNaN(num) || num <= 0) return raw

  const DIGIT = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구']
  const PLACE4 = ['', '십', '백', '천']

  function convert4(n: number): string {
    if (n === 0) return ''
    let s = ''
    for (let p = 3; p >= 0; p--) {
      const d = Math.floor(n / Math.pow(10, p)) % 10
      if (d === 0) continue
      // 일 + 십/백/천 자리는 일 생략 (예: 일십→십, 일백→백, 일천→천)
      if (d === 1 && p > 0) s += PLACE4[p]
      else s += DIGIT[d] + PLACE4[p]
    }
    return s
  }

  const eok = Math.floor(num / 100_000_000)
  const man = Math.floor((num % 100_000_000) / 10_000)
  const rest = num % 10_000

  let result = ''
  if (eok > 0) result += convert4(eok) + '억'
  if (man > 0) result += convert4(man) + '만'
  if (rest > 0) result += convert4(rest)

  return result + '원'
}

// blur 시 한글 금액으로 변환할 필드
const KOREAN_AMOUNT_FIELDS = new Set(['용역보수_한글'])

// focus 시 비어있으면 placeholder 예시를 자동 입력할 필드
const AUTO_FILL_ON_FOCUS_FIELDS = new Set(['착수금_지급일', '잔금_지급일'])
const MIDDLE_PAYMENT_FIELDS = new Set(['중도금_지급일', '중도금_금액'])

function normalizeMiddlePaymentData(
  data: Record<string, string>,
  payments: MiddlePayment[],
): Record<string, string> {
  const activePayments = payments
    .map((payment) => ({
      paymentDate: payment.paymentDate.trim(),
      amount: payment.amount.trim(),
    }))
    .filter((payment) => payment.paymentDate || payment.amount)

  const next = { ...data }
  next['중도금_목록'] = JSON.stringify(activePayments)

  if (activePayments.length === 0) {
    next['중도금_지급일'] = ''
    next['중도금_금액'] = ''
    return next
  }

  next['중도금_지급일'] = activePayments
    .map((payment, idx) => `${activePayments.length > 1 ? `${idx + 1}차 ` : ''}중도금: ${payment.paymentDate}`)
    .join('\n')
  next['중도금_금액'] = activePayments
    .map((payment, idx) => `${activePayments.length > 1 ? `${idx + 1}차 ` : ''}중도금: ${payment.amount}`)
    .join('\n')

  activePayments.forEach((payment, idx) => {
    const order = idx + 1
    next[`중도금_${order}_지급일`] = payment.paymentDate
    next[`중도금_${order}_금액`] = payment.amount
  })

  return next
}

function MiddlePaymentEditor({
  payments,
  onAdd,
  onRemove,
  onUpdate,
}: {
  payments: MiddlePayment[]
  onAdd: () => void
  onRemove: (id: string) => void
  onUpdate: (id: string, patch: Partial<MiddlePayment>) => void
}) {
  return (
    <div className="col-span-2 space-y-3 rounded-md border border-gray-200 bg-white p-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold text-gray-700">중도금</div>
          <p className="text-xs text-gray-500">필요한 만큼 추가하고, 사용하지 않는 행은 비워두거나 삭제하세요.</p>
        </div>
        <button type="button" className="text-xs text-blue-600 hover:underline" onClick={onAdd}>
          + 중도금 추가
        </button>
      </div>

      {payments.map((payment, idx) => (
        <div key={payment.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          <Input
            label={`${idx + 1}차 중도금 지급일`}
            placeholder="예: 2026년 8월 31일"
            value={payment.paymentDate}
            onChange={(e) => onUpdate(payment.id, { paymentDate: e.target.value })}
            onBlur={(e) => onUpdate(payment.id, { paymentDate: toKoreanDate(e.target.value) })}
          />
          <div>
            <label className="form-label">{idx + 1}차 중도금 금액 (원)</label>
            <input
              className="form-input"
              type="text"
              inputMode="numeric"
              placeholder="예: 4,000,000"
              value={payment.amount}
              onChange={(e) => onUpdate(payment.id, { amount: formatCurrency(e.target.value) })}
            />
          </div>
          <button
            type="button"
            className="mb-1 rounded border border-gray-200 px-3 py-2 text-xs text-red-500 hover:border-red-200 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-gray-300"
            disabled={payments.length === 1}
            onClick={() => onRemove(payment.id)}
          >
            삭제
          </button>
        </div>
      ))}
    </div>
  )
}

function FieldInput({
  field,
  value,
  onChange,
}: {
  field: TemplateField
  value: string
  onChange: (v: string) => void
}) {
  if (field.type === 'textarea') {
    return (
      <div className="col-span-2 w-full">
        <label className="form-label">
          {field.label}
          {field.required && <span className="ml-1 text-red-500">*</span>}
        </label>
        <textarea
          className="form-input min-h-24"
          placeholder={field.placeholder}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
        {field.helpText && <p className="mt-1 text-xs text-gray-500">{field.helpText}</p>}
      </div>
    )
  }

  if (field.type === 'currency') {
    return (
      <div className="w-full">
        <label className="form-label">
          {field.label}
          {field.required && <span className="ml-1 text-red-500">*</span>}
        </label>
        <input
          className="form-input"
          type="text"
          inputMode="numeric"
          placeholder={field.placeholder}
          value={value}
          onChange={(e) => onChange(formatCurrency(e.target.value))}
        />
        {field.helpText && <p className="mt-1 text-xs text-gray-500">{field.helpText}</p>}
      </div>
    )
  }

  const isKoreanDateField = KOREAN_DATE_FIELDS.has(field.name)
  const isKoreanAmountField = KOREAN_AMOUNT_FIELDS.has(field.name)
  const isAutoFillOnFocus = AUTO_FILL_ON_FOCUS_FIELDS.has(field.name)

  return (
    <div className="w-full">
      <Input
        label={field.label}
        required={field.required}
        type={field.type === 'number' ? 'number' : 'text'}
        placeholder={field.placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onBlur={
          isKoreanDateField ? (e) => onChange(toKoreanDate(e.target.value))
          : isKoreanAmountField ? (e) => onChange(toKoreanAmount(e.target.value))
          : undefined
        }
        onFocus={
          isAutoFillOnFocus
            ? () => { if (!value && field.placeholder) onChange(field.placeholder) }
            : undefined
        }
      />
      {field.helpText && <p className="mt-1 text-xs text-gray-500">{field.helpText}</p>}
    </div>
  )
}

function Step({ n, label, current }: { n: 1 | 2 | 3; label: string; current: number }) {
  const active = n === current
  const done = n < current
  return (
    <div className="flex items-center gap-2">
      <div
        className={`flex h-8 w-8 items-center justify-center rounded-full text-sm font-bold ${
          done
            ? 'bg-emerald-500 text-white'
            : active
              ? 'bg-blue-700 text-white'
              : 'bg-gray-200 text-gray-500'
        }`}
      >
        {done ? '✓' : n}
      </div>
      <span className={`text-sm ${active ? 'font-semibold text-gray-900' : 'text-gray-500'}`}>
        {label}
      </span>
    </div>
  )
}

function Sep() {
  return <div className="h-px w-12 bg-gray-300" />
}
