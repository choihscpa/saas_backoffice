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

type Schedule = {
  id: string
  note: string | null
  billingDate: string
  amount: string
  status: 'SCHEDULED' | 'INVOICED' | 'PARTIALLY_PAID' | 'PAID' | 'OVERDUE' | 'CANCELLED'
  invoiceNo: string | null
  invoiceSentAt: string | null
  taxInvoiceNo: string | null
  taxInvoiceRequestedAt: string | null
  paidAmount: string | null
  paidAt: string | null
  fiscalPeriod: { id: string; code: string; name: string } | null
  contract: {
    id: string
    contractNo: string
    contractType: string
    billingCycle: string
    startDate: string
    customer: { id: string; name: string; contactEmail: string; contactName: string }
  }
}

type ViewMode = 'date' | 'month' | 'customer'

type BillingDisplayRow =
  | { type: 'customer'; key: string; customerName: string; count: number; amount: number }
  | { type: 'month'; key: string; monthLabel: string; count: number; amount: number }
  | { type: 'schedule'; key: string; schedule: Schedule }

type Meta = { total: number; page: number; totalPages: number }

type FiscalPeriod = {
  id: string
  code: string
  name: string
  isDefault: boolean
}

type RequestRecipient = {
  id: string
  name: string
  email: string
  department: { name: string } | null
}

type ContractItem = {
  id: string
  contractNo: string
  contractType?: string
  startDate: string
  endDate?: string
  templateData?: Record<string, string> | null
  customer: { name: string }
}

type DateRuleType = 'contract_date' | 'contract_date_plus_days' | 'specific'

type Milestone = {
  note: string
  amount: string
  dateRuleType: DateRuleType
  plusDays: string
  specificDate: string
}

const STATUS_LABEL: Record<string, string> = {
  SCHEDULED: '청구 예정',
  INVOICED: '청구서 발행',
  PARTIALLY_PAID: '부분 수금',
  PAID: '수금 완료',
  OVERDUE: '연체',
  CANCELLED: '취소',
}
const STATUS_VARIANT: Record<string, 'pending' | 'approved' | 'rejected' | 'default'> = {
  SCHEDULED: 'pending',
  INVOICED: 'default',
  PARTIALLY_PAID: 'pending',
  PAID: 'approved',
  OVERDUE: 'rejected',
  CANCELLED: 'default',
}
function buildMilestonesFromContract(contract: ContractItem): Milestone[] {
  if (contract.contractType !== 'SERVICE' || !contract.templateData) return []

  const templateData = contract.templateData
  const milestones: Milestone[] = []
  const startDate = contract.startDate.slice(0, 10)
  const endDate = contract.endDate?.slice(0, 10) ?? startDate

  const depositAmount = templateData['착수금_금액']
  const depositDate = templateData['착수금_지급일']
  if (depositAmount || depositDate) {
    milestones.push({
      note: '착수금',
      amount: depositAmount ?? '',
      ...resolveDateRule(depositDate, startDate, endDate),
    })
  }

  const middlePayments = parseMiddlePayments(templateData)
  middlePayments.forEach((payment, idx) => {
    if (!payment.amount && !payment.paymentDate) return
    milestones.push({
      note: middlePayments.length > 1 ? `${idx + 1}차 중도금` : '중도금',
      amount: payment.amount,
      ...resolveDateRule(payment.paymentDate, startDate, endDate),
    })
  })

  const finalAmount = templateData['잔금_금액']
  const finalDate = templateData['잔금_지급일']
  if (finalAmount || finalDate) {
    milestones.push({
      note: '잔금',
      amount: finalAmount ?? '',
      ...resolveDateRule(finalDate, startDate, endDate),
    })
  }

  return milestones
}

function parseMiddlePayments(data: Record<string, string>): { paymentDate: string; amount: string }[] {
  const rawList = data['중도금_목록']
  if (rawList) {
    try {
      const parsed: unknown = JSON.parse(rawList)
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => {
            if (typeof item !== 'object' || item === null) return null
            const row = item as Record<string, unknown>
            return {
              paymentDate: typeof row.paymentDate === 'string' ? row.paymentDate : '',
              amount: typeof row.amount === 'string' ? row.amount : '',
            }
          })
          .filter((payment): payment is { paymentDate: string; amount: string } => payment !== null)
      }
    } catch {
      return []
    }
  }

  return [{
    paymentDate: data['중도금_지급일'] ?? '',
    amount: data['중도금_금액'] ?? '',
  }].filter((payment) => payment.paymentDate || payment.amount)
}

function resolveDateRule(
  rawDate: string | undefined,
  contractStartDate: string,
  contractEndDate: string,
): Pick<Milestone, 'dateRuleType' | 'plusDays' | 'specificDate'> {
  const value = rawDate?.trim() ?? ''
  const plusDays = value.match(/계약일로부터\s*(\d+)\s*일/)
  if (plusDays) {
    return { dateRuleType: 'contract_date_plus_days', plusDays: plusDays[1], specificDate: '' }
  }
  if (value.includes('계약일')) {
    return { dateRuleType: 'contract_date', plusDays: '14', specificDate: '' }
  }
  const plusCompletionDays = value.match(/완료\s*후\s*(\d+)\s*일/)
  if (plusCompletionDays) {
    return { dateRuleType: 'specific', plusDays: '14', specificDate: addDays(contractEndDate, Number(plusCompletionDays[1])) }
  }
  if (value.includes('완료')) {
    return { dateRuleType: 'specific', plusDays: '14', specificDate: contractEndDate }
  }

  const isoDate = toIsoDate(value)
  if (isoDate) return { dateRuleType: 'specific', plusDays: '14', specificDate: isoDate }
  return { dateRuleType: 'specific', plusDays: '14', specificDate: contractStartDate }
}

function toIsoDate(raw: string): string {
  const korean = raw.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/)
  if (korean) return `${korean[1]}-${korean[2].padStart(2, '0')}-${korean[3].padStart(2, '0')}`
  const numeric = raw.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/)
  if (numeric) return `${numeric[1]}-${numeric[2].padStart(2, '0')}-${numeric[3].padStart(2, '0')}`
  return ''
}

function addDays(baseIsoDate: string, days: number): string {
  const next = new Date(baseIsoDate)
  next.setDate(next.getDate() + days)
  return next.toISOString().slice(0, 10)
}

function getMonthEndDate(month: string): string {
  const [year, monthNo] = month.split('-').map(Number)
  if (!year || !monthNo) return ''
  const lastDay = new Date(year, monthNo, 0).getDate()
  return `${year}-${String(monthNo).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
}

function toDateInputValue(value: string): string {
  return value.slice(0, 10)
}

function formatAmountInput(value: string | number): string {
  const numericValue = typeof value === 'number' ? value : Number(value)
  if (!Number.isFinite(numericValue)) return ''
  return numericValue.toLocaleString('ko-KR')
}

function parseAmountInput(value: string): number {
  return Number(value.replace(/,/g, '').trim())
}

function isCompleteDateInput(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T00:00:00`)
  return Number.isFinite(date.getTime()) && format(date, 'yyyy-MM-dd') === value
}

function buildBillingDisplayRows(schedules: Schedule[], viewMode: ViewMode): BillingDisplayRow[] {
  if (viewMode === 'date') {
    return schedules.map((schedule) => ({ type: 'schedule', key: schedule.id, schedule }))
  }

  if (viewMode === 'month') {
    const groups = new Map<string, Schedule[]>()
    schedules.forEach((schedule) => {
      const key = schedule.billingDate.slice(0, 7)
      const group = groups.get(key) ?? []
      group.push(schedule)
      groups.set(key, group)
    })

    const rows: BillingDisplayRow[] = []
    groups.forEach((group, key) => {
      rows.push({
        type: 'month',
        key: `month:${key}`,
        monthLabel: format(new Date(`${key}-01T00:00:00`), 'yyyy년 M월', { locale: ko }),
        count: group.length,
        amount: group.reduce((sum, schedule) => sum + Number(schedule.amount), 0),
      })
      group.forEach((schedule) => rows.push({ type: 'schedule', key: schedule.id, schedule }))
    })
    return rows
  }

  const groups = new Map<string, Schedule[]>()
  schedules.forEach((schedule) => {
    const customer = schedule.contract.customer
    const key = `${customer.id}:${customer.name}`
    const group = groups.get(key) ?? []
    group.push(schedule)
    groups.set(key, group)
  })

  const rows: BillingDisplayRow[] = []
  groups.forEach((group, key) => {
    const firstSchedule = group[0]
    rows.push({
      type: 'customer',
      key: `customer:${key}`,
      customerName: firstSchedule?.contract.customer.name ?? '거래처 미지정',
      count: group.length,
      amount: group.reduce((sum, schedule) => sum + Number(schedule.amount), 0),
    })
    group.forEach((schedule) => rows.push({ type: 'schedule', key: schedule.id, schedule }))
  })
  return rows
}

export function BillingClient({ currentUserId: _currentUserId }: { currentUserId: string }) {
  const toast = useToast()
  const [schedules, setSchedules] = useState<Schedule[]>([])
  const [meta, setMeta] = useState<Meta>({ total: 0, page: 1, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [statusFilter, setStatusFilter] = useState('')
  const [hideCompleted, setHideCompleted] = useState(true)
  const [fiscalPeriodId, setFiscalPeriodId] = useState('')
  const [periods, setPeriods] = useState<FiscalPeriod[]>([])
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [viewMode, setViewMode] = useState<ViewMode>('date')
  const [billingMonth, setBillingMonth] = useState('')
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({})
  const [billingDateDrafts, setBillingDateDrafts] = useState<Record<string, string>>({})
  const [amountDrafts, setAmountDrafts] = useState<Record<string, string>>({})

  // 청구 일정 생성 모달
  const [genModal, setGenModal] = useState(false)
  const [contracts, setContracts] = useState<ContractItem[]>([])
  const [selectedContractId, setSelectedContractId] = useState('')
  const [selectedContract, setSelectedContract] = useState<ContractItem | null>(null)
  const [milestones, setMilestones] = useState<Milestone[]>([
    { note: '착수금', amount: '', dateRuleType: 'contract_date', plusDays: '14', specificDate: '' },
  ])
  const [genLoading, setGenLoading] = useState(false)

  // 청구서 발행 모달
  const [invoiceTarget, setInvoiceTarget] = useState<Schedule | null>(null)
  const [invStep, setInvStep] = useState<'form' | 'preview'>('form')
  const [invSendEmail, setInvSendEmail] = useState(true)
  const [invEmail, setInvEmail] = useState('')
  const [invName, setInvName] = useState('')
  const [invTitle, setInvTitle] = useState('')
  const [invContactTitle, setInvContactTitle] = useState('귀하')
  const [invoicing, setInvoicing] = useState(false)
  const [invPreviewHtml, setInvPreviewHtml] = useState('')
  const [invPreviewLoading, setInvPreviewLoading] = useState(false)

  // 세금계산서 요청 모달
  const [taxTarget, setTaxTarget] = useState<Schedule | null>(null)
  const [taxStep, setTaxStep] = useState<'form' | 'preview'>('form')
  const [taxRecipients, setTaxRecipients] = useState<RequestRecipient[]>([])
  const [taxRecipientId, setTaxRecipientId] = useState('')
  const [taxEmail, setTaxEmail] = useState('')
  const [taxName, setTaxName] = useState('')
  const [taxNo, setTaxNo] = useState('')
  const [taxMemo, setTaxMemo] = useState('')
  const [taxLoading, setTaxLoading] = useState(false)
  const [taxPreviewHtml, setTaxPreviewHtml] = useState('')
  const [taxPreviewLoading, setTaxPreviewLoading] = useState(false)
  const [taxHandlerLoading, setTaxHandlerLoading] = useState(false)

  // 수금 처리 모달
  const [paidTarget, setPaidTarget] = useState<Schedule | null>(null)
  const [paidAmount, setPaidAmount] = useState('')
  const [paidAt, setPaidAt] = useState(format(new Date(), 'yyyy-MM-dd'))
  const [paidLoading, setPaidLoading] = useState(false)

  // 청구서 취소 확인
  const [cancelTarget, setCancelTarget] = useState<Schedule | null>(null)
  const [cancelLoading, setCancelLoading] = useState(false)

  // 이미 발행된 청구서를 미수금으로 전환
  const [receivableTarget, setReceivableTarget] = useState<Schedule | null>(null)
  const [receivableInvoiceNo, setReceivableInvoiceNo] = useState('')
  const [receivableLoading, setReceivableLoading] = useState(false)

  // 청구 일정 삭제 확인
  const [deleteTarget, setDeleteTarget] = useState<Schedule | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)
  const [noteSavingIds, setNoteSavingIds] = useState<Set<string>>(new Set())
  const [billingDateSavingIds, setBillingDateSavingIds] = useState<Set<string>>(new Set())
  const [amountSavingIds, setAmountSavingIds] = useState<Set<string>>(new Set())

  const fetchSchedules = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        ...(statusFilter && { status: statusFilter }),
        ...(!statusFilter && hideCompleted && { excludeCompleted: 'true' }),
        ...(fiscalPeriodId && { fiscalPeriodId }),
        ...(search && { search }),
        ...(billingMonth && { from: `${billingMonth}-01`, to: getMonthEndDate(billingMonth) }),
        ...(viewMode === 'customer' && { view: 'customer' }),
      })
      const res = await fetch(`/api/ctc/billing-schedules?${params}`)
      const json = await res.json()
      setSchedules(json.data ?? [])
      setMeta(json.meta)
    } finally {
      setLoading(false)
    }
  }, [page, statusFilter, hideCompleted, fiscalPeriodId, search, billingMonth, viewMode])

  useEffect(() => { fetchSchedules() }, [fetchSchedules])

  useEffect(() => {
    setNoteDrafts(Object.fromEntries(schedules.map((schedule) => [schedule.id, schedule.note ?? ''])))
    setBillingDateDrafts(Object.fromEntries(schedules.map((schedule) => [schedule.id, toDateInputValue(schedule.billingDate)])))
    setAmountDrafts(Object.fromEntries(schedules.map((schedule) => [schedule.id, formatAmountInput(schedule.amount)])))
  }, [schedules])

  useEffect(() => {
    async function loadPeriods() {
      const res = await fetch('/api/ctc/fiscal-periods')
      if (!res.ok) return
      const json = await res.json()
      const nextPeriods = json.data ?? []
      setPeriods(nextPeriods)
      const defaultPeriod = nextPeriods.find((period: FiscalPeriod) => period.isDefault)
      if (defaultPeriod) setFiscalPeriodId(defaultPeriod.id)
    }
    loadPeriods()
  }, [])

  // 기본 세금계산서 담당자 조회 (사용자관리 요청메일 즐겨찾기 우선)
  async function loadTaxHandler() {
    setTaxHandlerLoading(true)
    try {
      const recipientRes = await fetch('/api/expense/request-recipients', { credentials: 'same-origin' })
      if (recipientRes.ok) {
        const recipientJson = await recipientRes.json()
        const recipients = (recipientJson.data ?? []) as RequestRecipient[]
        setTaxRecipients(recipients)
        const firstRecipient = recipients[0]
        if (firstRecipient) {
          setTaxRecipientId(firstRecipient.id)
          setTaxEmail(firstRecipient.email)
          setTaxName(firstRecipient.name)
          return
        }
      }

      const res = await fetch('/api/settings/company')
      if (!res.ok) return
      const json = await res.json()
      const { taxHandlerEmail, taxHandlerName } = json.data ?? {}
      if (taxHandlerEmail) setTaxEmail(taxHandlerEmail)
      if (taxHandlerName) setTaxName(taxHandlerName)
    } finally {
      setTaxHandlerLoading(false)
    }
  }

  // 계약 목록 (청구 일정 생성용)
  async function loadContracts() {
    const res = await fetch('/api/ctc/contracts?page=1')
    const json = await res.json()
    setContracts(json.data ?? [])
  }

  function addMilestone() {
    setMilestones((prev) => [...prev, { note: '잔금', amount: '', dateRuleType: 'specific', plusDays: '14', specificDate: '' }])
  }

  function removeMilestone(idx: number) {
    setMilestones((prev) => prev.filter((_, i) => i !== idx))
  }

  function updateMilestone(idx: number, patch: Partial<Milestone>) {
    setMilestones((prev) => prev.map((m, i) => i === idx ? { ...m, ...patch } : m))
  }

  async function handleContractSelect(contractId: string) {
    setSelectedContractId(contractId)
    const listItem = contracts.find((c) => c.id === contractId) ?? null
    setSelectedContract(listItem)
    if (!contractId) return

    const res = await fetch(`/api/ctc/contracts/${contractId}`)
    if (!res.ok) return
    const json = await res.json()
    const detail = json.data as ContractItem | null
    if (!detail) return

    setSelectedContract({
      id: detail.id,
      contractNo: detail.contractNo,
      contractType: detail.contractType,
      startDate: detail.startDate,
      endDate: detail.endDate,
      templateData: detail.templateData,
      customer: { name: detail.customer.name },
    })

    const defaults = buildMilestonesFromContract(detail)
    if (defaults.length > 0) setMilestones(defaults)
  }

  async function handleGenerate() {
    if (!selectedContractId) { toast.error('계약을 선택하세요'); return }
    for (const m of milestones) {
      if (!m.note.trim()) { toast.error('항목명을 모두 입력하세요'); return }
      if (!m.amount || Number(m.amount.replace(/,/g, '')) <= 0) { toast.error('금액을 올바르게 입력하세요'); return }
      if (m.dateRuleType === 'specific' && !m.specificDate) { toast.error('특정일자를 입력하세요'); return }
    }

    const apiMilestones = milestones.map((m) => ({
      note: m.note,
      amount: Number(m.amount.replace(/,/g, '')),
      dateRule:
        m.dateRuleType === 'contract_date'
          ? { type: 'contract_date' as const }
          : m.dateRuleType === 'contract_date_plus_days'
            ? { type: 'contract_date_plus_days' as const, days: Number(m.plusDays) }
            : { type: 'specific' as const, date: m.specificDate },
    }))

    setGenLoading(true)
    try {
      const res = await fetch(`/api/ctc/contracts/${selectedContractId}/billing-schedules`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ milestones: apiMilestones }),
      })
      const json = await res.json()
      if (!res.ok) { toast.error(json.error?.fieldErrors ? '입력값을 확인하세요' : (json.error ?? '생성 실패')); return }
      toast.success(`청구 일정 ${json.data.length}건 생성됐습니다`)
      setGenModal(false)
      setSelectedContractId('')
      setSelectedContract(null)
      setMilestones([{ note: '착수금', amount: '', dateRuleType: 'contract_date', plusDays: '14', specificDate: '' }])
      fetchSchedules()
    } finally {
      setGenLoading(false)
    }
  }

  async function handleInvoice() {
    if (!invoiceTarget) return
    setInvoicing(true)
    try {
      const res = await fetch(`/api/ctc/billing-schedules/${invoiceTarget.id}/invoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sendEmail: invSendEmail,
          recipientEmail: invSendEmail ? (invEmail || invoiceTarget.contract.customer.contactEmail) : undefined,
          recipientName: invSendEmail ? (invName || invoiceTarget.contract.customer.contactName) : undefined,
          recipientTitle: invSendEmail ? (invContactTitle || '귀하') : undefined,
          title: invSendEmail ? invTitle : undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) { toast.error(json.error ?? '발행 실패'); return }
      toast.success(`청구서 ${json.data.invoiceNo} ${invoiceTarget.invoiceNo ? '재발송됐습니다' : '발행됐습니다'}${invSendEmail ? ' (이메일 발송 완료)' : ''}`)
      setInvoiceTarget(null)
      setInvStep('form'); setInvPreviewHtml('')
      setInvSendEmail(true); setInvEmail(''); setInvName(''); setInvTitle(''); setInvContactTitle('귀하')
      fetchSchedules()
    } finally {
      setInvoicing(false)
    }
  }

  async function handleTaxInvoice() {
    if (!taxTarget || !taxEmail || !taxName) { toast.error('수신자 정보를 입력하세요'); return }
    setTaxLoading(true)
    try {
      const res = await fetch(`/api/ctc/billing-schedules/${taxTarget.id}/tax-invoice`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          recipientEmail: taxEmail,
          recipientName: taxName,
          taxInvoiceNo: taxNo || undefined,
          memo: taxMemo || undefined,
        }),
      })
      const json = await res.json()
      if (!res.ok) { toast.error(json.error ?? '발송 실패'); return }
      toast.success('세금계산서 발행요청 메일을 발송했습니다')
      setTaxTarget(null)
      setTaxStep('form'); setTaxPreviewHtml('')
      setTaxRecipientId(''); setTaxEmail(''); setTaxName(''); setTaxNo(''); setTaxMemo('')
      fetchSchedules()
    } finally {
      setTaxLoading(false)
    }
  }

  async function handleTaxPreview() {
    if (!taxTarget || !taxEmail || !taxName) { toast.error('수신자 정보를 입력하세요'); return }
    setTaxPreviewLoading(true)
    try {
      const params = new URLSearchParams({
        recipientName: taxName,
        ...(taxNo && { taxInvoiceNo: taxNo }),
        ...(taxMemo && { memo: taxMemo }),
      })
      const res = await fetch(`/api/ctc/billing-schedules/${taxTarget.id}/tax-invoice/preview?${params}`)
      if (!res.ok) { toast.error('미리보기 로드 실패'); return }
      const html = await res.text()
      setTaxPreviewHtml(html)
      setTaxStep('preview')
    } finally {
      setTaxPreviewLoading(false)
    }
  }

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
      setPaidAmount(''); setPaidAt(format(new Date(), 'yyyy-MM-dd'))
      fetchSchedules()
    } finally {
      setPaidLoading(false)
    }
  }

  async function handleCancelInvoice() {
    if (!cancelTarget) return
    setCancelLoading(true)
    try {
      const res = await fetch(`/api/ctc/billing-schedules/${cancelTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cancelInvoice: true }),
      })
      const json = await res.json()
      if (!res.ok) { toast.error(json.error ?? '취소 실패'); return }
      toast.success(`청구서 ${cancelTarget.invoiceNo} 취소됐습니다`)
      setCancelTarget(null)
      fetchSchedules()
    } finally {
      setCancelLoading(false)
    }
  }

  async function handleMoveToReceivable() {
    if (!receivableTarget) return
    setReceivableLoading(true)
    try {
      const invoiceNo = receivableInvoiceNo.trim()
      const res = await fetch(`/api/ctc/billing-schedules/${receivableTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          status: 'INVOICED',
          ...(invoiceNo && { invoiceNo }),
        }),
      })
      const json = await res.json()
      if (!res.ok) { toast.error(json.error?.message ?? json.error ?? '미수금 전환 실패'); return }
      toast.success('미수금으로 전환되었습니다')
      setReceivableTarget(null)
      setReceivableInvoiceNo('')
      fetchSchedules()
    } finally {
      setReceivableLoading(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleteLoading(true)
    try {
      const res = await fetch(`/api/ctc/billing-schedules/${deleteTarget.id}`, {
        method: 'DELETE',
      })
      const json = await res.json()
      if (!res.ok) { toast.error(json.error ?? '삭제 실패'); return }
      toast.success('청구 일정이 삭제됐습니다')
      setDeleteTarget(null)
      fetchSchedules()
    } finally {
      setDeleteLoading(false)
    }
  }

  async function handleBillingDateChange(schedule: Schedule, billingDate: string) {
    if (!billingDate) {
      toast.error('청구일을 입력하세요')
      return
    }
    if (!isCompleteDateInput(billingDate)) {
      toast.error('청구일은 연월일을 모두 입력한 뒤 저장됩니다')
      return
    }
    if (billingDate === toDateInputValue(schedule.billingDate)) return

    setBillingDateSavingIds((prev) => new Set(prev).add(schedule.id))
    try {
      const res = await fetch(`/api/ctc/billing-schedules/${schedule.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ billingDate }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '청구일 수정 실패')
        return
      }
      toast.success('청구일이 수정되었습니다')
      await fetchSchedules()
    } finally {
      setBillingDateSavingIds((prev) => {
        const next = new Set(prev)
        next.delete(schedule.id)
        return next
      })
    }
  }

  function handleBillingDateBlur(schedule: Schedule) {
    const billingDate = billingDateDrafts[schedule.id] ?? toDateInputValue(schedule.billingDate)
    if (billingDate === toDateInputValue(schedule.billingDate)) return
    void handleBillingDateChange(schedule, billingDate)
  }

  async function handleNoteChange(schedule: Schedule, note: string) {
    const nextNote = note.trim()
    if (!nextNote) {
      toast.error('항목명을 입력하세요')
      setNoteDrafts((prev) => ({ ...prev, [schedule.id]: schedule.note ?? '' }))
      return
    }
    if (nextNote === (schedule.note ?? '')) return

    setNoteSavingIds((prev) => new Set(prev).add(schedule.id))
    try {
      const res = await fetch(`/api/ctc/billing-schedules/${schedule.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note: nextNote }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '항목 수정 실패')
        setNoteDrafts((prev) => ({ ...prev, [schedule.id]: schedule.note ?? '' }))
        return
      }
      toast.success('항목이 수정되었습니다')
      await fetchSchedules()
    } finally {
      setNoteSavingIds((prev) => {
        const next = new Set(prev)
        next.delete(schedule.id)
        return next
      })
    }
  }

  function handleNoteBlur(schedule: Schedule) {
    const note = noteDrafts[schedule.id] ?? schedule.note ?? ''
    if (note.trim() === (schedule.note ?? '')) return
    void handleNoteChange(schedule, note)
  }

  async function handleAmountChange(schedule: Schedule, amountText: string) {
    const amount = parseAmountInput(amountText)
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('청구금액은 0보다 큰 숫자로 입력하세요')
      setAmountDrafts((prev) => ({ ...prev, [schedule.id]: formatAmountInput(schedule.amount) }))
      return
    }
    if (amount === Number(schedule.amount)) {
      setAmountDrafts((prev) => ({ ...prev, [schedule.id]: formatAmountInput(schedule.amount) }))
      return
    }

    setAmountSavingIds((prev) => new Set(prev).add(schedule.id))
    try {
      const res = await fetch(`/api/ctc/billing-schedules/${schedule.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '청구금액 수정 실패')
        setAmountDrafts((prev) => ({ ...prev, [schedule.id]: formatAmountInput(schedule.amount) }))
        return
      }
      toast.success('청구금액이 수정되었습니다')
      await fetchSchedules()
    } finally {
      setAmountSavingIds((prev) => {
        const next = new Set(prev)
        next.delete(schedule.id)
        return next
      })
    }
  }

  function handleAmountBlur(schedule: Schedule) {
    const amountText = amountDrafts[schedule.id] ?? formatAmountInput(schedule.amount)
    if (parseAmountInput(amountText) === Number(schedule.amount)) {
      setAmountDrafts((prev) => ({ ...prev, [schedule.id]: formatAmountInput(schedule.amount) }))
      return
    }
    void handleAmountChange(schedule, amountText)
  }

  const displayRows = buildBillingDisplayRows(schedules, viewMode)

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">💰 청구 일정</h1>
        <Button
          variant="primary"
          onClick={() => { setGenModal(true); loadContracts() }}
        >
          + 청구 일정 생성
        </Button>
      </div>

      {/* 필터 */}
      <div className="flex flex-wrap gap-2">
        <form
          className="flex gap-2"
          onSubmit={(e) => { e.preventDefault(); setSearch(searchInput); setPage(1) }}
        >
          <input
            className="form-input w-52"
            placeholder="계약번호·고객사 검색"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <Button type="submit" variant="outline" size="sm">검색</Button>
        </form>
        <input
          type="month"
          className="form-input w-40"
          value={billingMonth}
          onChange={(e) => { setBillingMonth(e.target.value); setPage(1) }}
          title="청구월"
        />
        <select
          className="form-input w-36"
          value={statusFilter}
          onChange={(e) => { setStatusFilter(e.target.value); setPage(1) }}
        >
          <option value="">전체 상태</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
        <select
          className="form-input w-52"
          value={fiscalPeriodId}
          onChange={(e) => { setFiscalPeriodId(e.target.value); setPage(1) }}
        >
          <option value="">전체 회계기간</option>
          {periods.map((period) => (
            <option key={period.id} value={period.id}>{period.name} ({period.code})</option>
          ))}
        </select>
        <select
          className="form-input w-36"
          value={viewMode}
          onChange={(e) => { setViewMode(e.target.value as ViewMode); setPage(1) }}
        >
          <option value="date">날짜순</option>
          <option value="month">월별</option>
          <option value="customer">거래처별</option>
        </select>
        <label className="flex cursor-pointer items-center gap-1.5 text-sm text-gray-600">
          <input
            type="checkbox"
            className="rounded"
            checked={!hideCompleted}
            onChange={(e) => { setHideCompleted(!e.target.checked); setPage(1) }}
          />
          수금완료 포함
        </label>
      </div>

      {/* 테이블 */}
      <div className="overflow-x-auto rounded-md border border-gray-200 bg-white">
        <table className="data-table table-fixed min-w-[1280px]">
          <thead>
            <tr>
              <th className="w-32">계약번호</th>
              <th className="w-36">고객사</th>
              <th className="w-52">항목</th>
              <th className="w-28">청구일</th>
              <th className="w-32 text-right">청구금액</th>
              <th className="w-44">청구서번호</th>
              <th className="w-24">세금계산서</th>
              <th className="w-20">상태</th>
              <th className="w-24">회계기간</th>
              <th className="w-48">처리</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={10} className="py-10 text-center text-gray-400">불러오는 중...</td>
              </tr>
            )}
            {!loading && schedules.length === 0 && (
              <tr>
                <td colSpan={10} className="py-10 text-center text-gray-400">
                  청구 일정이 없습니다. 계약을 선택해 생성하세요.
                </td>
              </tr>
            )}
            {!loading && displayRows.map((row) => row.type === 'customer' ? (
              <tr key={row.key} className="bg-gray-100">
                <td colSpan={10} className="py-2 text-sm font-semibold text-gray-800">
                  {row.customerName}
                  <span className="ml-3 text-xs font-normal text-gray-500">
                    {row.count.toLocaleString('ko-KR')}건 · {row.amount.toLocaleString('ko-KR')}원
                  </span>
                </td>
              </tr>
            ) : row.type === 'month' ? (
              <tr key={row.key} className="bg-blue-50">
                <td colSpan={10} className="py-2 text-sm font-semibold text-blue-900">
                  {row.monthLabel}
                  <span className="ml-3 text-xs font-normal text-blue-700">
                    {row.count.toLocaleString('ko-KR')}건 · {row.amount.toLocaleString('ko-KR')}원
                  </span>
                </td>
              </tr>
            ) : (
              (() => {
                const s = row.schedule
                return (
              <tr key={s.id} className={`hover:bg-gray-50 ${s.status === 'OVERDUE' ? 'bg-red-50' : ''}`}>
                <td className="font-mono text-xs">
                  <Link href={`/ctc/contract-draft/${s.contract.id}`} className="text-blue-600 hover:underline">
                    {s.contract.contractNo}
                  </Link>
                </td>
                <td className="truncate font-medium" title={s.contract.customer.name}>{s.contract.customer.name}</td>
                <td className="text-xs text-gray-500">
                  {s.status === 'SCHEDULED' ? (
                    <div>
                      <input
                        className="form-input h-8 text-xs"
                        value={noteDrafts[s.id] ?? s.note ?? ''}
                        disabled={noteSavingIds.has(s.id)}
                        onChange={(e) => setNoteDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))}
                        onBlur={() => handleNoteBlur(s)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur()
                          }
                        }}
                      />
                      {noteSavingIds.has(s.id) && (
                        <div className="mt-0.5 text-[10px] text-blue-600">저장 중...</div>
                      )}
                    </div>
                  ) : (
                    <span className="block truncate" title={s.note ?? undefined}>{s.note ?? '—'}</span>
                  )}
                </td>
                <td className="text-xs">
                  {s.status === 'SCHEDULED' ? (
                    <div>
                      <input
                        type="date"
                        className="form-input h-8 w-32 text-xs"
                        value={billingDateDrafts[s.id] ?? toDateInputValue(s.billingDate)}
                        disabled={billingDateSavingIds.has(s.id)}
                        onChange={(e) => setBillingDateDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))}
                        onBlur={() => handleBillingDateBlur(s)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.currentTarget.blur()
                          }
                        }}
                      />
                      {billingDateSavingIds.has(s.id) && (
                        <div className="mt-0.5 text-[10px] text-blue-600">저장 중...</div>
                      )}
                    </div>
                  ) : (
                    format(new Date(s.billingDate), 'yyyy.MM.dd', { locale: ko })
                  )}
                </td>
                <td className="text-right font-mono text-sm">
                  {s.status === 'SCHEDULED' ? (
                    <div className="flex flex-col items-end">
                      <div className="flex items-center gap-1">
                        <input
                          className="form-input h-8 w-28 text-right font-mono text-xs"
                          inputMode="numeric"
                          value={amountDrafts[s.id] ?? formatAmountInput(s.amount)}
                          disabled={amountSavingIds.has(s.id)}
                          onChange={(e) => setAmountDrafts((prev) => ({ ...prev, [s.id]: e.target.value }))}
                          onBlur={() => handleAmountBlur(s)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.currentTarget.blur()
                            }
                          }}
                        />
                        <span className="text-xs text-gray-600">원</span>
                      </div>
                      {amountSavingIds.has(s.id) && (
                        <div className="mt-0.5 text-[10px] text-blue-600">저장 중...</div>
                      )}
                    </div>
                  ) : (
                    <>{Number(s.amount).toLocaleString('ko-KR')}원</>
                  )}
                  <div className="text-[10px] text-gray-400 font-sans">부가세 별도</div>
                </td>
                <td className="whitespace-nowrap text-xs font-mono">
                  {s.invoiceNo ?? <span className="text-gray-300">—</span>}
                  {s.invoiceSentAt && (
                    <div className="text-gray-400 text-[10px]">
                      메일 {format(new Date(s.invoiceSentAt), 'MM.dd', { locale: ko })}
                    </div>
                  )}
                </td>
                <td className="text-xs font-mono">
                  {s.taxInvoiceNo ?? (
                    s.taxInvoiceRequestedAt ? (
                      <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 font-sans text-[11px] font-semibold text-emerald-700">
                        요청메일 발송완료
                      </span>
                    ) : (
                      <span className="text-gray-300">—</span>
                    )
                  )}
                  {!s.taxInvoiceNo && s.taxInvoiceRequestedAt && (
                    <div className="mt-0.5 font-sans text-[10px] text-emerald-600">
                      발송일 {format(new Date(s.taxInvoiceRequestedAt), 'yyyy.MM.dd', { locale: ko })}
                    </div>
                  )}
                </td>
                <td>
                  <Badge variant={STATUS_VARIANT[s.status] ?? 'default'}>
                    {STATUS_LABEL[s.status]}
                  </Badge>
                </td>
                <td className="text-xs text-gray-500">{s.fiscalPeriod?.code ?? '날짜 기준'}</td>
                <td>
                  <div className="flex gap-1 flex-wrap">
                    {/* 청구서 발행 */}
                    {(!s.invoiceNo && s.status === 'SCHEDULED') && (
                      <Button
                        variant="primary" size="sm"
                        onClick={() => {
                          setInvoiceTarget(s)
                          setInvStep('form')
                          setInvEmail(s.contract.customer.contactEmail)
                          setInvName(s.contract.customer.contactName)
                          setInvContactTitle('귀하')
                          setInvTitle(s.note?.trim() || '용역 수수료 청구의 건')
                          setInvPreviewHtml('')
                        }}
                      >
                        청구서발행
                      </Button>
                    )}
                    {s.invoiceNo && (s.status === 'INVOICED' || s.status === 'OVERDUE' || s.status === 'PARTIALLY_PAID') && (
                      <Button
                        variant="outline" size="sm"
                        onClick={() => {
                          setInvoiceTarget(s)
                          setInvStep('form')
                          setInvSendEmail(true)
                          setInvEmail(s.contract.customer.contactEmail)
                          setInvName(s.contract.customer.contactName)
                          setInvContactTitle('귀하')
                          setInvTitle(s.note?.trim() || '용역 수수료 청구의 건')
                          setInvPreviewHtml('')
                        }}
                      >
                        재발송
                      </Button>
                    )}
                    {/* 세금계산서 요청 */}
                    {s.invoiceNo && !s.taxInvoiceNo && (
                      <Button
                        variant="outline" size="sm"
                        onClick={() => {
                          setTaxTarget(s)
                          setTaxStep('form')
                          setTaxPreviewHtml('')
                          setTaxRecipientId('')
                          setTaxEmail('')
                          setTaxName('')
                          loadTaxHandler()
                        }}
                      >
                        {s.taxInvoiceRequestedAt ? '요청메일 재발송' : '세금계산서 요청'}
                      </Button>
                    )}
                    {/* 이미 발행된 청구서를 미수금으로 전환 */}
                    {s.status === 'SCHEDULED' && (
                      <Button
                        variant="outline" size="sm"
                        onClick={() => {
                          setReceivableTarget(s)
                          setReceivableInvoiceNo(s.invoiceNo ?? '')
                        }}
                      >
                        미수전환
                      </Button>
                    )}
                    {/* 수금 처리 */}
                    {(s.status === 'INVOICED' || s.status === 'PARTIALLY_PAID' || s.status === 'OVERDUE') && (
                      <Button
                        variant="outline" size="sm"
                        onClick={() => {
                          setPaidTarget(s)
                          setPaidAmount(Number(s.amount).toLocaleString('ko-KR'))
                        }}
                      >
                        수금처리
                      </Button>
                    )}
                    {/* 청구서 취소 */}
                    {s.invoiceNo && (s.status === 'INVOICED' || s.status === 'OVERDUE') && (
                      <Button
                        variant="outline" size="sm"
                        onClick={() => setCancelTarget(s)}
                        className="text-orange-600 border-orange-300 hover:bg-orange-50"
                      >
                        청구취소
                      </Button>
                    )}
                    {/* 일정 삭제 */}
                    {(s.status === 'SCHEDULED' || s.status === 'CANCELLED') && (
                      <Button
                        variant="outline" size="sm"
                        onClick={() => setDeleteTarget(s)}
                        className="text-red-600 border-red-300 hover:bg-red-50"
                      >
                        삭제
                      </Button>
                    )}
                  </div>
                </td>
              </tr>
                )
              })()
            ))}
          </tbody>
        </table>
      </div>

      {meta.totalPages > 1 && (
        <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
      )}

      {/* ─── 청구 일정 생성 모달 ─── */}
      <Modal open={genModal} title="청구 일정 생성" onClose={() => setGenModal(false)}>
        <div className="space-y-4">
          {/* 계약 선택 */}
          <div>
            <label className="form-label">계약 선택 <span className="text-red-500">*</span></label>
            <select
              className="form-input w-full"
              value={selectedContractId}
              onChange={(e) => {
                void handleContractSelect(e.target.value)
              }}
            >
              <option value="">계약을 선택하세요</option>
              {contracts.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.contractNo} — {c.customer.name}
                </option>
              ))}
            </select>
            {selectedContract && (
              <p className="mt-1 text-xs text-blue-600">
                계약 시작일: {format(new Date(selectedContract.startDate), 'yyyy.MM.dd', { locale: ko })}
              </p>
            )}
          </div>

          {/* 마일스톤 목록 */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="form-label mb-0">청구 항목</label>
              <button
                type="button"
                className="text-xs text-blue-600 hover:underline"
                onClick={addMilestone}
              >
                + 항목 추가
              </button>
            </div>

            {milestones.map((m, idx) => (
              <div key={idx} className="rounded-md border border-gray-200 bg-gray-50 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-gray-500">항목 {idx + 1}</span>
                  {milestones.length > 1 && (
                    <button
                      type="button"
                      className="text-xs text-red-400 hover:text-red-600"
                      onClick={() => removeMilestone(idx)}
                    >
                      삭제
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="form-label text-xs">항목명</label>
                    <input
                      className="form-input w-full text-sm"
                      placeholder="예: 착수금, 잔금, 중도금"
                      value={m.note}
                      onChange={(e) => updateMilestone(idx, { note: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="form-label text-xs">금액 (원)</label>
                    <input
                      className="form-input w-full text-sm"
                      placeholder="예: 3,000,000"
                      value={m.amount}
                      onChange={(e) => updateMilestone(idx, { amount: e.target.value })}
                    />
                  </div>
                </div>

                <div>
                  <label className="form-label text-xs">청구일 기준</label>
                  <select
                    className="form-input w-full text-sm"
                    value={m.dateRuleType}
                    onChange={(e) => updateMilestone(idx, { dateRuleType: e.target.value as DateRuleType })}
                  >
                    <option value="contract_date">계약 시작일</option>
                    <option value="contract_date_plus_days">계약 시작일로부터 N일 이내</option>
                    <option value="specific">특정 날짜</option>
                  </select>
                </div>

                {m.dateRuleType === 'contract_date_plus_days' && (
                  <div>
                    <label className="form-label text-xs">일수 (예: 14 → 2주 이내)</label>
                    <input
                      type="number"
                      className="form-input w-full text-sm"
                      min={1}
                      max={365}
                      value={m.plusDays}
                      onChange={(e) => updateMilestone(idx, { plusDays: e.target.value })}
                    />
                  </div>
                )}

                {m.dateRuleType === 'specific' && (
                  <div>
                    <label className="form-label text-xs">청구 예정일</label>
                    <input
                      type="date"
                      className="form-input w-full text-sm"
                      value={m.specificDate}
                      onChange={(e) => updateMilestone(idx, { specificDate: e.target.value })}
                    />
                  </div>
                )}

                {/* 날짜 미리보기 */}
                {selectedContract && (
                  <p className="text-xs text-emerald-600">
                    예상 청구일:{' '}
                    {m.dateRuleType === 'contract_date'
                      ? format(new Date(selectedContract.startDate), 'yyyy.MM.dd', { locale: ko })
                      : m.dateRuleType === 'contract_date_plus_days' && m.plusDays
                        ? format(
                            new Date(new Date(selectedContract.startDate).setDate(new Date(selectedContract.startDate).getDate() + Number(m.plusDays))),
                            'yyyy.MM.dd', { locale: ko }
                          )
                        : m.specificDate
                          ? format(new Date(m.specificDate), 'yyyy.MM.dd', { locale: ko })
                          : '—'}
                  </p>
                )}
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-1">
            <Button variant="outline" onClick={() => setGenModal(false)}>취소</Button>
            <Button variant="primary" loading={genLoading} onClick={handleGenerate}>일정 생성</Button>
          </div>
        </div>
      </Modal>

      {/* ─── 청구서 발행 모달 ─── */}
      <Modal
        open={!!invoiceTarget}
        title={invStep === 'form' ? (invoiceTarget?.invoiceNo ? '청구서 재발송' : '청구서 발행') : '청구서 미리보기'}
        onClose={() => { setInvoiceTarget(null); setInvStep('form'); setInvPreviewHtml('') }}
      >
        {invoiceTarget && invStep === 'form' && (
          <div className="space-y-4">
            <div className="rounded-md bg-blue-50 p-3 text-sm">
              <div className="font-semibold">{invoiceTarget.contract.customer.name}</div>
              <div className="text-gray-600">{invoiceTarget.contract.contractNo} · {format(new Date(invoiceTarget.billingDate), 'yyyy.MM.dd', { locale: ko })}</div>
              <div className="text-blue-700 font-bold text-lg">{Number(invoiceTarget.amount).toLocaleString('ko-KR')}원</div>
              <div className="text-xs text-gray-500">부가세 별도</div>
            </div>

            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <input
                type="checkbox"
                className="rounded"
                checked={invSendEmail}
                disabled={!!invoiceTarget.invoiceNo}
                onChange={(e) => setInvSendEmail(e.target.checked)}
              />
              이메일 발송
            </label>

            {invSendEmail && (
              <div className="space-y-3 pl-1">
                <div>
                  <label className="form-label">제목 <span className="text-red-500">*</span></label>
                  <input
                    className="form-input w-full"
                    value={invTitle}
                    onChange={(e) => setInvTitle(e.target.value)}
                    placeholder="예: 착수금"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="form-label">수신자 이름</label>
                    <input
                      className="form-input w-full"
                      value={invName}
                      onChange={(e) => setInvName(e.target.value)}
                      placeholder={invoiceTarget.contract.customer.contactName}
                    />
                  </div>
                  <div>
                    <label className="form-label">직함</label>
                    <input
                      className="form-input w-full"
                      value={invContactTitle}
                      onChange={(e) => setInvContactTitle(e.target.value)}
                      placeholder="귀하"
                    />
                  </div>
                </div>
                <div>
                  <label className="form-label">이메일 주소</label>
                  <input
                    type="email"
                    className="form-input w-full"
                    value={invEmail}
                    onChange={(e) => setInvEmail(e.target.value)}
                    placeholder={invoiceTarget.contract.customer.contactEmail}
                  />
                </div>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => { setInvoiceTarget(null); setInvStep('form'); setInvPreviewHtml('') }}>취소</Button>
              {invSendEmail && (
                <Button
                  variant="outline"
                  loading={invPreviewLoading}
                  onClick={async () => {
                    if (!invTitle.trim()) { toast.error('제목을 입력하세요'); return }
                    setInvPreviewLoading(true)
                    try {
                      const p = new URLSearchParams({
                        recipientName: invName || invoiceTarget.contract.customer.contactName,
                        recipientTitle: invContactTitle || '귀하',
                        title: invTitle,
                      })
                      const res = await fetch(`/api/ctc/billing-schedules/${invoiceTarget.id}/invoice/preview?${p}`)
                      if (!res.ok) { toast.error('미리보기 로드 실패'); return }
                      const html = await res.text()
                      setInvPreviewHtml(html)
                      setInvStep('preview')
                    } finally {
                      setInvPreviewLoading(false)
                    }
                  }}
                >
                  미리보기
                </Button>
              )}
              {!invSendEmail && (
                <Button variant="primary" loading={invoicing} onClick={handleInvoice}>
                  청구서 발행
                </Button>
              )}
            </div>
          </div>
        )}

        {invoiceTarget && invStep === 'preview' && (
          <div className="space-y-3">
            <div className="rounded-md bg-blue-50 p-3 text-sm">
              <span className="text-gray-500 mr-2">수신:</span>
              <span className="font-medium">{invName || invoiceTarget.contract.customer.contactName}</span>
              <span className="text-gray-400 ml-2">&lt;{invEmail || invoiceTarget.contract.customer.contactEmail}&gt;</span>
            </div>

            {/* 서버에서 생성된 공문 HTML을 직접 렌더링 */}
            <div
              className="w-full overflow-y-auto rounded-md border border-gray-200 bg-white"
              style={{ height: '480px' }}
              dangerouslySetInnerHTML={{ __html: invPreviewHtml }}
            />

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setInvStep('form')}>← 수정</Button>
              <Button variant="primary" loading={invoicing} onClick={handleInvoice}>
                {invoiceTarget.invoiceNo ? '이대로 재발송' : '이대로 발송'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ─── 세금계산서 요청 모달 ─── */}
      <Modal
        open={!!taxTarget}
        title={taxStep === 'form'
          ? (taxTarget?.taxInvoiceRequestedAt ? '세금계산서 발행요청 메일 재발송' : '세금계산서 발행요청 메일 발송')
          : '세금계산서 요청메일 미리보기'}
        onClose={() => { setTaxTarget(null); setTaxStep('form'); setTaxPreviewHtml('') }}
      >
        {taxTarget && taxStep === 'form' && (
          <div className="space-y-4">
            <div className="rounded-md bg-emerald-50 p-3 text-sm">
              <div className="font-semibold">{taxTarget.contract.customer.name}</div>
              <div className="text-gray-600">{taxTarget.invoiceNo} · {Number(taxTarget.amount).toLocaleString('ko-KR')}원</div>
              {taxTarget.note && <div className="text-emerald-700 font-medium">{taxTarget.note}</div>}
              {taxTarget.taxInvoiceRequestedAt && (
                <div className="mt-2 inline-flex rounded-full bg-white px-2 py-1 text-xs font-semibold text-emerald-700">
                  이전 요청메일 발송완료: {format(new Date(taxTarget.taxInvoiceRequestedAt), 'yyyy.MM.dd', { locale: ko })}
                </div>
              )}
            </div>
            <p className="text-xs text-amber-700 bg-amber-50 rounded px-3 py-2">
              ℹ️ 세금계산서 발행요청 메일은 <strong>내부 담당 직원</strong>에게 발송됩니다.
            </p>
            <div>
              <label className="form-label">
                즐겨찾기 담당자
                {taxHandlerLoading && <span className="ml-2 text-xs text-gray-400">불러오는 중...</span>}
              </label>
              <select
                className="form-input w-full"
                value={taxRecipientId}
                disabled={taxHandlerLoading || taxRecipients.length === 0}
                onChange={(e) => {
                  const nextId = e.target.value
                  setTaxRecipientId(nextId)
                  const selected = taxRecipients.find((recipient) => recipient.id === nextId)
                  if (selected) {
                    setTaxName(selected.name)
                    setTaxEmail(selected.email)
                  }
                }}
              >
                {taxRecipients.length === 0 ? (
                  <option value="">사용자관리에서 지정된 담당자가 없습니다</option>
                ) : (
                  taxRecipients.map((recipient) => (
                    <option key={recipient.id} value={recipient.id}>
                      {recipient.name} ({recipient.email})
                      {recipient.department?.name ? ` · ${recipient.department.name}` : ''}
                    </option>
                  ))
                )}
              </select>
              <p className="mt-1 text-xs text-gray-500">
                사용자관리의 요청메일 즐겨찾기에서 지정/해제할 수 있습니다.
              </p>
            </div>
            <div>
              <label className="form-label">
                담당 직원 이름 <span className="text-red-500">*</span>
                {taxHandlerLoading && <span className="ml-2 text-xs text-gray-400">불러오는 중...</span>}
              </label>
              <input
                className="form-input w-full"
                value={taxName}
                onChange={(e) => setTaxName(e.target.value)}
                placeholder="예: 김미영"
                disabled={taxHandlerLoading}
              />
            </div>
            <div>
              <label className="form-label">
                담당 직원 이메일 <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                className="form-input w-full"
                value={taxEmail}
                onChange={(e) => setTaxEmail(e.target.value)}
                placeholder="예: staff@company.com"
                disabled={taxHandlerLoading}
              />
            </div>
            <div>
              <label className="form-label">세금계산서 번호 (선택 — 발행된 경우 입력)</label>
              <input
                className="form-input w-full"
                value={taxNo}
                onChange={(e) => setTaxNo(e.target.value)}
                placeholder="예: 202501-1234"
              />
            </div>
            <div>
              <label className="form-label">메모 (선택)</label>
              <textarea
                className="form-input w-full min-h-16"
                value={taxMemo}
                onChange={(e) => setTaxMemo(e.target.value)}
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => setTaxTarget(null)}>취소</Button>
              <Button variant="outline" loading={taxPreviewLoading} onClick={handleTaxPreview}>
                미리보기
              </Button>
            </div>
          </div>
        )}

        {taxTarget && taxStep === 'preview' && (
          <div className="space-y-3">
            <div className="rounded-md bg-emerald-50 p-3 text-sm">
              <span className="text-gray-500 mr-2">수신:</span>
              <span className="font-medium">{taxName}</span>
              <span className="text-gray-400 ml-2">&lt;{taxEmail}&gt;</span>
            </div>
            <div
              className="w-full overflow-y-auto rounded-md border border-gray-200 bg-white"
              style={{ height: '480px' }}
              dangerouslySetInnerHTML={{ __html: taxPreviewHtml }}
            />
            <div className="flex justify-end gap-2 pt-1">
              <Button variant="outline" onClick={() => setTaxStep('form')}>← 수정</Button>
              <Button variant="primary" loading={taxLoading} onClick={handleTaxInvoice}>
                {taxTarget.taxInvoiceRequestedAt ? '요청메일 재발송' : '요청메일 발송'}
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ─── 수금 처리 모달 ─── */}
      <Modal
        open={!!paidTarget}
        title="수금 처리"
        onClose={() => setPaidTarget(null)}
      >
        {paidTarget && (
          <div className="space-y-4">
            <div className="rounded-md bg-gray-50 p-3 text-sm">
              <div className="font-semibold">{paidTarget.contract.customer.name}</div>
              <div className="text-gray-600">{paidTarget.invoiceNo}</div>
              <div className="text-gray-800 font-bold">청구금액: {Number(paidTarget.amount).toLocaleString('ko-KR')}원</div>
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
              <Button variant="outline" onClick={() => setPaidTarget(null)}>취소</Button>
              <Button variant="primary" loading={paidLoading} onClick={handlePaid}>
                수금 처리
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ─── 이미 발행된 청구서 미수 전환 ─── */}
      <Modal
        open={!!receivableTarget}
        title="미수금으로 전환"
        onClose={() => { setReceivableTarget(null); setReceivableInvoiceNo('') }}
      >
        {receivableTarget && (
          <div className="space-y-4">
            <div className="rounded-md bg-amber-50 p-3 text-sm text-amber-900">
              <div className="font-semibold">{receivableTarget.contract.customer.name}</div>
              <div className="mt-1 text-xs">
                {receivableTarget.contract.contractNo} · {receivableTarget.note ?? '청구 항목'} · {Number(receivableTarget.amount).toLocaleString('ko-KR')}원
              </div>
              <p className="mt-2 text-xs">
                이미 외부에서 청구서가 발행된 일정이면 청구서 번호를 입력하고 미수금으로 전환하세요.
              </p>
            </div>
            <div>
              <label className="form-label">청구서 번호 (선택)</label>
              <input
                className="form-input w-full"
                value={receivableInvoiceNo}
                onChange={(e) => setReceivableInvoiceNo(e.target.value)}
                placeholder="예: INV-202606-0001"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="outline" onClick={() => { setReceivableTarget(null); setReceivableInvoiceNo('') }}>
                취소
              </Button>
              <Button variant="primary" loading={receivableLoading} onClick={handleMoveToReceivable}>
                미수금으로 전환
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* ─── 청구서 취소 확인 ─── */}
      <ConfirmDialog
        open={!!cancelTarget}
        title="청구서 취소"
        message={`청구서 ${cancelTarget?.invoiceNo}를 취소하면 다시 '청구 예정' 상태로 돌아갑니다. 계속하시겠습니까?`}
        confirmLabel="청구서 취소"
        confirmVariant="danger"
        loading={cancelLoading}
        onClose={() => setCancelTarget(null)}
        onConfirm={handleCancelInvoice}
      />

      {/* ─── 청구 일정 삭제 확인 ─── */}
      <ConfirmDialog
        open={!!deleteTarget}
        title="청구 일정 삭제"
        message={`[${deleteTarget?.note ?? '청구 항목'}] ${Number(deleteTarget?.amount ?? 0).toLocaleString('ko-KR')}원 일정을 삭제합니다. 이 작업은 되돌릴 수 없습니다.`}
        confirmLabel="삭제"
        confirmVariant="danger"
        loading={deleteLoading}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
      />
    </div>
  )
}
