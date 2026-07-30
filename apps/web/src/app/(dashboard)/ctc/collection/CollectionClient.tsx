'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

type FiscalPeriod = {
  id: string
  code: string
  name: string
  isDefault: boolean
}

type Receivable = {
  id: string
  note: string | null
  billingDate: string
  amount: string
  status: 'SCHEDULED' | 'INVOICED' | 'PARTIALLY_PAID' | 'OVERDUE' | 'PAID'
  invoiceNo: string | null
  invoiceSentAt: string | null
  taxInvoiceNo: string | null
  paidAmount: string | null
  paidAt: string | null
  outstandingAmount: number
  daysPastDue: number
  fiscalPeriod: { id: string; code: string; name: string } | null
  contract: {
    id: string
    contractNo: string
    isInternalSettlementTarget: boolean
    settlementCustomerName: string | null
    settlementAccountantName: string | null
    settlementCompanyContactName: string | null
    settlementCompanyContactEmail: string | null
    settlementServiceName: string | null
    customer: { id: string; name: string; contactName: string; contactEmail: string }
  }
}

type Summary = {
  totalAmount: number
  totalPaidAmount: number
  outstandingAmount: number
  count: number
}

type Meta = { total: number; page: number; totalPages: number }

const STATUS_LABEL = {
  SCHEDULED: '청구 예정',
  INVOICED: '미수',
  PARTIALLY_PAID: '부분 수금',
  OVERDUE: '연체',
  PAID: '수금 완료',
}

const STATUS_VARIANT = {
  SCHEDULED: 'draft',
  INVOICED: 'default',
  PARTIALLY_PAID: 'pending',
  OVERDUE: 'rejected',
  PAID: 'approved',
} as const

function money(value: number | string | null) {
  return Number(value ?? 0).toLocaleString('ko-KR')
}

export function CollectionClient() {
  const toast = useToast()
  const [periods, setPeriods] = useState<FiscalPeriod[]>([])
  const [fiscalPeriodId, setFiscalPeriodId] = useState('')
  const [rows, setRows] = useState<Receivable[]>([])
  const [summary, setSummary] = useState<Summary>({ totalAmount: 0, totalPaidAmount: 0, outstandingAmount: 0, count: 0 })
  const [meta, setMeta] = useState<Meta>({ total: 0, page: 1, totalPages: 1 })
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [loading, setLoading] = useState(true)
  const [includePaid, setIncludePaid] = useState(false)

  // 수금 처리 모달
  const [paidTarget, setPaidTarget] = useState<Receivable | null>(null)
  const [paidAmount, setPaidAmount] = useState('')
  const [paidAt, setPaidAt] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [paidLoading, setPaidLoading] = useState(false)

  // 수금 취소 확인
  const [cancelPaymentTarget, setCancelPaymentTarget] = useState<Receivable | null>(null)
  const [cancelPaymentLoading, setCancelPaymentLoading] = useState(false)

  useEffect(() => {
    async function loadPeriods() {
      const res = await fetch('/api/ctc/fiscal-periods')
      const json = await res.json()
      const nextPeriods = json.data ?? []
      setPeriods(nextPeriods)
      const defaultPeriod = nextPeriods.find((period: FiscalPeriod) => period.isDefault)
      if (defaultPeriod) setFiscalPeriodId(defaultPeriod.id)
    }
    loadPeriods()
  }, [])

  const fetchRows = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        ...(fiscalPeriodId && { fiscalPeriodId }),
        ...(search && { search }),
        ...(includePaid && { includePaid: 'true' }),
      })
      const res = await fetch(`/api/ctc/collection?${params}`)
      const json = await res.json()
      setRows(json.data ?? [])
      setSummary(json.summary ?? { totalAmount: 0, totalPaidAmount: 0, outstandingAmount: 0, count: 0 })
      setMeta(json.meta ?? { total: 0, page: 1, totalPages: 1 })
    } finally {
      setLoading(false)
    }
  }, [page, fiscalPeriodId, search, includePaid])

  useEffect(() => { fetchRows() }, [fetchRows])

  async function handlePaid() {
    if (!paidTarget || !paidAmount) { toast.error('수금 금액을 입력하세요'); return }
    setPaidLoading(true)
    try {
      const res = await fetch(`/api/ctc/billing-schedules/${paidTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          paidAmount: Number(paidAmount.replace(/,/g, '')),
          paidAt,
        }),
      })
      const json = await res.json()
      if (!res.ok) { toast.error(json.error ?? '처리 실패'); return }
      toast.success('수금 처리됐습니다')
      setPaidTarget(null)
      setPaidAmount('')
      setPaidAt(format(new Date(), 'yyyy-MM-dd'))
      fetchRows()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setPaidLoading(false)
    }
  }

  async function handleCancelPayment() {
    if (!cancelPaymentTarget) return
    setCancelPaymentLoading(true)
    try {
      const res = await fetch(`/api/ctc/billing-schedules/${cancelPaymentTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cancelPayment: true }),
      })
      const json = await res.json()
      if (!res.ok) { toast.error(json.error ?? '수금 취소 실패'); return }
      toast.success('수금이 취소됐습니다')
      setCancelPaymentTarget(null)
      fetchRows()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setCancelPaymentLoading(false)
    }
  }

  const cards = [
    { label: '미수 건수', value: `${summary.count.toLocaleString('ko-KR')}건` },
    { label: '청구 금액', value: `${money(summary.totalAmount)}원` },
    { label: '수금 금액', value: `${money(summary.totalPaidAmount)}원` },
    { label: '미수 잔액', value: `${money(summary.outstandingAmount)}원` },
  ]

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">미수금 관리</h1>
          <p className="mt-1 text-sm text-gray-500">회계기간별 청구 후 미수, 부분 수금, 연체 내역을 관리합니다.</p>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-3">
        {cards.map((card) => (
          <div key={card.label} className="rounded-md border border-gray-200 bg-white p-4">
            <div className="text-xs font-medium text-gray-500">{card.label}</div>
            <div className="mt-2 text-xl font-bold text-gray-900">{card.value}</div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2">
        <form
          className="flex gap-2"
          onSubmit={(e) => { e.preventDefault(); setSearch(searchInput); setPage(1) }}
        >
          <input
            className="form-input w-56"
            placeholder="계약번호·고객사·회계사 검색"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <Button type="submit" variant="outline" size="sm">검색</Button>
        </form>
        <select
          className="form-input w-56"
          value={fiscalPeriodId}
          onChange={(e) => { setFiscalPeriodId(e.target.value); setPage(1) }}
        >
          <option value="">전체 회계기간</option>
          {periods.map((period) => (
            <option key={period.id} value={period.id}>
              {period.name} ({period.code})
            </option>
          ))}
        </select>
        <label className="flex cursor-pointer items-center gap-1.5 text-sm text-gray-600">
          <input
            type="checkbox"
            className="rounded"
            checked={includePaid}
            onChange={(e) => { setIncludePaid(e.target.checked); setPage(1) }}
          />
          수금 완료 포함
        </label>
      </div>

      <div className="overflow-hidden rounded-md border border-gray-200 bg-white">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-24">청구일</th>
              <th className="w-40">계약번호</th>
              <th className="w-36">고객사</th>
              <th className="w-56">내부정산</th>
              <th className="w-44">청구서</th>
              <th className="w-28 text-right">청구금액</th>
              <th className="w-28 text-right">수금액</th>
              <th className="w-36 text-right">미수잔액</th>
              <th className="w-20">상태</th>
              <th className="w-20">회계기간</th>
              <th className="w-28">처리</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={11} className="py-10 text-center text-gray-400">불러오는 중...</td></tr>
            )}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={11} className="py-10 text-center text-gray-400">미수금 내역이 없습니다.</td></tr>
            )}
            {!loading && rows.map((row) => (
              <tr key={row.id} className={row.status === 'OVERDUE' ? 'bg-red-50 hover:bg-red-50' : 'hover:bg-gray-50'}>
                <td className="text-xs">{format(new Date(row.billingDate), 'yyyy.MM.dd', { locale: ko })}</td>
                <td className="font-mono text-xs">
                  <Link href={`/ctc/contract-draft/${row.contract.id}`} className="text-blue-600 hover:underline">
                    {row.contract.contractNo}
                  </Link>
                </td>
                <td>
                  <div className="font-medium">{row.contract.customer.name}</div>
                  <div className="text-xs text-gray-400">{row.contract.customer.contactName} · {row.contract.customer.contactEmail}</div>
                </td>
                <td>
                  {row.contract.isInternalSettlementTarget ? (
                    <div className="space-y-0.5 text-xs">
                      <div className="font-medium text-indigo-700">
                        {row.contract.settlementCustomerName || row.contract.customer.name}
                      </div>
                      <div className="text-gray-600">
                        회계사: {row.contract.settlementAccountantName || '-'}
                      </div>
                      <div className="text-gray-500">
                        담당자: {row.contract.settlementCompanyContactName || '-'}
                        {row.contract.settlementCompanyContactEmail && ` · ${row.contract.settlementCompanyContactEmail}`}
                      </div>
                      {row.contract.settlementServiceName && (
                        <div className="text-gray-500">용역: {row.contract.settlementServiceName}</div>
                      )}
                    </div>
                  ) : (
                    <span className="text-xs text-gray-300">-</span>
                  )}
                </td>
                <td className="font-mono text-xs">
                  {row.invoiceNo ?? <span className="text-gray-300">—</span>}
                  {row.invoiceSentAt && <div className="text-[10px] text-gray-400">발송 {format(new Date(row.invoiceSentAt), 'MM.dd')}</div>}
                  {row.taxInvoiceNo && <div className="text-[10px] text-emerald-600">세금계산서 {row.taxInvoiceNo}</div>}
                </td>
                <td className="text-right font-mono text-sm">{money(row.amount)}원</td>
                <td className="text-right font-mono text-sm">{money(row.paidAmount)}원</td>
                <td className="text-right font-mono text-sm font-semibold text-red-700">{money(row.outstandingAmount)}원</td>
                <td>
                  <Badge variant={STATUS_VARIANT[row.status]}>
                    {STATUS_LABEL[row.status]}
                  </Badge>
                  {row.daysPastDue > 0 && <div className="mt-1 text-[10px] text-red-600">{row.daysPastDue}일 경과</div>}
                </td>
                <td className="text-xs text-gray-500">{row.fiscalPeriod?.code ?? '날짜 기준'}</td>
                <td>
                  <div className="flex flex-wrap gap-1">
                    {row.status !== 'PAID' && (
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => {
                          setPaidTarget(row)
                          setPaidAmount(money(row.outstandingAmount))
                          setPaidAt(format(new Date(), 'yyyy-MM-dd'))
                        }}
                      >
                        수금처리
                      </Button>
                    )}
                    {(row.status === 'PAID' || Number(row.paidAmount ?? 0) > 0) && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="text-orange-600 border-orange-300 hover:bg-orange-50"
                        onClick={() => setCancelPaymentTarget(row)}
                      >
                        수금취소
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {meta.totalPages > 1 && (
        <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
      )}

      {/* ─── 수금 처리 모달 ─── */}
      <Modal
        open={!!paidTarget}
        title="수금 처리"
        onClose={() => { setPaidTarget(null); setPaidAmount(''); setPaidAt(format(new Date(), 'yyyy-MM-dd')) }}
      >
        {paidTarget && (
          <div className="space-y-4">
            <div className="rounded-md bg-gray-50 p-3 text-sm">
              <div className="font-semibold">{paidTarget.contract.customer.name}</div>
              <div className="text-gray-600">
                {paidTarget.contract.contractNo}
                {paidTarget.note && <span className="ml-2 text-blue-700">· {paidTarget.note}</span>}
              </div>
              <div className="mt-1 text-gray-500">
                청구서: {paidTarget.invoiceNo ?? '—'}
                <span className="ml-3">청구금액: {money(paidTarget.amount)}원</span>
              </div>
              {Number(paidTarget.paidAmount ?? 0) > 0 && (
                <div className="mt-1 text-emerald-700">
                  기 수금액: {money(paidTarget.paidAmount)}원
                </div>
              )}
              <div className="mt-1 font-bold text-red-700">
                미수잔액: {money(paidTarget.outstandingAmount)}원
              </div>
            </div>

            <div>
              <label className="form-label">수금 금액 <span className="text-red-500">*</span></label>
              <input
                className="form-input w-full"
                value={paidAmount}
                onChange={(e) => setPaidAmount(e.target.value)}
                placeholder="수금 금액 입력"
              />
            </div>
            <div>
              <label className="form-label">수금일</label>
              <input
                type="date"
                className="form-input w-full"
                value={paidAt}
                onChange={(e) => setPaidAt(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button
                variant="outline"
                onClick={() => { setPaidTarget(null); setPaidAmount(''); setPaidAt(format(new Date(), 'yyyy-MM-dd')) }}
              >
                취소
              </Button>
              <Button variant="primary" loading={paidLoading} onClick={handlePaid}>
                수금 처리
              </Button>
            </div>
          </div>
        )}
      </Modal>
      {/* ─── 수금 취소 확인 ─── */}
      <ConfirmDialog
        open={!!cancelPaymentTarget}
        title="수금 취소"
        message={cancelPaymentTarget
          ? `[${cancelPaymentTarget.contract.contractNo}] ${cancelPaymentTarget.contract.customer.name}\n수금액 ${money(cancelPaymentTarget.paidAmount)}원을 취소하고 미수 상태로 되돌립니다.\n계속하시겠습니까?`
          : ''}
        confirmLabel="수금 취소"
        confirmVariant="danger"
        loading={cancelPaymentLoading}
        onClose={() => setCancelPaymentTarget(null)}
        onConfirm={handleCancelPayment}
      />
    </div>
  )
}
