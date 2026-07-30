'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { useToast } from '@/components/ui/Toast'
import { format } from 'date-fns'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useMemo, useState } from 'react'

type Statement = {
  id: string
  cardCompany: string
  cardOwnerType: string
  cardLast4: string | null
  approvalNo: string | null
  usedAt: string
  merchantName: string
  amount: string
  expenseCategory: string | null
  expenseMemo: string | null
  status: string
}

type RequestRecipient = {
  id: string
  name: string
  email: string
  department: { name: string } | null
}

const CATEGORY_LABEL: Record<string, string> = {
  MEAL: '식대',
  TRANSPORT: '교통비',
  ENTERTAINMENT: '접대비',
  SUPPLIES: '소모품비',
  TRAVEL: '출장비',
  WELFARE: '복리후생비',
  COMMUNICATION: '통신비',
  EDUCATION: '교육훈련비',
  VEHICLE_MAINTENANCE: '차량유지비',
  COMMISSION: '지급수수료',
  OTHER: '기타',
}

const CARD_COMPANY_LABEL: Record<string, string> = {
  SHINHAN: '신한카드',
  HYUNDAI: '현대카드',
  BC: 'BC카드',
}

const STATUS_LABEL: Record<string, string> = {
  UNCLASSIFIED: '미분류',
  CLASSIFIED: '분류완료',
  PERSONAL_EXCLUDED: '개인사용',
  VOUCHERED: '결의서반영',
}

function currentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

function money(value: number | string) {
  return Number(value).toLocaleString('ko-KR')
}

function cardLabel(row: Statement) {
  const company = CARD_COMPANY_LABEL[row.cardCompany] ?? row.cardCompany
  const owner = row.cardOwnerType === 'CORPORATE' ? '법인' : '개인'
  return row.cardLast4 ? `${company} ${owner} 끝${row.cardLast4}` : `${company} ${owner}`
}

export function ExpenseClaimRequestClient() {
  const toast = useToast()
  const searchParams = useSearchParams()
  const [period, setPeriod] = useState(() => searchParams.get('period') ?? currentMonth())
  const [statements, setStatements] = useState<Statement[]>([])
  const [loading, setLoading] = useState(true)
  const [requestEmail, setRequestEmail] = useState('')
  const [selectedRecipientId, setSelectedRecipientId] = useState('')
  const [requestRecipients, setRequestRecipients] = useState<RequestRecipient[]>([])
  const [requestCc, setRequestCc] = useState('')
  const [requestMessage, setRequestMessage] = useState('')
  const [sending, setSending] = useState(false)

  const fetchStatements = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ period })
      const res = await fetch(`/api/expense/card-statements?${params.toString()}`, { credentials: 'same-origin' })
      const json = await res.json().catch(() => ({}))
      setStatements((json.data ?? []).filter((row: Statement) => row.status !== 'PERSONAL_EXCLUDED'))
    } finally {
      setLoading(false)
    }
  }, [period])

  useEffect(() => { fetchStatements() }, [fetchStatements])

  useEffect(() => {
    async function fetchRequestRecipients() {
      const res = await fetch('/api/expense/request-recipients', { credentials: 'same-origin' })
      const json = await res.json().catch(() => ({}))
      setRequestRecipients(json.data ?? [])
    }
    fetchRequestRecipients()
  }, [])

  const claimableStatements = useMemo(() => statements.filter((row) => row.expenseCategory), [statements])
  const unclassifiedCount = statements.filter((row) => !row.expenseCategory).length
  const totalAmount = claimableStatements.reduce((sum, row) => sum + Number(row.amount), 0)

  const categoryTotals = useMemo(() => {
    const map = new Map<string, { label: string; count: number; amount: number }>()
    claimableStatements.forEach((row) => {
      const key = row.expenseCategory ?? 'OTHER'
      const current = map.get(key) ?? { label: CATEGORY_LABEL[key] ?? key, count: 0, amount: 0 }
      current.count += 1
      current.amount += Number(row.amount)
      map.set(key, current)
    })
    return Array.from(map.entries()).map(([key, value]) => ({ key, ...value })).sort((a, b) => b.amount - a.amount)
  }, [claimableStatements])

  const cardTotals = useMemo(() => {
    const map = new Map<string, { label: string; count: number; amount: number }>()
    claimableStatements.forEach((row) => {
      const key = `${row.cardCompany}:${row.cardOwnerType}:${row.cardLast4 ?? ''}`
      const current = map.get(key) ?? { label: cardLabel(row), count: 0, amount: 0 }
      current.count += 1
      current.amount += Number(row.amount)
      map.set(key, current)
    })
    return Array.from(map.entries()).map(([key, value]) => ({ key, ...value })).sort((a, b) => b.amount - a.amount)
  }, [claimableStatements])

  async function sendRequest() {
    if (!requestEmail) {
      toast.warning('담당자 이메일을 입력하세요.')
      return
    }

    setSending(true)
    try {
      const res = await fetch('/api/expense/monthly/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          period,
          to: requestEmail,
          cc: requestCc || undefined,
          message: requestMessage || undefined,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(typeof json.error === 'string' ? json.error : '경비청구 요청 메일 발송에 실패했습니다.')
        return
      }
      toast.success('경비집계표를 첨부해 경비청구 요청 메일을 발송했습니다.')
    } catch {
      toast.error('경비청구 요청 메일 발송에 실패했습니다. 네트워크 상태를 확인하세요.')
    } finally {
      setSending(false)
    }
  }

  function selectRequestRecipient(recipientId: string) {
    setSelectedRecipientId(recipientId)
    const recipient = requestRecipients.find((item) => item.id === recipientId)
    if (recipient) setRequestEmail(recipient.email)
  }

  function downloadSummary() {
    window.location.href = `/api/expense/summary/export?period=${period}`
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">경비청구 요청메일</h1>
          <p className="mt-1 text-sm text-gray-500">청구월의 분류 내역을 확인한 뒤 담당자에게 경비청구 요청 메일을 보냅니다.</p>
        </div>
        <input type="month" className="form-input w-40" value={period} onChange={(event) => setPeriod(event.target.value)} />
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-4">
        <div className="rounded-md border border-gray-200 bg-white p-4">
          <div className="text-xs font-medium text-gray-500">청구대상</div>
          <div className="mt-2 text-xl font-bold text-gray-900">{claimableStatements.length.toLocaleString('ko-KR')}건</div>
        </div>
        <div className="rounded-md border border-gray-200 bg-white p-4">
          <div className="text-xs font-medium text-gray-500">청구금액</div>
          <div className="mt-2 text-xl font-bold text-gray-900">{money(totalAmount)}원</div>
        </div>
        <div className="rounded-md border border-gray-200 bg-white p-4">
          <div className="text-xs font-medium text-gray-500">미분류</div>
          <div className="mt-2 text-xl font-bold text-gray-900">{unclassifiedCount.toLocaleString('ko-KR')}건</div>
        </div>
        <div className="rounded-md border border-gray-200 bg-white p-4">
          <div className="text-xs font-medium text-gray-500">조회 내역</div>
          <div className="mt-2 text-xl font-bold text-gray-900">{statements.length.toLocaleString('ko-KR')}건</div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-md border border-gray-200 bg-white p-4">
          <div className="mb-3 text-sm font-semibold text-gray-900">분류별 청구 내역</div>
          <table className="data-table">
            <thead>
              <tr>
                <th>분류</th>
                <th className="w-24 text-right">건수</th>
                <th className="w-36 text-right">금액</th>
              </tr>
            </thead>
            <tbody>
              {categoryTotals.map((row) => (
                <tr key={row.key}>
                  <td>{row.label}</td>
                  <td className="text-right font-mono">{row.count}</td>
                  <td className="text-right font-mono">{money(row.amount)}원</td>
                </tr>
              ))}
              {!loading && categoryTotals.length === 0 && <tr><td colSpan={3} className="py-6 text-center text-gray-400">분류 완료 내역이 없습니다.</td></tr>}
            </tbody>
          </table>
        </div>

        <div className="rounded-md border border-gray-200 bg-white p-4">
          <div className="mb-3 text-sm font-semibold text-gray-900">카드별 청구 내역</div>
          <table className="data-table">
            <thead>
              <tr>
                <th>카드</th>
                <th className="w-24 text-right">건수</th>
                <th className="w-36 text-right">금액</th>
              </tr>
            </thead>
            <tbody>
              {cardTotals.map((row) => (
                <tr key={row.key}>
                  <td>{row.label}</td>
                  <td className="text-right font-mono">{row.count}</td>
                  <td className="text-right font-mono">{money(row.amount)}원</td>
                </tr>
              ))}
              {!loading && cardTotals.length === 0 && <tr><td colSpan={3} className="py-6 text-center text-gray-400">분류 완료 내역이 없습니다.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <div className="text-sm font-semibold text-gray-900">요청 메일 작성</div>
            <div className="mt-1 text-xs text-gray-500">집계표 엑셀 파일이 자동 첨부됩니다.</div>
          </div>
          <div className="flex gap-2">
            <Link href={`/expense/statements?period=${period}`}><Button variant="outline">카드내역 집계</Button></Link>
            <Button variant="outline" onClick={downloadSummary}>집계표 다운로드</Button>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
          <select className="form-input" value={selectedRecipientId} onChange={(event) => selectRequestRecipient(event.target.value)}>
            <option value="">담당자 선택</option>
            {requestRecipients.map((recipient) => (
              <option key={recipient.id} value={recipient.id}>
                {recipient.name}{recipient.department ? ` · ${recipient.department.name}` : ''} ({recipient.email})
              </option>
            ))}
          </select>
          <input
            className="form-input"
            type="email"
            placeholder="담당자 이메일"
            value={requestEmail}
            onChange={(event) => {
              setRequestEmail(event.target.value)
              setSelectedRecipientId('')
            }}
          />
          <input className="form-input" type="email" placeholder="참조 이메일" value={requestCc} onChange={(event) => setRequestCc(event.target.value)} />
        </div>
        <textarea className="form-input mt-2 min-h-20 w-full" placeholder="요청 메모" value={requestMessage} onChange={(event) => setRequestMessage(event.target.value)} />
        <div className="mt-3">
          <Button variant="primary" loading={sending} onClick={sendRequest}>경비청구 요청 발송</Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-md border border-gray-200 bg-white">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-24">사용일</th>
              <th className="w-36">카드</th>
              <th>사용처</th>
              <th className="w-28">분류</th>
              <th className="w-40">적요</th>
              <th className="w-32 text-right">금액</th>
              <th className="w-24">상태</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="py-10 text-center text-gray-400">불러오는 중...</td></tr>}
            {!loading && statements.map((row) => (
              <tr key={row.id}>
                <td className="text-xs">{format(new Date(row.usedAt), 'yyyy.MM.dd')}</td>
                <td className="text-xs">{cardLabel(row)}</td>
                <td>{row.merchantName}</td>
                <td>{row.expenseCategory ? CATEGORY_LABEL[row.expenseCategory] ?? row.expenseCategory : '미분류'}</td>
                <td className="text-xs text-gray-600">{row.expenseMemo ?? '-'}</td>
                <td className="text-right font-mono">{money(row.amount)}원</td>
                <td><Badge variant={row.status === 'UNCLASSIFIED' ? 'pending' : 'approved'}>{STATUS_LABEL[row.status] ?? row.status}</Badge></td>
              </tr>
            ))}
            {!loading && statements.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-gray-400">카드내역이 없습니다.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  )
}
