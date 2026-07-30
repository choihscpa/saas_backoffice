'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { format } from 'date-fns'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'

type Statement = {
  id: string
  period: string
  cardCompany: string
  cardOwnerType: string
  cardLast4: string | null
  approvalNo: string | null
  merchantBizNo: string | null
  usedAt: string
  merchantName: string
  amount: string
  supplyAmount: string | null
  taxAmount: string | null
  expenseCategory: string | null
  personalCategory: string | null
  expenseMemo: string | null
  isPersonalUse: boolean
  status: string
}

type StatementPatch = {
  amount?: number
  supplyAmount?: number | null
  taxAmount?: number | null
  expenseCategory?: string | null
  personalCategory?: string | null
  isPersonalUse?: boolean
  expenseMemo?: string | null
  memo?: string | null
}

type CategoryOption = {
  code: string
  label: string
  isActive: boolean
}

type CollectionTarget = {
  cardCompany: string
  cardOwnerType: string
  label: string
  batchCount: number
  rowCount: number
  amountTotal: number
  supplyAmountTotal: number
  taxAmountTotal: number
  lastCollectedAt: string | null
  collected: boolean
}

const STATUS_OPTIONS = [
  ['', '전체'],
  ['UNCLASSIFIED', '미분류'],
  ['CLASSIFIED', '분류완료'],
  ['PERSONAL_EXCLUDED', '개인사용'],
  ['VOUCHERED', '결의서반영'],
]

const STATUS_LABEL: Record<string, string> = {
  UNCLASSIFIED: '미분류',
  CLASSIFIED: '분류완료',
  PERSONAL_EXCLUDED: '개인사용',
  VOUCHERED: '결의서반영',
}

const CARD_COMPANY_OPTIONS = [
  ['', '카드사 전체'],
  ['SHINHAN', '신한'],
  ['HYUNDAI', '현대'],
  ['BC', 'BC'],
]

const CARD_OWNER_TYPE_OPTIONS = [
  ['', '유형 전체'],
  ['CORPORATE', '법인'],
  ['PERSONAL', '개인'],
]

const CARD_COMPANY_LABEL: Record<string, string> = {
  SHINHAN: '신한',
  HYUNDAI: '현대',
  BC: 'BC',
}

const CARD_OWNER_TYPE_LABEL: Record<string, string> = {
  CORPORATE: '법인',
  PERSONAL: '개인',
}

const DEFAULT_CATEGORY_OPTIONS: Array<[string, string]> = [
  ['MEAL', '식대'],
  ['TRANSPORT', '교통비'],
  ['ENTERTAINMENT', '접대비'],
  ['SUPPLIES', '소모품비'],
  ['TRAVEL', '출장비'],
  ['WELFARE', '복리후생비'],
  ['COMMUNICATION', '통신비'],
  ['EDUCATION', '교육훈련비'],
  ['VEHICLE_MAINTENANCE', '차량유지비'],
  ['COMMISSION', '지급수수료'],
  ['OTHER', '기타'],
]

const HOUSEHOLD_CATEGORY_OPTIONS = [
  ['GROCERY', '장보기'],
  ['DINING', '외식'],
  ['CAFE_SNACK', '카페/간식'],
  ['TRANSPORT', '교통'],
  ['FUEL_CAR', '주유/차량'],
  ['SHOPPING', '쇼핑'],
  ['MEDICAL', '의료/건강'],
  ['EDUCATION', '교육'],
  ['COMMUNICATION_SUBSCRIPTION', '통신/구독'],
  ['CULTURE_LEISURE', '문화/여가'],
  ['HOUSING', '주거/관리비'],
  ['INSURANCE_FINANCE', '보험/금융'],
  ['FAMILY_EVENT_GIFT', '경조사/선물'],
  ['CHILDCARE', '육아'],
  ['OTHER', '기타'],
]

const HOUSEHOLD_CATEGORY_LABEL = Object.fromEntries(HOUSEHOLD_CATEGORY_OPTIONS) as Record<string, string>

function currentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function formatDateTime(value: string | null) {
  if (!value) return '-'
  return new Intl.DateTimeFormat('ko-KR', {
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value))
}

function formatCurrencyInput(value: string) {
  const digits = value.replace(/[^\d]/g, '')
  return digits ? Number(digits).toLocaleString('ko-KR') : ''
}

function parseCurrencyInput(value: string) {
  return Number(value.replace(/,/g, '')) || 0
}

type ExpenseStatementsClientProps = {
  mode?: 'expense' | 'personal'
  userRole?: string
}

export function ExpenseStatementsClient({ mode = 'expense', userRole = 'MEMBER' }: ExpenseStatementsClientProps) {
  const isPersonalMode = mode === 'personal'
  const isManager = userRole === 'MANAGER' || userRole === 'ADMIN'
  const searchParams = useSearchParams()
  const [period, setPeriod] = useState(() => searchParams.get('period') ?? currentMonth())
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') ?? (isPersonalMode ? 'PERSONAL_EXCLUDED' : ''))
  const [cardCompanyFilter, setCardCompanyFilter] = useState(() => searchParams.get('cardCompany') ?? '')
  const [cardOwnerTypeFilter, setCardOwnerTypeFilter] = useState(() => searchParams.get('cardOwnerType') ?? '')
  const [categoryFilter, setCategoryFilter] = useState(() => searchParams.get('expenseCategory') ?? '')
  const [personalCategoryFilter, setPersonalCategoryFilter] = useState(() => searchParams.get('personalCategory') ?? '')
  const [cardLast4Filter, setCardLast4Filter] = useState(() => searchParams.get('cardLast4') ?? '')
  const [userIdFilter, setUserIdFilter] = useState('')
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [statements, setStatements] = useState<Statement[]>([])
  const [collectionTargets, setCollectionTargets] = useState<CollectionTarget[]>([])
  const [categoryOptions, setCategoryOptions] = useState<CategoryOption[]>([])
  const [loading, setLoading] = useState(true)
  const [uploading, setUploading] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [amountEditTarget, setAmountEditTarget] = useState<Statement | null>(null)
  const [amountEditForm, setAmountEditForm] = useState({
    amount: '',
    supplyAmount: '',
    taxAmount: '',
  })
  const [amountSaving, setAmountSaving] = useState(false)
  const [uploadMessage, setUploadMessage] = useState('')
  const [uploadForm, setUploadForm] = useState({
    cardCompany: 'SHINHAN',
    cardOwnerType: 'CORPORATE',
    file: null as File | null,
  })
  const [form, setForm] = useState({
    cardCompany: 'SHINHAN',
    cardOwnerType: 'CORPORATE',
    usedAt: format(new Date(), 'yyyy-MM-dd'),
    approvalNo: '',
    merchantName: '',
    merchantBizNo: '',
    amount: '',
    supplyAmount: '',
    taxAmount: '',
    expenseCategory: '',
    personalCategory: 'OTHER',
  })

  const allCategoryOptions = categoryOptions.length > 0
    ? categoryOptions.map((category) => [category.code, category.label] as [string, string])
    : DEFAULT_CATEGORY_OPTIONS
  const activeCategoryOptions = categoryOptions.length > 0
    ? categoryOptions.filter((category) => category.isActive).map((category) => [category.code, category.label] as [string, string])
    : DEFAULT_CATEGORY_OPTIONS
  const categoryLabel = Object.fromEntries(allCategoryOptions) as Record<string, string>

  const fetchStatements = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ period })
      if (statusFilter) params.set('status', statusFilter)
      if (cardCompanyFilter) params.set('cardCompany', cardCompanyFilter)
      if (cardOwnerTypeFilter) params.set('cardOwnerType', cardOwnerTypeFilter)
      if (categoryFilter) params.set('expenseCategory', categoryFilter)
      if (personalCategoryFilter) params.set('personalCategory', personalCategoryFilter)
      if (cardLast4Filter.trim()) params.set('cardLast4', cardLast4Filter.trim())
      if (userIdFilter) params.set('userId', userIdFilter)
      const res = await fetch(`/api/expense/card-statements?${params.toString()}`, { credentials: 'same-origin' })
      const json = await res.json()
      setStatements(json.data ?? [])
    } finally {
      setLoading(false)
    }
  }, [period, statusFilter, cardCompanyFilter, cardOwnerTypeFilter, categoryFilter, personalCategoryFilter, cardLast4Filter, userIdFilter])

  useEffect(() => { fetchStatements() }, [fetchStatements])

  useEffect(() => {
    if (!isManager) return
    fetch('/api/admin/users?page=1')
      .then((r) => r.json())
      .then((j) => setUsers((j.data ?? []).map((u: { id: string; name: string }) => ({ id: u.id, name: u.name }))))
      .catch(() => undefined)
  }, [isManager])

  const fetchCollectionTargets = useCallback(async () => {
    const res = await fetch(`/api/expense/monthly?period=${period}`, { credentials: 'same-origin' })
    const json = await res.json().catch(() => ({}))
    setCollectionTargets(json.data?.collectionTargets ?? [])
  }, [period])

  useEffect(() => { fetchCollectionTargets() }, [fetchCollectionTargets])

  useEffect(() => {
    async function fetchCategories() {
      const res = await fetch('/api/expense/categories?activeOnly=false', { credentials: 'same-origin' })
      const json = await res.json().catch(() => ({}))
      setCategoryOptions(json.data ?? [])
    }
    fetchCategories()
  }, [])

  function rowCategoryOptions(currentCategory: string | null) {
    if (!currentCategory || activeCategoryOptions.some(([value]) => value === currentCategory)) {
      return activeCategoryOptions
    }
    return [[currentCategory, categoryLabel[currentCategory] ?? currentCategory] as [string, string], ...activeCategoryOptions]
  }

  async function createStatement() {
    const amount = Number(form.amount.replace(/,/g, ''))
    if (!form.merchantName || amount <= 0) return
    await fetch('/api/expense/card-statements', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({
        period,
        cardCompany: form.cardCompany,
        cardOwnerType: form.cardOwnerType,
        usedAt: form.usedAt,
        approvalNo: form.approvalNo || undefined,
        merchantName: form.merchantName,
        merchantBizNo: form.merchantBizNo || undefined,
        amount,
        supplyAmount: form.supplyAmount ? Number(form.supplyAmount.replace(/,/g, '')) : undefined,
        taxAmount: form.taxAmount ? Number(form.taxAmount.replace(/,/g, '')) : undefined,
        expenseCategory: isPersonalMode ? undefined : form.expenseCategory || undefined,
        personalCategory: isPersonalMode ? form.personalCategory : undefined,
        isPersonalUse: isPersonalMode,
      }),
    })
    setForm((prev) => ({ ...prev, approvalNo: '', merchantName: '', merchantBizNo: '', amount: '', supplyAmount: '', taxAmount: '' }))
    fetchStatements()
    fetchCollectionTargets()
  }

  async function patchStatement(id: string, patch: StatementPatch) {
    const res = await fetch(`/api/expense/card-statements/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify(patch),
    })
    const json = await res.json().catch(() => null) as { data?: Statement; error?: string } | null
    if (!res.ok) {
      setUploadMessage(json?.error ?? '카드내역 저장에 실패했습니다.')
      return false
    }
    const updated = json?.data
    if (!updated) return false
    setStatements((prev) => prev.map((row) => (row.id === id ? updated : row)))
    fetchCollectionTargets()
    return true
  }

  function openAmountEdit(row: Statement) {
    setAmountEditTarget(row)
    setAmountEditForm({
      amount: Number(row.amount).toLocaleString('ko-KR'),
      supplyAmount: row.supplyAmount ? Number(row.supplyAmount).toLocaleString('ko-KR') : '',
      taxAmount: row.taxAmount ? Number(row.taxAmount).toLocaleString('ko-KR') : '',
    })
  }

  async function saveAmountEdit() {
    if (!amountEditTarget) return
    const amount = parseCurrencyInput(amountEditForm.amount)
    if (amount <= 0) {
      setUploadMessage('금액은 0보다 커야 합니다.')
      return
    }
    setAmountSaving(true)
    try {
      const ok = await patchStatement(amountEditTarget.id, {
        amount,
        supplyAmount: amountEditForm.supplyAmount ? parseCurrencyInput(amountEditForm.supplyAmount) : null,
        taxAmount: amountEditForm.taxAmount ? parseCurrencyInput(amountEditForm.taxAmount) : null,
      })
      if (ok) {
        setUploadMessage('카드내역 금액이 수정되었습니다.')
        setAmountEditTarget(null)
      }
    } finally {
      setAmountSaving(false)
    }
  }

  async function deleteStatement(row: Statement) {
    if (row.status === 'VOUCHERED') {
      setUploadMessage('지출결의서에 반영된 카드내역은 삭제할 수 없습니다.')
      return
    }
    const ok = window.confirm(`${row.merchantName} ${Number(row.amount).toLocaleString('ko-KR')}원 내역을 삭제할까요?`)
    if (!ok) return

    setDeleting(true)
    try {
      const res = await fetch(`/api/expense/card-statements/${row.id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setUploadMessage(json.error ?? '삭제에 실패했습니다.')
        return
      }
      setUploadMessage('카드내역을 삭제했습니다.')
      fetchStatements()
      fetchCollectionTargets()
    } finally {
      setDeleting(false)
    }
  }

  async function deletePeriodStatements() {
    const deletableCount = statements.filter((row) => row.status !== 'VOUCHERED').length
    if (deletableCount === 0) {
      setUploadMessage('삭제할 수 있는 카드내역이 없습니다.')
      return
    }
    const ok = window.confirm(`${deleteScopeLabel()}의 지출결의서 미반영 카드내역 ${deletableCount.toLocaleString('ko-KR')}건을 삭제할까요?`)
    if (!ok) return

    setDeleting(true)
    try {
      const params = new URLSearchParams({ period })
      if (statusFilter && statusFilter !== 'VOUCHERED') params.set('status', statusFilter)
      if (cardCompanyFilter) params.set('cardCompany', cardCompanyFilter)
      if (cardOwnerTypeFilter) params.set('cardOwnerType', cardOwnerTypeFilter)
      if (categoryFilter) params.set('expenseCategory', categoryFilter)
      if (personalCategoryFilter) params.set('personalCategory', personalCategoryFilter)
      if (cardLast4Filter.trim()) params.set('cardLast4', cardLast4Filter.trim())
      const res = await fetch(`/api/expense/card-statements?${params.toString()}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setUploadMessage(json.error ?? '삭제에 실패했습니다.')
        return
      }
      const deletedCount = Number(json.data?.deletedCount ?? 0)
      setUploadMessage(`${deletedCount.toLocaleString('ko-KR')}건을 삭제했습니다.`)
      fetchStatements()
      fetchCollectionTargets()
    } finally {
      setDeleting(false)
    }
  }

  function deleteScopeLabel() {
    const parts = [
      `${period} 기간`,
      cardCompanyFilter ? CARD_COMPANY_LABEL[cardCompanyFilter] : '',
      cardOwnerTypeFilter ? CARD_OWNER_TYPE_LABEL[cardOwnerTypeFilter] : '',
      categoryFilter ? categoryLabel[categoryFilter] : '',
      personalCategoryFilter ? HOUSEHOLD_CATEGORY_LABEL[personalCategoryFilter] : '',
      cardLast4Filter.trim() ? `끝 ${cardLast4Filter.trim()}` : '',
      statusFilter ? STATUS_LABEL[statusFilter] : '',
    ].filter(Boolean)
    return parts.join(' · ')
  }

  function resetFilters() {
    setStatusFilter(isPersonalMode ? 'PERSONAL_EXCLUDED' : '')
    setCardCompanyFilter('')
    setCardOwnerTypeFilter('')
    setCategoryFilter('')
    setPersonalCategoryFilter('')
    setCardLast4Filter('')
  }

  function selectCollectionTarget(target: CollectionTarget) {
    setCardCompanyFilter(target.cardCompany)
    setCardOwnerTypeFilter(target.cardOwnerType)
    setStatusFilter(isPersonalMode ? 'PERSONAL_EXCLUDED' : '')
    setCategoryFilter('')
    setPersonalCategoryFilter('')
    setCardLast4Filter('')
  }

  const activeFilters = [
    statusFilter && `상태: ${STATUS_LABEL[statusFilter] ?? statusFilter}`,
    cardCompanyFilter && `카드사: ${CARD_COMPANY_LABEL[cardCompanyFilter] ?? cardCompanyFilter}`,
    cardOwnerTypeFilter && `유형: ${CARD_OWNER_TYPE_LABEL[cardOwnerTypeFilter] ?? cardOwnerTypeFilter}`,
    categoryFilter && `분류: ${categoryLabel[categoryFilter] ?? categoryFilter}`,
    personalCategoryFilter && `가계부: ${HOUSEHOLD_CATEGORY_LABEL[personalCategoryFilter] ?? personalCategoryFilter}`,
    cardLast4Filter.trim() && `끝번호: ${cardLast4Filter.trim()}`,
  ].filter((label): label is string => Boolean(label))

  async function reclassifyPeriodStatements() {
    const targetCount = statements.filter((row) => row.status !== 'VOUCHERED' && !row.isPersonalUse).length
    if (targetCount === 0) {
      setUploadMessage('자동분류를 다시 적용할 카드내역이 없습니다.')
      return
    }
    const ok = window.confirm(`${period} 기간의 미결의 카드내역 ${targetCount.toLocaleString('ko-KR')}건에 자동분류 규칙을 다시 적용할까요? 기존 분류가 바뀔 수 있습니다.`)
    if (!ok) return

    setLoading(true)
    setUploadMessage('')
    try {
      const res = await fetch('/api/expense/card-statements/reclassify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ period }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setUploadMessage(json.error ?? '자동분류 재적용에 실패했습니다.')
        return
      }
      const changedCount = Number(json.data?.changedCount ?? 0)
      const classifiedCount = Number(json.data?.classifiedCount ?? 0)
      const unclassifiedCount = Number(json.data?.unclassifiedCount ?? 0)
      setUploadMessage(`자동분류 재적용 완료: ${changedCount.toLocaleString('ko-KR')}건 변경, ${classifiedCount.toLocaleString('ko-KR')}건 분류, ${unclassifiedCount.toLocaleString('ko-KR')}건 미분류`)
      fetchStatements()
    } finally {
      setLoading(false)
    }
  }

  async function uploadStatements() {
    if (!uploadForm.file) {
      setUploadMessage('업로드할 파일을 선택하세요.')
      return
    }

    const payload = new FormData()
    payload.append('period', period)
    payload.append('cardCompany', uploadForm.cardCompany)
    payload.append('cardOwnerType', uploadForm.cardOwnerType)
    payload.append('file', uploadForm.file)

    setUploading(true)
    setUploadMessage('')
    try {
      const res = await fetch('/api/expense/card-statements/upload', {
        method: 'POST',
        credentials: 'same-origin',
        body: payload,
      })
      const json = await res.json()
      if (!res.ok) {
        const details = Array.isArray(json.details) && json.details.length > 0
          ? ` (${json.details.slice(0, 3).join(', ')})`
          : ''
        setUploadMessage(`${json.error ?? '업로드에 실패했습니다'}${details}`)
        return
      }
      const importedRows = Number(json.data?.importedRows ?? 0)
      const skippedRows = Number(json.data?.skippedRows ?? 0)
      setUploadMessage(`업로드 완료: ${importedRows.toLocaleString('ko-KR')}건 반영, ${skippedRows.toLocaleString('ko-KR')}건 중복 제외`)
      setUploadForm((prev) => ({ ...prev, file: null }))
      fetchStatements()
      fetchCollectionTargets()
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">{isPersonalMode ? '개인사용분' : '카드내역 집계'}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {isPersonalMode
              ? '경비청구에서 제외할 개인사용 내역을 가계부 구분으로 별도 분류합니다.'
              : '법인·개인 카드 사용내역을 집계하고, 경비분류 또는 개인사용분을 확인합니다.'}
          </p>
        </div>
      </div>

      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">월별 수집 현황</h2>
            <p className="mt-1 text-xs text-gray-500">카드사별 업로드 여부와 최근 수집 시각을 확인합니다.</p>
          </div>
          <input type="month" className="form-input w-40" value={period} onChange={(event) => setPeriod(event.target.value)} />
        </div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-4">
          {collectionTargets.map((target) => (
            <div key={`${target.cardCompany}:${target.cardOwnerType}`} className="rounded-md border border-gray-200 p-3">
              <div className="flex items-center justify-between gap-2">
                <div className="text-sm font-medium text-gray-900">{target.label}</div>
                <Badge variant={target.collected ? 'approved' : 'pending'}>
                  {target.collected ? '수집완료' : '대기'}
                </Badge>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs text-gray-500">
                <div>
                  <div>내역</div>
                  <div className="mt-1 font-mono text-gray-900">{target.rowCount}건</div>
                </div>
                <div>
                  <div>최근 수집</div>
                  <div className="mt-1 text-gray-900">{formatDateTime(target.lastCollectedAt)}</div>
                </div>
                <div>
                  <div>금액</div>
                  <div className="mt-1 font-mono text-gray-900">{target.amountTotal.toLocaleString('ko-KR')}원</div>
                  <div className="mt-0.5 font-mono text-[10px] text-gray-400">
                    공급가 {target.supplyAmountTotal.toLocaleString('ko-KR')}원
                  </div>
                </div>
                <div>
                  <div>부가세</div>
                  <div className="mt-1 font-mono text-gray-900">{target.taxAmountTotal.toLocaleString('ko-KR')}원</div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2">
                <Button variant="outline" size="sm" onClick={() => selectCollectionTarget(target)}>
                  필터 적용
                </Button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="mb-3">
          <h2 className="text-sm font-semibold text-gray-900">수기 입력</h2>
        </div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-10">
          <select className="form-input" value={form.cardCompany} onChange={(e) => setForm((p) => ({ ...p, cardCompany: e.target.value }))}>
            <option value="SHINHAN">신한</option>
            <option value="HYUNDAI">현대</option>
            <option value="BC">BC</option>
          </select>
          <select className="form-input" value={form.cardOwnerType} onChange={(e) => setForm((p) => ({ ...p, cardOwnerType: e.target.value }))}>
            <option value="CORPORATE">법인</option>
            <option value="PERSONAL">개인</option>
          </select>
          <input type="date" className="form-input" value={form.usedAt} onChange={(e) => setForm((p) => ({ ...p, usedAt: e.target.value }))} />
          <input className="form-input" placeholder="승인번호" value={form.approvalNo} onChange={(e) => setForm((p) => ({ ...p, approvalNo: e.target.value }))} />
          <input className="form-input md:col-span-2" placeholder="사용처" value={form.merchantName} onChange={(e) => setForm((p) => ({ ...p, merchantName: e.target.value }))} />
          <input className="form-input" placeholder="사업자번호" value={form.merchantBizNo} onChange={(e) => setForm((p) => ({ ...p, merchantBizNo: e.target.value }))} />
          <input className="form-input" placeholder="금액" value={form.amount} onChange={(e) => setForm((p) => ({ ...p, amount: e.target.value }))} />
          <select
            className="form-input"
            value={isPersonalMode ? form.personalCategory : form.expenseCategory}
            onChange={(e) => setForm((p) => isPersonalMode ? { ...p, personalCategory: e.target.value } : { ...p, expenseCategory: e.target.value })}
          >
            {isPersonalMode ? (
              HOUSEHOLD_CATEGORY_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)
            ) : (
              <>
                <option value="">미분류</option>
                {activeCategoryOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </>
            )}
          </select>
          <Button variant="primary" onClick={createStatement}>추가</Button>
        </div>
      </div>

      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">카드 사용내역 업로드</h2>
            <p className="mt-1 text-xs text-gray-500">지원 컬럼: 카드번호, 승인번호, 승인일자, 승인시간, 승인금액, 공급가액, 부가세, 가맹점명</p>
          </div>
          <span className="text-xs text-gray-500">CSV · XLSX · XLS</span>
        </div>
        <div className="grid grid-cols-12 gap-2">
          <select className="form-input col-span-2" value={uploadForm.cardCompany} onChange={(e) => setUploadForm((p) => ({ ...p, cardCompany: e.target.value }))}>
            <option value="SHINHAN">신한</option>
            <option value="HYUNDAI">현대</option>
            <option value="BC">BC</option>
          </select>
          <select className="form-input col-span-2" value={uploadForm.cardOwnerType} onChange={(e) => setUploadForm((p) => ({ ...p, cardOwnerType: e.target.value }))}>
            <option value="CORPORATE">법인</option>
            <option value="PERSONAL">개인</option>
          </select>
          <input
            type="file"
            accept=".csv,.xlsx,.xls"
            className="form-input col-span-6"
            onChange={(e) => setUploadForm((p) => ({ ...p, file: e.target.files?.[0] ?? null }))}
          />
          <Button variant="primary" onClick={uploadStatements} disabled={uploading}>
            {uploading ? '업로드 중...' : '업로드'}
          </Button>
        </div>
        {uploadMessage && <div className="mt-3 rounded-md bg-gray-50 px-3 py-2 text-sm text-gray-700">{uploadMessage}</div>}
      </div>

      <div className="border border-gray-200 bg-white">
        <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-gray-900">카드내역 필터</h2>
            <p className="mt-1 text-xs text-gray-500">
              {loading ? '조회 중' : `${statements.length.toLocaleString('ko-KR')}건 표시`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={resetFilters} disabled={activeFilters.length === 0}>
              필터 초기화
            </Button>
            {!isPersonalMode && (
              <Button variant="outline" onClick={reclassifyPeriodStatements} disabled={loading || statements.length === 0}>
                자동분류 재적용
              </Button>
            )}
            <Button variant="outline" onClick={deletePeriodStatements} disabled={deleting || statements.length === 0 || statusFilter === 'VOUCHERED'}>
              필터 내역 삭제
            </Button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-3 px-4 py-3 md:grid-cols-7">
          <label className="text-xs font-medium text-gray-500">
            기간
            <input type="month" className="form-input mt-1 w-full" value={period} onChange={(e) => setPeriod(e.target.value)} />
          </label>
          <label className="text-xs font-medium text-gray-500">
            상태
            <select className="form-input mt-1 w-full" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              {STATUS_OPTIONS.map(([value, label]) => <option key={value || 'ALL'} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-gray-500">
            카드사
            <select className="form-input mt-1 w-full" value={cardCompanyFilter} onChange={(e) => setCardCompanyFilter(e.target.value)}>
              {CARD_COMPANY_OPTIONS.map(([value, label]) => <option key={value || 'ALL'} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-gray-500">
            카드유형
            <select className="form-input mt-1 w-full" value={cardOwnerTypeFilter} onChange={(e) => setCardOwnerTypeFilter(e.target.value)}>
              {CARD_OWNER_TYPE_OPTIONS.map(([value, label]) => <option key={value || 'ALL'} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-gray-500">
            경비분류
            <select className="form-input mt-1 w-full" value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option value="">경비 전체</option>
              {allCategoryOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-gray-500">
            가계부구분
            <select className="form-input mt-1 w-full" value={personalCategoryFilter} onChange={(e) => setPersonalCategoryFilter(e.target.value)}>
              <option value="">가계부 전체</option>
              {HOUSEHOLD_CATEGORY_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label className="text-xs font-medium text-gray-500">
            카드 끝번호
            <input
              className="form-input mt-1 w-full"
              placeholder="예: 9585"
              value={cardLast4Filter}
              onChange={(e) => setCardLast4Filter(e.target.value)}
            />
          </label>
          {isManager && users.length > 0 && (
            <label className="text-xs font-medium text-gray-500">
              작성자
              <select
                className="form-input mt-1 w-full"
                value={userIdFilter}
                onChange={(e) => setUserIdFilter(e.target.value)}
              >
                <option value="">전체</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>{u.name}</option>
                ))}
              </select>
            </label>
          )}
        </div>
        {activeFilters.length > 0 && (
          <div className="flex flex-wrap gap-2 border-t border-gray-100 px-4 py-3">
            {activeFilters.map((label) => (
              <span key={label} className="rounded bg-gray-100 px-2 py-1 text-xs font-medium text-gray-700">
                {label}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="overflow-x-auto rounded-md border border-gray-200 bg-white">
        <table className="data-table min-w-[1320px]">
          <thead>
            <tr>
              <th className="w-24">사용일</th>
              <th className="w-28">카드</th>
              <th className="w-24">승인번호</th>
              <th>사용처</th>
              <th className="w-36">사업자번호</th>
              <th className="w-32 text-right">금액</th>
              <th className="w-32 text-right">공급가/부가세</th>
              <th className="w-40">분류</th>
              <th className="w-64">적요</th>
              <th className="w-24">상태</th>
              <th className="w-44">처리</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={11} className="py-10 text-center text-gray-400">불러오는 중...</td></tr>}
            {!loading && statements.length === 0 && <tr><td colSpan={11} className="py-10 text-center text-gray-400">카드내역이 없습니다.</td></tr>}
            {!loading && statements.map((row) => (
              <tr key={row.id}>
                <td className="text-xs">{format(new Date(row.usedAt), 'yyyy.MM.dd')}</td>
                <td className="text-xs">
                  <div>{row.cardCompany} · {row.cardOwnerType === 'CORPORATE' ? '법인' : '개인'}</div>
                  {row.cardLast4 && <div className="text-gray-400">끝 {row.cardLast4}</div>}
                </td>
                <td className="font-mono text-xs">{row.approvalNo ?? '-'}</td>
                <td>
                  <div>{row.merchantName}</div>
                  {row.merchantBizNo && <div className="mt-1 text-xs text-gray-400">사업자번호 {row.merchantBizNo}</div>}
                </td>
                <td className="font-mono text-xs">{row.merchantBizNo ?? '-'}</td>
                <td className="text-right font-mono">{Number(row.amount).toLocaleString('ko-KR')}원</td>
                <td className="text-right font-mono text-xs">
                  <div>{row.supplyAmount ? Number(row.supplyAmount).toLocaleString('ko-KR') : '-'}원</div>
                  <div className="text-gray-400">{row.taxAmount ? Number(row.taxAmount).toLocaleString('ko-KR') : '-'}원</div>
                  {(!row.supplyAmount || !row.taxAmount) && (
                    <div className="mt-1 text-[10px] text-amber-600">보정 필요</div>
                  )}
                  <button
                    type="button"
                    className="mt-1 text-[11px] font-medium text-blue-600 hover:underline disabled:text-gray-300 disabled:no-underline"
                    onClick={() => openAmountEdit(row)}
                    disabled={row.status === 'VOUCHERED'}
                  >
                    수정
                  </button>
                </td>
                <td>
                  {row.isPersonalUse || row.status === 'PERSONAL_EXCLUDED' ? (
                    <select
                      className="form-input w-full text-xs"
                      value={row.personalCategory ?? 'OTHER'}
                      disabled={row.status === 'VOUCHERED'}
                      onChange={(e) => patchStatement(row.id, { personalCategory: e.target.value, isPersonalUse: true, expenseCategory: null })}
                    >
                      {HOUSEHOLD_CATEGORY_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  ) : (
                    <select
                      className="form-input w-full text-xs"
                      value={row.expenseCategory ?? ''}
                      disabled={row.status === 'VOUCHERED'}
                      onChange={(e) => patchStatement(row.id, { expenseCategory: e.target.value || null, isPersonalUse: false, personalCategory: null })}
                    >
                      <option value="">미분류</option>
                      {rowCategoryOptions(row.expenseCategory).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                    </select>
                  )}
                </td>
                <td>
                  {row.expenseCategory === 'ENTERTAINMENT' || row.expenseCategory === 'MEAL' ? (
                    <input
                      className="form-input w-full text-xs"
                      placeholder={row.expenseCategory === 'ENTERTAINMENT' ? '거래처/접대대상' : '식사 인원/참석자'}
                      defaultValue={row.expenseMemo ?? ''}
                      disabled={row.status === 'VOUCHERED'}
                      onBlur={(e) => patchStatement(row.id, { expenseMemo: e.target.value || null })}
                    />
                  ) : (
                    <input
                      className="form-input w-full text-xs"
                      placeholder="적요"
                      defaultValue={row.expenseMemo ?? ''}
                      disabled={row.status === 'VOUCHERED'}
                      onBlur={(e) => patchStatement(row.id, { expenseMemo: e.target.value || null })}
                    />
                  )}
                </td>
                <td><Badge variant={row.status === 'PERSONAL_EXCLUDED' ? 'closed' : row.status === 'UNCLASSIFIED' ? 'pending' : 'approved'}>{STATUS_LABEL[row.status] ?? row.status}</Badge></td>
                <td className="space-x-1">
                  <Button variant="outline" size="sm" onClick={() => openAmountEdit(row)} disabled={row.status === 'VOUCHERED'}>
                    금액수정
                  </Button>
                  {row.isPersonalUse || row.status === 'PERSONAL_EXCLUDED' ? (
                    <Button variant="outline" size="sm" onClick={() => patchStatement(row.id, { isPersonalUse: false, personalCategory: null, expenseCategory: null })}>
                      청구대상
                    </Button>
                  ) : (
                    <Button variant="outline" size="sm" onClick={() => patchStatement(row.id, { isPersonalUse: true, expenseCategory: null })}>
                      개인사용
                    </Button>
                  )}
                  <Button variant="danger" size="sm" onClick={() => deleteStatement(row)} disabled={deleting || row.status === 'VOUCHERED'}>
                    삭제
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Modal
        open={!!amountEditTarget}
        title="카드내역 금액 수정"
        onClose={() => setAmountEditTarget(null)}
        size="md"
      >
        {amountEditTarget && (
          <div className="space-y-4">
            <div className="rounded-md bg-gray-50 p-3 text-sm">
              <div className="font-semibold">{amountEditTarget.merchantName}</div>
              <div className="mt-1 text-xs text-gray-500">
                {format(new Date(amountEditTarget.usedAt), 'yyyy.MM.dd')} · 승인번호 {amountEditTarget.approvalNo ?? '-'}
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3">
              <label className="text-sm font-medium text-gray-700">
                승인금액
                <input
                  className="form-input mt-1"
                  inputMode="numeric"
                  value={amountEditForm.amount}
                  onChange={(e) => setAmountEditForm((prev) => ({ ...prev, amount: formatCurrencyInput(e.target.value) }))}
                />
              </label>
              <label className="text-sm font-medium text-gray-700">
                공급가액
                <input
                  className="form-input mt-1"
                  inputMode="numeric"
                  placeholder="원천데이터에 없으면 입력"
                  value={amountEditForm.supplyAmount}
                  onChange={(e) => setAmountEditForm((prev) => ({ ...prev, supplyAmount: formatCurrencyInput(e.target.value) }))}
                />
              </label>
              <label className="text-sm font-medium text-gray-700">
                부가세
                <input
                  className="form-input mt-1"
                  inputMode="numeric"
                  placeholder="원천데이터에 없으면 입력"
                  value={amountEditForm.taxAmount}
                  onChange={(e) => setAmountEditForm((prev) => ({ ...prev, taxAmount: formatCurrencyInput(e.target.value) }))}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setAmountEditTarget(null)}>취소</Button>
              <Button variant="primary" loading={amountSaving} onClick={saveAmountEdit}>저장</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
