'use client'

import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/Toast'
import type { TemplateField, TemplateMeta } from '@/lib/contract-templates'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

type ContractType = 'BOOKKEEPING' | 'TAX_ADJUSTMENT' | 'SERVICE' | 'EXTERNAL_AUDIT'

type Customer = { id: string; name: string }
type TemplateInfo = TemplateMeta & { templateId: string | null }

const TYPE_OPTIONS = [
  { value: 'BOOKKEEPING', label: '기장대리계약서' },
  { value: 'TAX_ADJUSTMENT', label: '세무조정계약서' },
  { value: 'SERVICE', label: '용역계약서 (재무자문/세무자문)' },
]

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
    amount: '',
    startDate: '',
    endDate: '',
    paymentTerms: '',
  })
  const [submitting, setSubmitting] = useState(false)

  // 고객사 목록 로드
  useEffect(() => {
    fetch('/api/ctc/customers?limit=100&isActive=true')
      .then((r) => r.json())
      .then((j) =>
        setCustomers(
          (j.data ?? []).map((c: { id: string; name: string }) => ({
            id: c.id,
            name: c.name,
          })),
        ),
      )
  }, [])

  // 계약 유형 변경 시 템플릿 메타 로드
  useEffect(() => {
    if (!contractType) {
      setTemplate(null)
      return
    }
    fetch(`/api/ctc/templates?type=${contractType}`)
      .then((r) => r.json())
      .then((j) => {
        setTemplate(j.data)
        // 기본값 적용
        const init: Record<string, string> = {}
        for (const f of j.data.fields as TemplateField[]) {
          if (f.defaultValue) init[f.name] = f.defaultValue
        }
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

  function validateStep1() {
    if (!contractType) return '계약서 유형을 선택해주세요'
    if (!customerId) return '고객사를 선택해주세요'
    return null
  }

  function validateStep2() {
    if (!template) return '템플릿이 로드되지 않았습니다'
    for (const f of template.fields) {
      if (f.required && !formData[f.name]?.toString().trim()) {
        return `필수 항목 누락: ${f.label}`
      }
    }
    return null
  }

  function validateStep3() {
    if (!contractMeta.amount || Number(contractMeta.amount) <= 0)
      return '계약 금액을 입력하세요'
    if (!contractMeta.startDate) return '계약 시작일을 입력하세요'
    if (!contractMeta.endDate) return '계약 종료일을 입력하세요'
    if (new Date(contractMeta.startDate) >= new Date(contractMeta.endDate))
      return '종료일은 시작일 이후여야 합니다'
    return null
  }

  async function handleSubmit() {
    const err = validateStep3()
    if (err) {
      toast.error(err)
      return
    }
    if (!template?.templateId) {
      toast.error('템플릿이 없습니다')
      return
    }

    setSubmitting(true)
    try {
      const res = await fetch('/api/ctc/contracts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contractType,
          customerId,
          templateId: template.templateId,
          amount: Number(contractMeta.amount),
          startDate: contractMeta.startDate,
          endDate: contractMeta.endDate,
          paymentTerms: contractMeta.paymentTerms || undefined,
          templateData: formData,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '저장 실패')
        return
      }
      toast.success('계약이 작성되었습니다')
      router.push(`/ctc/contract-draft/${json.data.id}`)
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
        <Step n={2} label="계약 내용 입력" current={step} />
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
            </div>
          )}

          <div className="flex justify-end pt-2">
            <Button
              variant="primary"
              onClick={() => {
                const err = validateStep1()
                if (err) return toast.error(err)
                setStep(2)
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
                {fields.map((f) => (
                  <FieldInput
                    key={f.name}
                    field={f}
                    value={formData[f.name] ?? ''}
                    onChange={(v) => update(f.name, v)}
                  />
                ))}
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
            관리·결재용 메타 정보입니다. (실제 계약서 본문에는 위 단계 입력값이 사용됩니다)
          </p>

          <div className="grid grid-cols-2 gap-3">
            <Input
              label="계약 금액 (원)"
              required
              type="number"
              placeholder="6,000,000"
              value={contractMeta.amount}
              onChange={(e) => setContractMeta({ ...contractMeta, amount: e.target.value })}
            />
            <Input
              label="결제 조건"
              placeholder="예: 매월 25일 송금"
              value={contractMeta.paymentTerms}
              onChange={(e) =>
                setContractMeta({ ...contractMeta, paymentTerms: e.target.value })
              }
            />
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
          </div>

          <div className="flex justify-between pt-2">
            <Button variant="outline" onClick={() => setStep(2)}>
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

  return (
    <div className="w-full">
      <Input
        label={field.label}
        required={field.required}
        type={field.type === 'number' ? 'number' : field.type === 'currency' ? 'number' : 'text'}
        placeholder={field.placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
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
