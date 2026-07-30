'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Modal } from '@/components/ui/Modal'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useCallback, useEffect, useRef, useState } from 'react'

type FiscalPeriod = {
  id: string
  code: string
  name: string
  startDate: string
  endDate: string
  status: 'OPEN' | 'CLOSED'
  isDefault: boolean
  memo: string | null
  _count: { contracts: number; billingSchedules: number }
}

type FormState = {
  code: string
  name: string
  startDate: string
  endDate: string
  status: 'OPEN' | 'CLOSED'
  isDefault: boolean
  memo: string
}

type Overview = {
  summary: {
    contractCount: number
    contractAmount: number
    billingCount: number
    billedAmount: number
    paidAmount: number
    receivableAmount: number
  }
  contractStatusCounts: Record<string, number>
  billingStatusCounts: Record<string, number>
  customerSummaries: Array<{
    customerId: string
    customerName: string
    contractCount: number
    contractAmount: number
    billingAmount: number
    paidAmount: number
    receivableAmount: number
  }>
}

const emptyForm: FormState = {
  code: '',
  name: '',
  startDate: '',
  endDate: '',
  status: 'OPEN',
  isDefault: false,
  memo: '',
}

const BILLING_STATUS_LABEL: Record<string, string> = {
  SCHEDULED: '청구 예정',
  INVOICED: '미수',
  PARTIALLY_PAID: '부분 수금',
  PAID: '수금 완료',
  OVERDUE: '연체',
  CANCELLED: '취소',
}

function toInputDate(value: string) {
  return format(new Date(value), 'yyyy-MM-dd')
}

function money(value: number) {
  return value.toLocaleString('ko-KR') + '원'
}

function getErrorMessage(error: unknown) {
  if (typeof error === 'string') return error
  if (error && typeof error === 'object' && 'fieldErrors' in error) {
    const fieldErrors = (error as { fieldErrors?: Record<string, string[]> }).fieldErrors
    const firstMessage = fieldErrors ? Object.values(fieldErrors).flat()[0] : null
    if (firstMessage) return firstMessage
  }
  return '입력값을 확인하세요'
}

function DatePartsInput({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (value: string) => void
}) {
  const [year = '', month = '', day = ''] = value.split('-')
  const monthRef = useRef<HTMLInputElement>(null)
  const dayRef = useRef<HTMLInputElement>(null)

  function update(nextYear: string, nextMonth: string, nextDay: string) {
    onChange([nextYear, nextMonth, nextDay].join('-'))
  }

  return (
    <div>
      <label className="form-label">{label}</label>
      <div className="grid grid-cols-[1.2fr_0.8fr_0.8fr] gap-2">
        <input
          className="form-input w-full text-center font-mono"
          inputMode="numeric"
          maxLength={4}
          placeholder="YYYY"
          value={year}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, '').slice(0, 4)
            update(next, month, day)
            if (next.length === 4) monthRef.current?.focus()
          }}
        />
        <input
          ref={monthRef}
          className="form-input w-full text-center font-mono"
          inputMode="numeric"
          maxLength={2}
          placeholder="MM"
          value={month}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, '').slice(0, 2)
            update(year, next, day)
            if (next.length === 2) dayRef.current?.focus()
          }}
        />
        <input
          ref={dayRef}
          className="form-input w-full text-center font-mono"
          inputMode="numeric"
          maxLength={2}
          placeholder="DD"
          value={day}
          onChange={(e) => {
            const next = e.target.value.replace(/\D/g, '').slice(0, 2)
            update(year, month, next)
          }}
        />
      </div>
    </div>
  )
}

export function FiscalPeriodsClient() {
  const [periods, setPeriods] = useState<FiscalPeriod[]>([])
  const [selectedPeriodId, setSelectedPeriodId] = useState('')
  const [overview, setOverview] = useState<Overview | null>(null)
  const [loading, setLoading] = useState(true)
  const [overviewLoading, setOverviewLoading] = useState(false)
  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<FiscalPeriod | null>(null)
  const [form, setForm] = useState<FormState>(emptyForm)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [deleteTarget, setDeleteTarget] = useState<FiscalPeriod | null>(null)
  const [deleting, setDeleting] = useState(false)

  const fetchPeriods = useCallback(async (preferredId?: string) => {
    setLoading(true)
    try {
      const res = await fetch('/api/ctc/fiscal-periods')
      const json = await res.json()
      const nextPeriods: FiscalPeriod[] = json.data ?? []
      setPeriods(nextPeriods)

      const defaultPeriod = nextPeriods.find((period) => period.isDefault)
      setSelectedPeriodId((prev) => {
        const stillSelected = nextPeriods.find((period) => period.id === (preferredId || prev))
        return (stillSelected ?? defaultPeriod ?? nextPeriods[0])?.id ?? ''
      })
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchPeriods() }, [fetchPeriods])

  useEffect(() => {
    if (!selectedPeriodId) {
      setOverview(null)
      return
    }

    async function fetchOverview() {
      setOverviewLoading(true)
      try {
        const res = await fetch(`/api/ctc/fiscal-periods/${selectedPeriodId}/overview`)
        const json = await res.json()
        setOverview(json.data ?? null)
      } finally {
        setOverviewLoading(false)
      }
    }

    fetchOverview()
  }, [selectedPeriodId])

  function openCreate() {
    const nextYear = new Date().getFullYear() + 1
    setEditing(null)
    setForm({
      ...emptyForm,
      code: `FY${nextYear}`,
      name: `${nextYear} 회계연도`,
      startDate: `${nextYear}-01-01`,
      endDate: `${nextYear}-12-31`,
    })
    setError('')
    setNotice('')
    setModalOpen(true)
  }

  function openEdit(period: FiscalPeriod) {
    setEditing(period)
    setForm({
      code: period.code,
      name: period.name,
      startDate: toInputDate(period.startDate),
      endDate: toInputDate(period.endDate),
      status: period.status,
      isDefault: period.isDefault,
      memo: period.memo ?? '',
    })
    setError('')
    setNotice('')
    setModalOpen(true)
  }

  async function handleSave() {
    setSaving(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch(editing ? `/api/ctc/fiscal-periods/${editing.id}` : '/api/ctc/fiscal-periods', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const json = await res.json()
      if (!res.ok) {
        setError(getErrorMessage(json.error))
        return
      }
      const savedId = json.data?.id as string | undefined
      setModalOpen(false)
      setForm(emptyForm)
      await fetchPeriods(savedId)
      setNotice(editing ? '회계기간이 수정됐습니다' : '회계기간이 추가됐습니다')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    setError('')
    setNotice('')
    try {
      const res = await fetch(`/api/ctc/fiscal-periods/${deleteTarget.id}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok) {
        setError(json.error ?? '삭제 실패')
        setDeleteTarget(null)
        return
      }
      setDeleteTarget(null)
      await fetchPeriods()
      setNotice('회계기간이 삭제됐습니다')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">계약요약</h1>
          <p className="mt-1 text-sm text-gray-500">회계기간별 청구 일정, 수금 관리, 거래처별 현황을 한곳에서 확인합니다.</p>
        </div>
        <Button variant="primary" onClick={openCreate}>회계기간 추가</Button>
      </div>

      {notice && <div className="rounded-md bg-emerald-50 px-3 py-2 text-sm text-emerald-700">{notice}</div>}
      {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}

      <div className="grid grid-cols-[320px_1fr] gap-4">
        <div className="overflow-hidden rounded-md border border-gray-200 bg-white">
          <div className="border-b border-gray-200 px-4 py-3">
            <div className="text-sm font-semibold text-gray-900">회계기간 목록</div>
          </div>
          <div className="divide-y divide-gray-100">
            {loading && <div className="px-4 py-8 text-center text-sm text-gray-400">불러오는 중...</div>}
            {!loading && periods.length === 0 && <div className="px-4 py-8 text-center text-sm text-gray-400">등록된 회계기간이 없습니다.</div>}
            {!loading && periods.map((period) => (
              <button
                key={period.id}
                type="button"
                className={`block w-full px-4 py-3 text-left hover:bg-gray-50 ${selectedPeriodId === period.id ? 'bg-primary-50' : ''}`}
                onClick={() => setSelectedPeriodId(period.id)}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-900">{period.name}</span>
                  <Badge variant={period.status === 'OPEN' ? 'approved' : 'closed'}>
                    {period.status === 'OPEN' ? '진행' : '마감'}
                  </Badge>
                </div>
                <div className="mt-1 text-xs text-gray-500">
                  {period.code} · {format(new Date(period.startDate), 'yyyy.MM.dd', { locale: ko })} ~ {format(new Date(period.endDate), 'yyyy.MM.dd', { locale: ko })}
                </div>
                <div className="mt-2 flex items-center justify-between text-xs text-gray-500">
                  <span>계약 {period._count.contracts.toLocaleString('ko-KR')}건 · 청구 {period._count.billingSchedules.toLocaleString('ko-KR')}건</span>
                  {period.isDefault && <span className="font-medium text-primary-700">기본값</span>}
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          <div className="rounded-md border border-gray-200 bg-white p-4">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-sm font-semibold text-gray-900">연도별 관리 요약</div>
                <div className="mt-1 text-xs text-gray-500">계약현황, 청구일정, 수금관리, 거래처별 계약현황을 회계기간 기준으로 묶어 봅니다.</div>
              </div>
              {selectedPeriodId && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    const period = periods.find((item) => item.id === selectedPeriodId)
                    if (period) openEdit(period)
                  }}
                >
                  설정 수정
                </Button>
              )}
            </div>

            {overviewLoading && <div className="py-12 text-center text-sm text-gray-400">현황을 불러오는 중...</div>}
            {!overviewLoading && !overview && <div className="py-12 text-center text-sm text-gray-400">회계기간을 선택하세요.</div>}
            {!overviewLoading && overview && (
              <div className="mt-4 space-y-4">
                <div className="grid grid-cols-6 gap-3">
                  <SummaryCard label="계약 건수" value={`${overview.summary.contractCount.toLocaleString('ko-KR')}건`} />
                  <SummaryCard label="계약 금액" value={money(overview.summary.contractAmount)} />
                  <SummaryCard label="청구 건수" value={`${overview.summary.billingCount.toLocaleString('ko-KR')}건`} />
                  <SummaryCard label="청구 금액" value={money(overview.summary.billedAmount)} />
                  <SummaryCard label="수금 금액" value={money(overview.summary.paidAmount)} />
                  <SummaryCard label="미수 잔액" value={money(overview.summary.receivableAmount)} emphasis />
                </div>

                <StatusPanel title="청구·수금 현황" labels={BILLING_STATUS_LABEL} counts={overview.billingStatusCounts} />

                <div className="overflow-hidden rounded-md border border-gray-200">
                  <div className="border-b border-gray-200 bg-gray-50 px-3 py-2 text-sm font-semibold">거래처별 연도별 계약현황</div>
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>거래처</th>
                        <th className="w-24 text-right">계약</th>
                        <th className="w-32 text-right">계약금액</th>
                        <th className="w-32 text-right">청구금액</th>
                        <th className="w-32 text-right">수금금액</th>
                        <th className="w-32 text-right">미수잔액</th>
                      </tr>
                    </thead>
                    <tbody>
                      {overview.customerSummaries.length === 0 && (
                        <tr><td colSpan={6} className="py-8 text-center text-gray-400">집계할 거래처가 없습니다.</td></tr>
                      )}
                      {overview.customerSummaries.map((row) => (
                        <tr key={row.customerId}>
                          <td className="font-medium">{row.customerName}</td>
                          <td className="text-right font-mono text-sm">{row.contractCount.toLocaleString('ko-KR')}건</td>
                          <td className="text-right font-mono text-sm">{money(row.contractAmount)}</td>
                          <td className="text-right font-mono text-sm">{money(row.billingAmount)}</td>
                          <td className="text-right font-mono text-sm">{money(row.paidAmount)}</td>
                          <td className="text-right font-mono text-sm font-semibold text-red-700">{money(row.receivableAmount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <Modal
        open={modalOpen}
        title={editing ? '회계기간 수정' : '회계기간 추가'}
        onClose={() => setModalOpen(false)}
      >
        <div className="space-y-4">
          {error && <div className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">{error}</div>}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">코드</label>
              <input
                className="form-input w-full"
                value={form.code}
                onChange={(e) => setForm((prev) => ({ ...prev, code: e.target.value.trim().toUpperCase() }))}
                placeholder="FY2027"
              />
            </div>
            <div>
              <label className="form-label">회계기간명</label>
              <input
                className="form-input w-full"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="2027 회계연도"
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <DatePartsInput
              label="시작일"
              value={form.startDate}
              onChange={(value) => setForm((prev) => ({ ...prev, startDate: value }))}
            />
            <DatePartsInput
              label="종료일"
              value={form.endDate}
              onChange={(value) => setForm((prev) => ({ ...prev, endDate: value }))}
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">상태</label>
              <select
                className="form-input w-full"
                value={form.status}
                onChange={(e) => setForm((prev) => ({ ...prev, status: e.target.value as FormState['status'] }))}
              >
                <option value="OPEN">진행</option>
                <option value="CLOSED">마감</option>
              </select>
            </div>
            <label className="mt-7 flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={form.isDefault}
                onChange={(e) => setForm((prev) => ({ ...prev, isDefault: e.target.checked }))}
              />
              기본 회계기간
            </label>
          </div>
          <div>
            <label className="form-label">메모</label>
            <textarea
              className="form-input min-h-20 w-full"
              value={form.memo}
              onChange={(e) => setForm((prev) => ({ ...prev, memo: e.target.value }))}
            />
          </div>
          <div className="flex justify-between gap-2 pt-2">
            {editing ? (
              <Button
                variant="outline"
                className="text-red-600 border-red-300 hover:bg-red-50"
                disabled={editing._count.contracts > 0 || editing._count.billingSchedules > 0}
                onClick={() => setDeleteTarget(editing)}
              >
                삭제
              </Button>
            ) : <span />}
            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setModalOpen(false)}>취소</Button>
              <Button variant="primary" loading={saving} onClick={handleSave}>저장</Button>
            </div>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={!!deleteTarget}
        title="회계기간 삭제"
        message={`${deleteTarget?.name ?? ''}을 삭제합니다. 계속하시겠습니까?`}
        confirmLabel="삭제"
        confirmVariant="danger"
        loading={deleting}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  )
}

function SummaryCard({ label, value, emphasis = false }: { label: string; value: string; emphasis?: boolean }) {
  return (
    <div className="rounded-md border border-gray-200 bg-white p-3">
      <div className="text-xs font-medium text-gray-500">{label}</div>
      <div className={`mt-2 text-base font-bold ${emphasis ? 'text-red-700' : 'text-gray-900'}`}>{value}</div>
    </div>
  )
}

function StatusPanel({
  title,
  labels,
  counts,
}: {
  title: string
  labels: Record<string, string>
  counts: Record<string, number>
}) {
  return (
    <div className="rounded-md border border-gray-200 bg-white p-3">
      <div className="text-sm font-semibold text-gray-900">{title}</div>
      <div className="mt-3 grid grid-cols-2 gap-2">
        {Object.entries(labels).map(([key, label]) => (
          <div key={key} className="flex items-center justify-between rounded-md bg-gray-50 px-3 py-2 text-sm">
            <span className="text-gray-600">{label}</span>
            <span className="font-mono font-semibold text-gray-900">{(counts[key] ?? 0).toLocaleString('ko-KR')}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
