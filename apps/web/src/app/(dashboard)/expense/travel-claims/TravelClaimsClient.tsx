'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { format } from 'date-fns'
import { useCallback, useEffect, useMemo, useState } from 'react'

type TravelRate = {
  tripScope: string
  positionTitle: string
  lodgingGapji: number
  lodgingEulji: number
  mealGapji: number
  mealEulji: number
  dailyAllowance: number
  currency: string
}

type TemplateSummary = {
  fileName: string
  rates: TravelRate[]
}

type TravelClaim = {
  id: string
  claimNo: string
  period: string
  customerName: string
  destination: string
  travelerNames: string
  workStartDate: string
  workEndDate: string
  status: string
  totalAmount: string
  generatedPdfKey: string | null
  mailSentTo: string | null
  createdAt: string
  applicant: { name: string }
  items: Array<{ id: string; itemType: string; description: string; claimAmount: string; quantity: number }>
  evidences: Array<{ id: string; evidenceType: string; fileName: string }>
}

type ContractOption = {
  id: string
  contractNo: string
  amount: string
  startDate: string
  customer: { name: string }
}

type ApiList<T> = { data?: T[] }
type ApiData<T> = { data?: T; error?: string }
type ContractResponse = { data?: ContractOption[] }
type ApiErrorResponse = {
  error?: unknown
}
type TravelDayForm = {
  id: string
  usedAt: string
  routeLabel: string
  airRailAmount: string
  carAmount: string
  taxiAmount: string
  lodgingAmount: string
  mealAmount: string
  dailyAllowanceAmount: string
  memo: string
}

type TravelItemPayload = {
  usedAt: string
  itemType: 'TRANSPORT' | 'LODGING' | 'MEAL' | 'DAILY_ALLOWANCE' | 'TOLL' | 'TAXI' | 'OTHER'
  description: string
  actualAmount: number
  allowanceAmount: number
  claimAmount: number
  quantity: number
  memo?: string
}

const statusLabel: Record<string, string> = {
  DRAFT: '작성중',
  PDF_GENERATED: 'PDF 생성',
  REQUESTED: '요청 완료',
  APPROVED: '승인',
  REJECTED: '반려',
  ERP_SENT: 'ERP 전송',
}

const evidenceOptions = [
  ['기차표', '기차표'],
  ['항공', '항공'],
  ['하이패스', '하이패스'],
  ['기차표/하이패스', '기차표/하이패스'],
]

function today() {
  return new Date().toISOString().slice(0, 10)
}

function currentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function toAmount(value: string) {
  const parsed = Number(value.replace(/,/g, ''))
  return Number.isFinite(parsed) ? parsed : 0
}

function enumerateDates(startValue: string, endValue: string) {
  const start = new Date(startValue)
  const end = new Date(endValue)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) return [today()]
  const dates: string[] = []
  const cursor = new Date(start)
  while (cursor <= end) {
    dates.push(cursor.toISOString().slice(0, 10))
    cursor.setDate(cursor.getDate() + 1)
  }
  return dates
}

function newTravelDay(
  usedAt: string,
  routeLabel: string,
  lodgingAmount: number,
  mealAmount: number,
  dailyAllowanceAmount: number,
): TravelDayForm {
  return {
    id: `day-${usedAt}-${Math.random().toString(36).slice(2)}`,
    usedAt,
    routeLabel,
    airRailAmount: '0',
    carAmount: '0',
    taxiAmount: '0',
    lodgingAmount: String(lodgingAmount),
    mealAmount: String(mealAmount),
    dailyAllowanceAmount: String(dailyAllowanceAmount),
    memo: '',
  }
}

function travelDayTotal(day: TravelDayForm) {
  return toAmount(day.airRailAmount)
    + toAmount(day.carAmount)
    + toAmount(day.taxiAmount)
    + toAmount(day.lodgingAmount)
    + toAmount(day.mealAmount)
    + toAmount(day.dailyAllowanceAmount)
}

function errorMessage(json: ApiErrorResponse | null, fallback: string) {
  const error = json?.error
  if (typeof error === 'string') return error
  if (error && typeof error === 'object') {
    const flattened = error as {
      formErrors?: unknown
      fieldErrors?: Record<string, unknown>
    }
    if (Array.isArray(flattened.formErrors) && typeof flattened.formErrors[0] === 'string') {
      return flattened.formErrors[0]
    }
    if (flattened.fieldErrors) {
      for (const messages of Object.values(flattened.fieldErrors)) {
        if (Array.isArray(messages) && typeof messages[0] === 'string') return messages[0]
      }
    }
  }
  return fallback
}

type TravelClaimsClientProps = {
  mode?: 'create' | 'list' | 'all'
}

export function TravelClaimsClient({ mode = 'all' }: TravelClaimsClientProps) {
  const [period, setPeriod] = useState(currentMonth())
  const [claims, setClaims] = useState<TravelClaim[]>([])
  const [template, setTemplate] = useState<TemplateSummary | null>(null)
  const [contracts, setContracts] = useState<ContractOption[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [pdfTarget, setPdfTarget] = useState('')
  const [mailTarget, setMailTarget] = useState('')
  const [deleteTarget, setDeleteTarget] = useState('')
  const [message, setMessage] = useState('')
  const [mailTo, setMailTo] = useState('')
  const [travelDays, setTravelDays] = useState<TravelDayForm[]>([])
  const [form, setForm] = useState({
    contractId: '',
    customerName: '',
    workDescription: '',
    detailDescription: '',
    evidenceSummary: '기차표',
    accountantName: '최형섭',
    applicantLabel: '감사 90부 최형섭 (인)',
    contractAmount: '',
    contractDate: '',
    workStartDate: today(),
    workEndDate: today(),
    claimDate: today(),
    destination: '',
    travelerNames: '최형섭',
    departmentLabel: '90부',
    extraNotes: '',
    positionTitle: '담당회계사',
    areaType: 'GAPJI',
  })
  const pageTitle = mode === 'list' ? '출장비 청구목록' : '출장비 청구'
  const pageDescription = mode === 'list'
    ? '작성된 출장비 청구서를 확인하고 PDF 생성, 메일 발송, 삭제를 처리합니다.'
    : '확인된 출장비 엑셀 양식을 기준으로 4개 서식을 작성하고 PDF 요청 메일을 보냅니다.'

  const domesticRates = useMemo(
    () => template?.rates.filter((rate) => rate.tripScope === 'DOMESTIC') ?? [],
    [template],
  )
  const selectedRate = domesticRates.find((rate) => rate.positionTitle === form.positionTitle)
  const dayCount = useMemo(() => {
    const start = new Date(form.workStartDate)
    const end = new Date(form.workEndDate)
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 1
    return Math.max(1, Math.floor((Date.UTC(end.getFullYear(), end.getMonth(), end.getDate()) - Date.UTC(start.getFullYear(), start.getMonth(), start.getDate())) / 86400000) + 1)
  }, [form.workEndDate, form.workStartDate])
  const allowancePreview = useMemo(() => {
    if (!selectedRate) return { lodging: 0, meal: 0, daily: 0, total: 0 }
    const lodgingRate = form.areaType === 'GAPJI' ? selectedRate.lodgingGapji : selectedRate.lodgingEulji
    const mealRate = form.areaType === 'GAPJI' ? selectedRate.mealGapji : selectedRate.mealEulji
    const lodging = lodgingRate * Math.max(0, dayCount - 1)
    const meal = mealRate * dayCount
    const daily = selectedRate.dailyAllowance * dayCount
    const total = travelDays.reduce((sum, day) => sum + travelDayTotal(day), 0)
    return { lodging, meal, daily, total }
  }, [dayCount, form.areaType, selectedRate, travelDays])

  const fetchClaims = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(`/api/expense/travel-claims?period=${period}`, { credentials: 'same-origin' })
      const json = await res.json() as ApiList<TravelClaim>
      setClaims(json.data ?? [])
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => {
    fetch('/api/expense/travel-claims/template', { credentials: 'same-origin' })
      .then((res) => res.json())
      .then((json: ApiData<TemplateSummary>) => setTemplate(json.data ?? null))
      .catch(() => setTemplate(null))
    fetch('/api/ctc/contracts', { credentials: 'same-origin' })
      .then((res) => res.json())
      .then((json: ContractResponse) => setContracts(json.data ?? []))
      .catch(() => setContracts([]))
  }, [])

  useEffect(() => { fetchClaims() }, [fetchClaims])

  function updateField(name: keyof typeof form, value: string) {
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  function updateTravelDay(id: string, patch: Partial<TravelDayForm>) {
    setTravelDays((prev) => prev.map((day) => (day.id === id ? { ...day, ...patch } : day)))
  }

  function addTravelDay() {
    setTravelDays((prev) => [
      ...prev,
      {
        id: `manual-${Date.now()}`,
        usedAt: form.workStartDate,
        routeLabel: '',
        airRailAmount: '0',
        carAmount: '0',
        taxiAmount: '0',
        lodgingAmount: '0',
        mealAmount: '0',
        dailyAllowanceAmount: '0',
        memo: '',
      },
    ])
  }

  function removeTravelDay(id: string) {
    setTravelDays((prev) => prev.filter((day) => day.id !== id))
  }

  function rebuildTravelDays() {
    setTravelDays(makeDefaultTravelDays())
  }

  function makeDefaultTravelDays(): TravelDayForm[] {
    const dates = enumerateDates(form.workStartDate, form.workEndDate)
    const lodgingRate = selectedRate ? (form.areaType === 'GAPJI' ? selectedRate.lodgingGapji : selectedRate.lodgingEulji) : 0
    const mealRate = selectedRate ? (form.areaType === 'GAPJI' ? selectedRate.mealGapji : selectedRate.mealEulji) : 0
    const dailyRate = selectedRate?.dailyAllowance ?? 0

    return dates.map((date, index) => {
      const isFirst = index === 0
      const isLast = index === dates.length - 1
      const routeLabel = isFirst
        ? `서울/${form.destination || '출장지'}`
        : isLast && dates.length > 1
          ? `${form.destination || '출장지'}/서울`
          : ''
      const lodgingAmount = index < dates.length - 1 ? lodgingRate : 0
      return newTravelDay(date, routeLabel, lodgingAmount, mealRate, dailyRate)
    })
  }

  function buildTravelItemsPayload() {
    return travelDays.flatMap((day) => {
      const items: TravelItemPayload[] = []
      const airRailAmount = toAmount(day.airRailAmount)
      const carAmount = toAmount(day.carAmount)
      const taxiAmount = toAmount(day.taxiAmount)
      const lodgingAmount = toAmount(day.lodgingAmount)
      const mealAmount = toAmount(day.mealAmount)
      const dailyAllowanceAmount = toAmount(day.dailyAllowanceAmount)
      if (airRailAmount > 0) {
        items.push({ usedAt: day.usedAt, itemType: 'TRANSPORT', description: day.routeLabel || '항공·철도', actualAmount: airRailAmount, allowanceAmount: 0, claimAmount: airRailAmount, quantity: 1, memo: day.memo || undefined })
      }
      if (carAmount > 0) {
        items.push({ usedAt: day.usedAt, itemType: 'TOLL', description: '자동차/하이패스', actualAmount: carAmount, allowanceAmount: 0, claimAmount: carAmount, quantity: 1, memo: day.memo || undefined })
      }
      if (taxiAmount > 0) {
        items.push({ usedAt: day.usedAt, itemType: 'TAXI', description: '택시비', actualAmount: taxiAmount, allowanceAmount: 0, claimAmount: taxiAmount, quantity: 1, memo: day.memo || undefined })
      }
      if (lodgingAmount > 0) {
        items.push({ usedAt: day.usedAt, itemType: 'LODGING', description: '숙박비', actualAmount: 0, allowanceAmount: lodgingAmount, claimAmount: lodgingAmount, quantity: 1, memo: day.memo || undefined })
      }
      if (mealAmount > 0) {
        items.push({ usedAt: day.usedAt, itemType: 'MEAL', description: '식비', actualAmount: 0, allowanceAmount: mealAmount, claimAmount: mealAmount, quantity: 1, memo: day.memo || undefined })
      }
      if (dailyAllowanceAmount > 0) {
        items.push({ usedAt: day.usedAt, itemType: 'DAILY_ALLOWANCE', description: '일비', actualAmount: 0, allowanceAmount: dailyAllowanceAmount, claimAmount: dailyAllowanceAmount, quantity: 1, memo: day.memo || undefined })
      }
      return items
    })
  }

  useEffect(() => {
    if (travelDays.length === 0 && domesticRates.length > 0) {
      setTravelDays(makeDefaultTravelDays())
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [domesticRates.length])

  function selectContract(contractId: string) {
    const contract = contracts.find((row) => row.id === contractId)
    setForm((prev) => ({
      ...prev,
      contractId,
      customerName: contract?.customer.name ?? prev.customerName,
      contractAmount: contract ? String(Number(contract.amount)) : prev.contractAmount,
      contractDate: contract ? contract.startDate.slice(0, 10) : prev.contractDate,
    }))
  }

  async function createClaim() {
    setSaving(true)
    setMessage('')
    try {
      const res = await fetch('/api/expense/travel-claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          ...form,
          contractAmount: form.contractAmount ? Number(form.contractAmount) : undefined,
          travelItems: buildTravelItemsPayload(),
        }),
      })
      const json = await res.json().catch(() => null) as ApiData<TravelClaim> | null
      if (!res.ok) {
        setMessage(errorMessage(json, '출장비 청구서 생성에 실패했습니다.'))
        return
      }
      setMessage(`${json?.data?.claimNo ?? '출장비 청구서'}를 생성했습니다.`)
      setPeriod(form.workStartDate.slice(0, 7))
      fetchClaims()
    } finally {
      setSaving(false)
    }
  }

  async function generatePdf(claimId: string) {
    setPdfTarget(claimId)
    setMessage('')
    try {
      const res = await fetch(`/api/expense/travel-claims/${claimId}/pdf`, {
        method: 'POST',
        credentials: 'same-origin',
      })
      const json = await res.json().catch(() => null) as ApiData<TravelClaim> | null
      if (!res.ok) {
        setMessage(errorMessage(json, 'PDF 생성에 실패했습니다.'))
        return
      }
      setMessage('출장비 청구 PDF를 생성했습니다.')
      fetchClaims()
    } finally {
      setPdfTarget('')
    }
  }

  async function sendMail(claim: TravelClaim) {
    if (!mailTo) {
      setMessage('여직원 이메일을 입력하세요.')
      return
    }
    setMailTarget(claim.id)
    setMessage('')
    try {
      const res = await fetch(`/api/expense/travel-claims/${claim.id}/request`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ to: mailTo }),
      })
      const json = await res.json().catch(() => null) as ApiData<{ messageId?: string }> | null
      if (!res.ok) {
        setMessage(errorMessage(json, '메일 발송에 실패했습니다.'))
        return
      }
      setMessage(`${claim.claimNo} 출장비 청구 요청 메일을 발송했습니다.`)
      fetchClaims()
    } finally {
      setMailTarget('')
    }
  }

  async function deleteClaim(claim: TravelClaim) {
    const ok = window.confirm(`${claim.claimNo} 출장비 청구서를 삭제할까요? 연결된 카드내역은 다시 분류완료 상태로 돌아갑니다.`)
    if (!ok) return

    setDeleteTarget(claim.id)
    setMessage('')
    try {
      const res = await fetch(`/api/expense/travel-claims/${claim.id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      const json = await res.json().catch(() => null) as ApiErrorResponse | null
      if (!res.ok) {
        setMessage(errorMessage(json, '출장비 청구서를 삭제하지 못했습니다.'))
        return
      }
      setMessage(`${claim.claimNo} 출장비 청구서를 삭제했습니다.`)
      fetchClaims()
    } finally {
      setDeleteTarget('')
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{pageTitle}</h1>
          <p className="mt-1 text-sm text-gray-500">{pageDescription}</p>
        </div>
        <input type="month" className="form-input w-40" value={period} onChange={(e) => setPeriod(e.target.value)} />
      </div>

      {message && <div className="rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-700">{message}</div>}

      {mode !== 'list' && <section>
        <div className="rounded-md border border-gray-200 bg-white p-4">
          <h2 className="text-lg font-semibold">출장비 청구 작성</h2>
          <div className="mt-4 grid gap-3 md:grid-cols-3">
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">계약 선택</span>
              <select className="form-input" value={form.contractId} onChange={(e) => selectContract(e.target.value)}>
                <option value="">직접 입력</option>
                {contracts.map((contract) => (
                  <option key={contract.id} value={contract.id}>{contract.contractNo} · {contract.customer.name}</option>
                ))}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">거래처명</span>
              <input className="form-input" value={form.customerName} onChange={(e) => updateField('customerName', e.target.value)} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">출장지</span>
              <input className="form-input" value={form.destination} onChange={(e) => updateField('destination', e.target.value)} placeholder="대구" />
            </label>
            <label className="space-y-1 text-sm md:col-span-2">
              <span className="text-gray-600">업무내용</span>
              <input className="form-input" value={form.workDescription} onChange={(e) => updateField('workDescription', e.target.value)} placeholder="기말감사" />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">내역</span>
              <input className="form-input" value={form.detailDescription} onChange={(e) => updateField('detailDescription', e.target.value)} placeholder="지출결의서 내역" />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">업무기간 시작</span>
              <input type="date" className="form-input" value={form.workStartDate} onChange={(e) => updateField('workStartDate', e.target.value)} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">업무기간 종료</span>
              <input type="date" className="form-input" value={form.workEndDate} onChange={(e) => updateField('workEndDate', e.target.value)} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">청구일</span>
              <input type="date" className="form-input" value={form.claimDate} onChange={(e) => updateField('claimDate', e.target.value)} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">출장자성명</span>
              <input className="form-input" value={form.travelerNames} onChange={(e) => updateField('travelerNames', e.target.value)} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">담당회계사</span>
              <input className="form-input" value={form.accountantName} onChange={(e) => updateField('accountantName', e.target.value)} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">신청인</span>
              <input className="form-input" value={form.applicantLabel} onChange={(e) => updateField('applicantLabel', e.target.value)} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">직위</span>
              <select className="form-input" value={form.positionTitle} onChange={(e) => updateField('positionTitle', e.target.value)}>
                {domesticRates.map((rate) => <option key={rate.positionTitle} value={rate.positionTitle}>{rate.positionTitle}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">갑지 여부</span>
              <select className="form-input" value={form.areaType} onChange={(e) => updateField('areaType', e.target.value)}>
                <option value="GAPJI">갑지</option>
                <option value="EULJI">을지</option>
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">입증자료</span>
              <select className="form-input" value={form.evidenceSummary} onChange={(e) => updateField('evidenceSummary', e.target.value)}>
                {evidenceOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">총계약금액</span>
              <input type="number" className="form-input" value={form.contractAmount} onChange={(e) => updateField('contractAmount', e.target.value)} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">계약일</span>
              <input type="date" className="form-input" value={form.contractDate} onChange={(e) => updateField('contractDate', e.target.value)} />
            </label>
            <label className="space-y-1 text-sm">
              <span className="text-gray-600">소속부서</span>
              <input className="form-input" value={form.departmentLabel} onChange={(e) => updateField('departmentLabel', e.target.value)} />
            </label>
            <label className="space-y-1 text-sm md:col-span-3">
              <span className="text-gray-600">기타사항</span>
              <textarea className="form-input min-h-20" value={form.extraNotes} onChange={(e) => updateField('extraNotes', e.target.value)} />
            </label>
          </div>

          <div className="mt-5 rounded-md border border-gray-200">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
              <div>
                <h3 className="text-sm font-semibold text-gray-900">출장여비 청구서</h3>
                <p className="mt-1 text-xs text-gray-500">PDF의 출장여비 청구서에 들어갈 행을 일자별로 작성합니다.</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" onClick={rebuildTravelDays}>정액표 기준 행 생성</Button>
                <Button variant="outline" size="sm" onClick={addTravelDay}>행 추가</Button>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="data-table min-w-[1180px]">
                <thead>
                  <tr>
                    <th className="w-32">일자</th>
                    <th className="w-36">출발지/도착지</th>
                    <th className="w-28 text-right">항공·철도</th>
                    <th className="w-28 text-right">자동차/하이패스</th>
                    <th className="w-28 text-right">택시비</th>
                    <th className="w-28 text-right">숙박비</th>
                    <th className="w-28 text-right">식비</th>
                    <th className="w-28 text-right">일비</th>
                    <th className="w-28 text-right">합계</th>
                    <th className="w-20">처리</th>
                  </tr>
                </thead>
                <tbody>
                  {travelDays.length === 0 && (
                    <tr><td colSpan={10} className="py-8 text-center text-gray-400">정액표 기준 행 생성을 눌러 일자별 여비 행을 만드세요.</td></tr>
                  )}
                  {travelDays.map((day) => (
                    <tr key={day.id}>
                      <td>
                        <input type="date" className="form-input w-full text-xs" value={day.usedAt} onChange={(e) => updateTravelDay(day.id, { usedAt: e.target.value })} />
                      </td>
                      <td>
                        <input className="form-input w-full text-xs" value={day.routeLabel} onChange={(e) => updateTravelDay(day.id, { routeLabel: e.target.value })} placeholder="서울/대구" />
                      </td>
                      <td>
                        <input className="form-input w-full text-right text-xs" value={day.airRailAmount} onChange={(e) => updateTravelDay(day.id, { airRailAmount: e.target.value })} />
                      </td>
                      <td>
                        <input className="form-input w-full text-right text-xs" value={day.carAmount} onChange={(e) => updateTravelDay(day.id, { carAmount: e.target.value })} />
                      </td>
                      <td>
                        <input className="form-input w-full text-right text-xs" value={day.taxiAmount} onChange={(e) => updateTravelDay(day.id, { taxiAmount: e.target.value })} />
                      </td>
                      <td>
                        <input className="form-input w-full text-right text-xs" value={day.lodgingAmount} onChange={(e) => updateTravelDay(day.id, { lodgingAmount: e.target.value })} />
                      </td>
                      <td>
                        <input className="form-input w-full text-right text-xs" value={day.mealAmount} onChange={(e) => updateTravelDay(day.id, { mealAmount: e.target.value })} />
                      </td>
                      <td>
                        <input className="form-input w-full text-right text-xs" value={day.dailyAllowanceAmount} onChange={(e) => updateTravelDay(day.id, { dailyAllowanceAmount: e.target.value })} />
                      </td>
                      <td className="text-right font-mono text-xs">
                        {travelDayTotal(day).toLocaleString('ko-KR')}원
                      </td>
                      <td>
                        <Button variant="danger" size="sm" onClick={() => removeTravelDay(day.id)}>삭제</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between rounded-md bg-gray-50 px-4 py-3 text-sm">
            <div>
              정액 미리보기: 숙박비 {allowancePreview.lodging.toLocaleString('ko-KR')}원 · 식비 {allowancePreview.meal.toLocaleString('ko-KR')}원 · 일비 {allowancePreview.daily.toLocaleString('ko-KR')}원
            </div>
            <div className="font-semibold">예상 총액 {allowancePreview.total.toLocaleString('ko-KR')}원</div>
          </div>
          <div className="mt-4 flex justify-end">
            <Button loading={saving} onClick={createClaim}>출장비 청구서 생성</Button>
          </div>
        </div>
      </section>}

      {mode !== 'create' && <section className="rounded-md border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <h2 className="font-semibold">출장비 청구 목록</h2>
          <div className="flex items-center gap-2">
            <input type="email" className="form-input w-64" value={mailTo} onChange={(e) => setMailTo(e.target.value)} placeholder="여직원 이메일" />
          </div>
        </div>
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-40">청구번호</th>
              <th>출장 정보</th>
              <th className="w-24">상태</th>
              <th className="w-32 text-right">금액</th>
              <th className="w-28">작성자</th>
              <th className="w-52">처리</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="py-10 text-center text-gray-400">불러오는 중...</td></tr>}
            {!loading && claims.length === 0 && <tr><td colSpan={6} className="py-10 text-center text-gray-400">출장비 청구서가 없습니다.</td></tr>}
            {!loading && claims.map((claim) => (
              <tr key={claim.id} className="align-top">
                <td className="font-mono text-xs">{claim.claimNo}</td>
                <td>
                  <div className="font-medium">{claim.customerName} · {claim.destination}</div>
                  <div className="mt-1 text-xs text-gray-500">
                    {format(new Date(claim.workStartDate), 'yyyy.MM.dd')} ~ {format(new Date(claim.workEndDate), 'yyyy.MM.dd')} · {claim.travelerNames}
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {claim.items.map((item) => (
                      <span key={item.id} className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                        {item.description} {Number(item.claimAmount).toLocaleString('ko-KR')}원
                      </span>
                    ))}
                  </div>
                </td>
                <td><Badge variant={claim.status === 'REQUESTED' ? 'pending' : claim.status === 'APPROVED' ? 'approved' : 'draft'}>{statusLabel[claim.status] ?? claim.status}</Badge></td>
                <td className="text-right font-mono">{Number(claim.totalAmount).toLocaleString('ko-KR')}원</td>
                <td className="text-xs">{claim.applicant.name}</td>
                <td>
                  <div className="flex flex-wrap gap-2">
                    <Button size="sm" variant="outline" loading={pdfTarget === claim.id} onClick={() => generatePdf(claim.id)}>PDF 생성</Button>
                    <a
                      className="inline-flex items-center rounded-md border border-gray-300 px-3 py-1.5 text-xs text-gray-700 hover:bg-gray-50"
                      href={`/api/expense/travel-claims/${claim.id}/pdf`}
                    >
                      다운로드
                    </a>
                    <Button size="sm" variant="secondary" loading={mailTarget === claim.id} onClick={() => sendMail(claim)}>메일 발송</Button>
                    <Button size="sm" variant="danger" loading={deleteTarget === claim.id} onClick={() => deleteClaim(claim)}>삭제</Button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>}
    </div>
  )
}
