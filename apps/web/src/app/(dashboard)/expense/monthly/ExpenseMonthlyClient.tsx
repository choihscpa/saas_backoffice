'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

type MonthlyData = {
  task: {
    id: string
    period: string
    status: string
    requestedTo: string | null
    batches: Array<{ id: string; cardCompany: string; cardOwnerType: string; rowCount: number }>
    vouchers: Array<{ id: string; voucherNo: string; title: string; status: string; totalAmount: string }>
  }
  collectionTargets: Array<{
    cardCompany: string
    cardOwnerType: string
    label: string
    batchCount: number
    rowCount: number
    lastCollectedAt: string | null
    collected: boolean
  }>
  summary: {
    statementCount: number
    unclassifiedCount: number
    classifiedCount: number
    personalExcludedCount: number
    voucherableAmount: number
    collectedTargetCount: number
    totalTargetCount: number
  }
}

type AnnualReportData = {
  year: string
  kpis: {
    annualAmount: number
    annualPersonalAmount: number
    monthlyAverage: number
    activeMonthCount: number
    peakPeriod: string
    peakAmount: number
    maxMonthlyAmount: number
  }
  monthly: Array<{
    month: number
    period: string
    amount: number
    count: number
    personalAmount: number
    personalCount: number
    unclassifiedCount: number
  }>
  categoryTotals: Array<{ key: string; label: string; amount: number; count: number; share: number }>
  cardTotals: Array<{ key: string; label: string; amount: number; count: number; share: number }>
  cardColumns: Array<{ key: string; label: string; amount: number; count: number }>
  expenseMatrix: Array<{
    key: string
    label: string
    amount: number
    count: number
    share: number
    cardAmounts: Record<string, number>
  }>
  personalTotals: Array<{ key: string; label: string; amount: number; count: number; share: number }>
  selectedPeriod: {
    period: string
    amount: number
    personalAmount: number
    cardColumns: Array<{ key: string; label: string; amount: number; count: number }>
    expenseMatrix: Array<{
      key: string
      label: string
      amount: number
      count: number
      share: number
      cardAmounts: Record<string, number>
    }>
    personalTotals: Array<{ key: string; label: string; amount: number; count: number; share: number }>
  }
}

type DrilldownFilter = {
  expenseCategory: string
  categoryLabel: string
  period?: string
  cardKey?: string
  cardLabel?: string
}

type DrilldownStatement = {
  id: string
  period: string
  usedAt: string
  cardCompany: string
  cardOwnerType: string
  cardLast4: string | null
  approvalNo: string | null
  merchantName: string
  merchantBizNo: string | null
  amount: string
  supplyAmount: string | null
  taxAmount: string | null
  expenseMemo: string | null
}

type DrilldownData = {
  count: number
  totalAmount: number
  statements: DrilldownStatement[]
}

const STATUS_LABEL: Record<string, string> = {
  PENDING: '대기',
  COLLECTING: '수집중',
  CLASSIFYING: '분류중',
  VOUCHER_DRAFTED: '결의서 작성',
  ERP_INPUT: 'ERP 입력',
  EVIDENCE_READY: '증빙 준비',
  REQUESTED: '담당자 요청',
  COMPLETED: '완료',
}

function currentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function thousandMoney(value: number | string) {
  return Math.round(Number(value) / 1000).toLocaleString('ko-KR')
}

function percent(value: number) {
  return `${Math.round(value * 1000) / 10}%`
}

export function ExpenseMonthlyClient() {
  const [period, setPeriod] = useState(currentMonth())
  const [year, setYear] = useState(() => currentMonth().slice(0, 4))
  const [data, setData] = useState<MonthlyData | null>(null)
  const [annualData, setAnnualData] = useState<AnnualReportData | null>(null)
  const [loading, setLoading] = useState(true)
  const [annualLoading, setAnnualLoading] = useState(true)
  const [drilldownFilter, setDrilldownFilter] = useState<DrilldownFilter | null>(null)
  const [drilldownData, setDrilldownData] = useState<DrilldownData | null>(null)
  const [drilldownLoading, setDrilldownLoading] = useState(false)
  const [message, setMessage] = useState('')

  const fetchData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/expense/monthly?period=${period}`)
      const json = await res.json()
      setData(json.data ?? null)
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => { fetchData() }, [fetchData])

  const fetchAnnualData = useCallback(async () => {
    setAnnualLoading(true)
    try {
      const params = new URLSearchParams({ year, period })
      const res = await fetch(`/api/expense/annual-report?${params.toString()}`, { credentials: 'same-origin' })
      const json = await res.json()
      setAnnualData(json.data ?? null)
    } finally {
      setAnnualLoading(false)
    }
  }, [year, period])

  useEffect(() => { fetchAnnualData() }, [fetchAnnualData])

  useEffect(() => {
    setDrilldownFilter(null)
    setDrilldownData(null)
  }, [year])

  async function updateStatus(status: string) {
    await fetch('/api/expense/monthly', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ period, status }),
    })
    fetchData()
  }

  function downloadSummary() {
    window.location.href = `/api/expense/summary/export?period=${period}`
  }

  function downloadPersonalLedger() {
    window.location.href = `/api/expense/personal-ledger/export?period=${period}`
  }

  async function openDrilldown(filter: DrilldownFilter) {
    setDrilldownFilter(filter)
    setDrilldownLoading(true)
    try {
      const params = new URLSearchParams({
        year,
        expenseCategory: filter.expenseCategory,
      })
      if (filter.period) params.set('period', filter.period)
      if (filter.cardKey) {
        const [cardCompany, cardOwnerType] = filter.cardKey.split(':')
        if (cardCompany) params.set('cardCompany', cardCompany)
        if (cardOwnerType) params.set('cardOwnerType', cardOwnerType)
      }
      const res = await fetch(`/api/expense/annual-report/details?${params.toString()}`, { credentials: 'same-origin' })
      const json = await res.json().catch(() => ({}))
      setDrilldownData(json.data ?? { count: 0, totalAmount: 0, statements: [] })
    } finally {
      setDrilldownLoading(false)
    }
  }

  async function sharePersonalLedger() {
    setMessage('')
    try {
      const res = await fetch(`/api/expense/personal-ledger/export?period=${period}`, { credentials: 'same-origin' })
      if (!res.ok) {
        setMessage('개인가계부 파일 생성에 실패했습니다.')
        return
      }
      const blob = await res.blob()
      const file = new File([blob], `개인가계부_${period}.xlsx`, {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      })
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({
          title: `${period} 개인사용 가계부`,
          text: `${period} 개인사용 가계부 파일입니다.`,
          files: [file],
        })
        return
      }
      downloadPersonalLedger()
      setMessage('이 브라우저에서는 바로 공유가 지원되지 않아 개인가계부 파일을 다운로드했습니다.')
    } catch {
      setMessage('개인가계부 공유 중 오류가 발생했습니다.')
    }
  }

  const cards = [
    { label: '수집 대상', value: `${data?.summary.collectedTargetCount ?? 0}/${data?.summary.totalTargetCount ?? 4}` },
    { label: '카드내역', value: `${data?.summary.statementCount ?? 0}건` },
    { label: '미분류', value: `${data?.summary.unclassifiedCount ?? 0}건` },
    { label: '청구대상 금액', value: `${thousandMoney(data?.summary.voucherableAmount ?? 0)}천원` },
  ]

  const annualCards = [
    { label: '연간 청구금액', value: `${thousandMoney(annualData?.kpis.annualAmount ?? 0)}천원` },
    { label: '개인사용분', value: `${thousandMoney(annualData?.kpis.annualPersonalAmount ?? 0)}천원` },
    { label: '월평균', value: `${thousandMoney(Math.round(annualData?.kpis.monthlyAverage ?? 0))}천원` },
    { label: '최고 월', value: annualData ? `${annualData.kpis.peakPeriod} · ${thousandMoney(annualData.kpis.peakAmount)}천원` : '-' },
  ]

  const progressPanel = data ? (
    <div className="rounded-md border border-gray-200 bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold text-gray-900">{data.task.period} 경비청구 진행상태</div>
          <div className="mt-1">
            <Badge variant="pending">{STATUS_LABEL[data.task.status] ?? data.task.status}</Badge>
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="outline" onClick={downloadSummary}>집계표 다운로드</Button>
          <Button variant="outline" onClick={downloadPersonalLedger}>개인가계부 다운로드</Button>
          <Button variant="outline" onClick={sharePersonalLedger}>개인가계부 공유</Button>
          <Link href={`/expense/statements?period=${period}`}><Button variant="outline">카드내역 집계</Button></Link>
          <Link href={`/expense/claim-request?period=${period}`}><Button variant="outline">경비청구 요청메일</Button></Link>
          <Link href={`/expense/vouchers?period=${period}`}><Button variant="outline">지출결의서</Button></Link>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        {['COLLECTING', 'CLASSIFYING', 'VOUCHER_DRAFTED', 'ERP_INPUT', 'EVIDENCE_READY', 'COMPLETED'].map((status) => (
          <Button key={status} variant="outline" size="sm" onClick={() => updateStatus(status)}>
            {STATUS_LABEL[status]}
          </Button>
        ))}
      </div>
    </div>
  ) : null

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">연간경비요약</h1>
          <p className="mt-1 text-sm text-gray-500">요약부터 카드내역 집계, 경비청구 요청메일, 지출결의서까지 월별 흐름을 확인합니다.</p>
        </div>
        <input
          type="month"
          className="form-input w-40"
          value={period}
          onChange={(e) => setPeriod(e.target.value)}
        />
      </div>

      {loading && !data && <div className="rounded-md border bg-white p-6 text-sm text-gray-400">불러오는 중...</div>}
      {data && (
        <>
          {message && <div className="rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-700">{message}</div>}
          {progressPanel}

          <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
            {cards.map((card) => (
              <div key={card.label} className="rounded-md border border-gray-200 bg-white p-4">
                <div className="text-xs font-medium text-gray-500">{card.label}</div>
                <div className="mt-2 text-xl font-bold text-gray-900">{card.value}</div>
              </div>
            ))}
          </div>

          <div className="rounded-md border border-gray-200 bg-white">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
              <div>
                <div className="text-sm font-semibold text-gray-900">요약</div>
                <div className="mt-1 text-xs text-gray-500">월을 클릭하면 아래 월별 작업 대상이 바뀝니다.</div>
              </div>
              <select className="form-input w-28" value={year} onChange={(event) => setYear(event.target.value)}>
                {Array.from({ length: 5 }, (_, index) => String(new Date().getFullYear() - 2 + index)).map((value) => (
                  <option key={value} value={value}>{value}년</option>
                ))}
              </select>
            </div>
            {annualLoading && !annualData && <div className="px-4 py-8 text-sm text-gray-400">연간 보고 데이터를 불러오는 중...</div>}
            {annualData && (
              <div className="space-y-4 p-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
                  {annualCards.map((card) => (
                    <div key={card.label} className="rounded-md border border-gray-200 p-4">
                      <div className="text-xs font-medium text-gray-500">{card.label}</div>
                      <div className="mt-2 text-lg font-bold text-gray-900">{card.value}</div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(280px,0.75fr)_minmax(520px,1.65fr)_minmax(280px,0.85fr)]">
                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-gray-900">월별 청구금액</div>
                      <div className="text-xs text-gray-500">단위: 천원</div>
                    </div>
                    <div className="space-y-2">
                      {annualData.monthly.map((row) => {
                        const width = annualData.kpis.maxMonthlyAmount > 0
                          ? Math.max(4, Math.round((row.amount / annualData.kpis.maxMonthlyAmount) * 100))
                          : 0
                        return (
                          <button
                            key={row.period}
                            type="button"
                            className={`grid grid-cols-[52px_1fr_120px] items-center gap-3 rounded px-2 py-1 text-left text-xs transition-colors ${period === row.period ? 'bg-primary-50' : 'hover:bg-gray-50'}`}
                            onClick={() => setPeriod(row.period)}
                          >
                            <div className="font-medium text-gray-600">{row.month}월</div>
                            <div className="h-7 rounded bg-gray-100">
                              <div
                                className="h-7 rounded bg-gray-900"
                                style={{ width: `${width}%` }}
                              />
                            </div>
                            <div className="text-right font-mono text-gray-900">
                              <div>{thousandMoney(row.amount)}천원</div>
                              {row.personalAmount > 0 && <div className="text-[11px] text-gray-500">개인 {thousandMoney(row.personalAmount)}천원</div>}
                            </div>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="min-w-0">
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-gray-900">{annualData.selectedPeriod.period} 분류·카드별 누계</div>
                      <div className="text-xs text-gray-500">단위: 천원</div>
                    </div>
                    <div className="overflow-x-auto rounded-md border border-gray-200">
                      <table className="data-table min-w-[520px]">
                        <thead>
                          <tr>
                            <th className="w-24">분류</th>
                            {annualData.selectedPeriod.cardColumns.map((column) => (
                              <th key={column.key} className="w-20 text-right">{column.label}</th>
                            ))}
                            <th className="w-20 text-right">합계</th>
                            <th className="w-14 text-right">비중</th>
                          </tr>
                        </thead>
                        <tbody>
                          {annualData.selectedPeriod.expenseMatrix.map((row) => (
                            <tr key={row.key}>
                              <td className="font-medium">
                                <button
                                  type="button"
                                  className="font-medium text-primary-700 hover:text-primary-900"
                                  onClick={() => openDrilldown({ expenseCategory: row.key, categoryLabel: row.label, period: annualData.selectedPeriod.period })}
                                >
                                  {row.label}
                                </button>
                              </td>
                              {annualData.selectedPeriod.cardColumns.map((column) => (
                                <td key={`${row.key}:${column.key}`} className="text-right font-mono">
                                  {row.cardAmounts[column.key] ? (
                                    <button
                                      type="button"
                                      className="font-mono text-primary-700 hover:text-primary-900"
                                      onClick={() => openDrilldown({
                                        expenseCategory: row.key,
                                        categoryLabel: row.label,
                                        period: annualData.selectedPeriod.period,
                                        cardKey: column.key,
                                        cardLabel: column.label,
                                      })}
                                    >
                                      {thousandMoney(row.cardAmounts[column.key])}
                                    </button>
                                  ) : '-'}
                                </td>
                              ))}
                              <td className="text-right font-mono font-semibold">
                                <button
                                  type="button"
                                  className="font-mono font-semibold text-primary-700 hover:text-primary-900"
                                  onClick={() => openDrilldown({ expenseCategory: row.key, categoryLabel: row.label, period: annualData.selectedPeriod.period })}
                                >
                                  {thousandMoney(row.amount)}
                                </button>
                              </td>
                              <td className="text-right font-mono">{percent(row.share)}</td>
                            </tr>
                          ))}
                          {annualData.selectedPeriod.expenseMatrix.length > 0 && (
                            <tr className="bg-gray-50 font-semibold">
                              <td>합계</td>
                              {annualData.selectedPeriod.cardColumns.map((column) => (
                                <td key={`total:${column.key}`} className="text-right font-mono">{thousandMoney(column.amount)}</td>
                              ))}
                              <td className="text-right font-mono">{thousandMoney(annualData.selectedPeriod.amount)}</td>
                              <td className="text-right font-mono">100%</td>
                            </tr>
                          )}
                          {annualData.selectedPeriod.expenseMatrix.length === 0 && (
                            <tr><td colSpan={annualData.selectedPeriod.cardColumns.length + 3} className="py-6 text-center text-gray-400">청구 내역이 없습니다.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between gap-2">
                      <div className="text-sm font-semibold text-gray-900">{annualData.selectedPeriod.period} 개인사용분 집계</div>
                      <div className="text-xs text-gray-500">단위: 천원</div>
                    </div>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>구분</th>
                          <th className="w-20 text-right">건수</th>
                          <th className="w-32 text-right">비중</th>
                          <th className="w-36 text-right">금액</th>
                        </tr>
                      </thead>
                      <tbody>
                        {annualData.selectedPeriod.personalTotals.slice(0, 8).map((row) => (
                          <tr key={row.key}>
                            <td>{row.label}</td>
                            <td className="text-right font-mono">{row.count}</td>
                            <td className="text-right font-mono">{percent(row.share)}</td>
                            <td className="text-right font-mono">{thousandMoney(row.amount)}천원</td>
                          </tr>
                        ))}
                        {annualData.selectedPeriod.personalTotals.length === 0 && (
                          <tr><td colSpan={4} className="py-6 text-center text-gray-400">개인사용분이 없습니다.</td></tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
                {drilldownFilter && (
                  <div className="rounded-md border border-gray-200 bg-gray-50 p-4">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div>
                        <div className="text-sm font-semibold text-gray-900">
                          상세내역: {drilldownFilter.categoryLabel}
                          {drilldownFilter.period ? ` · ${drilldownFilter.period}` : ` · ${year}년`}
                          {drilldownFilter.cardLabel ? ` · ${drilldownFilter.cardLabel}` : ''}
                        </div>
                        <div className="mt-1 text-xs text-gray-500">
                          {drilldownLoading
                            ? '불러오는 중...'
                            : `${drilldownData?.count ?? 0}건 · ${thousandMoney(drilldownData?.totalAmount ?? 0)}천원`}
                        </div>
                      </div>
                      <Button variant="outline" size="sm" onClick={() => { setDrilldownFilter(null); setDrilldownData(null) }}>
                        닫기
                      </Button>
                    </div>
                    <div className="max-h-80 overflow-auto rounded-md border border-gray-200 bg-white">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th className="w-20">월</th>
                            <th className="w-24">사용일</th>
                            <th className="w-32">카드</th>
                            <th>사용처</th>
                            <th className="w-24">승인번호</th>
                            <th className="w-28 text-right">금액</th>
                            <th className="w-40">적요</th>
                          </tr>
                        </thead>
                        <tbody>
                          {drilldownLoading && (
                            <tr><td colSpan={7} className="py-6 text-center text-gray-400">불러오는 중...</td></tr>
                          )}
                          {!drilldownLoading && drilldownData?.statements.map((row) => (
                            <tr key={row.id}>
                              <td className="font-mono text-xs">{row.period}</td>
                              <td className="text-xs">{new Date(row.usedAt).toLocaleDateString('ko-KR')}</td>
                              <td className="text-xs">
                                <div>{row.cardCompany} · {row.cardOwnerType === 'CORPORATE' ? '법인' : '개인'}</div>
                                {row.cardLast4 && <div className="text-gray-400">끝 {row.cardLast4}</div>}
                              </td>
                              <td>
                                <div>{row.merchantName}</div>
                                {row.merchantBizNo && <div className="text-xs text-gray-400">{row.merchantBizNo}</div>}
                              </td>
                              <td className="font-mono text-xs">{row.approvalNo ?? '-'}</td>
                              <td className="text-right font-mono">{thousandMoney(row.amount)}천원</td>
                              <td className="text-xs">{row.expenseMemo ?? '-'}</td>
                            </tr>
                          ))}
                          {!drilldownLoading && (drilldownData?.statements.length ?? 0) === 0 && (
                            <tr><td colSpan={7} className="py-6 text-center text-gray-400">상세내역이 없습니다.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
                <div className="border-t border-gray-200 pt-4">
                  <div className="mb-3 text-sm font-semibold text-gray-900">총 누계</div>
                  <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(520px,1.65fr)_minmax(280px,0.85fr)]">
                    <div className="min-w-0">
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="text-sm font-semibold text-gray-900">{year}년 분류·카드별 누계</div>
                        <div className="text-xs text-gray-500">단위: 천원</div>
                      </div>
                      <div className="overflow-x-auto rounded-md border border-gray-200">
                        <table className="data-table min-w-[520px]">
                          <thead>
                            <tr>
                              <th className="w-24">분류</th>
                              {annualData.cardColumns.map((column) => (
                                <th key={column.key} className="w-20 text-right">{column.label}</th>
                              ))}
                              <th className="w-20 text-right">합계</th>
                              <th className="w-14 text-right">비중</th>
                            </tr>
                          </thead>
                          <tbody>
                            {annualData.expenseMatrix.map((row) => (
                              <tr key={row.key}>
                                <td className="font-medium">
                                  <button
                                    type="button"
                                    className="font-medium text-primary-700 hover:text-primary-900"
                                    onClick={() => openDrilldown({ expenseCategory: row.key, categoryLabel: row.label })}
                                  >
                                    {row.label}
                                  </button>
                                </td>
                                {annualData.cardColumns.map((column) => (
                                  <td key={`${row.key}:${column.key}`} className="text-right font-mono">
                                    {row.cardAmounts[column.key] ? (
                                      <button
                                        type="button"
                                        className="font-mono text-primary-700 hover:text-primary-900"
                                        onClick={() => openDrilldown({
                                          expenseCategory: row.key,
                                          categoryLabel: row.label,
                                          cardKey: column.key,
                                          cardLabel: column.label,
                                        })}
                                      >
                                        {thousandMoney(row.cardAmounts[column.key])}
                                      </button>
                                    ) : '-'}
                                  </td>
                                ))}
                                <td className="text-right font-mono font-semibold">
                                  <button
                                    type="button"
                                    className="font-mono font-semibold text-primary-700 hover:text-primary-900"
                                    onClick={() => openDrilldown({ expenseCategory: row.key, categoryLabel: row.label })}
                                  >
                                    {thousandMoney(row.amount)}
                                  </button>
                                </td>
                                <td className="text-right font-mono">{percent(row.share)}</td>
                              </tr>
                            ))}
                            {annualData.expenseMatrix.length > 0 && (
                              <tr className="bg-gray-50 font-semibold">
                                <td>합계</td>
                                {annualData.cardColumns.map((column) => (
                                  <td key={`annual-total:${column.key}`} className="text-right font-mono">{thousandMoney(column.amount)}</td>
                                ))}
                                <td className="text-right font-mono">{thousandMoney(annualData.kpis.annualAmount)}</td>
                                <td className="text-right font-mono">100%</td>
                              </tr>
                            )}
                            {annualData.expenseMatrix.length === 0 && (
                              <tr><td colSpan={annualData.cardColumns.length + 3} className="py-6 text-center text-gray-400">청구 내역이 없습니다.</td></tr>
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    <div>
                      <div className="mb-2 flex items-center justify-between gap-2">
                        <div className="text-sm font-semibold text-gray-900">{year}년 개인사용분 집계</div>
                        <div className="text-xs text-gray-500">단위: 천원</div>
                      </div>
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>구분</th>
                            <th className="w-20 text-right">건수</th>
                            <th className="w-32 text-right">비중</th>
                            <th className="w-36 text-right">금액</th>
                          </tr>
                        </thead>
                        <tbody>
                          {annualData.personalTotals.slice(0, 8).map((row) => (
                            <tr key={row.key}>
                              <td>{row.label}</td>
                              <td className="text-right font-mono">{row.count}</td>
                              <td className="text-right font-mono">{percent(row.share)}</td>
                              <td className="text-right font-mono">{thousandMoney(row.amount)}천원</td>
                            </tr>
                          ))}
                          {annualData.personalTotals.length === 0 && (
                            <tr><td colSpan={4} className="py-6 text-center text-gray-400">개인사용분이 없습니다.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

        </>
      )}
    </div>
  )
}
