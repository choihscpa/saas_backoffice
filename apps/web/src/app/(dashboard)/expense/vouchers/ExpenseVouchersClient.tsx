'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { format } from 'date-fns'
import { useSearchParams } from 'next/navigation'
import { useCallback, useEffect, useState } from 'react'

type Voucher = {
  id: string
  voucherNo: string
  title: string
  period: string
  status: string
  totalAmount: string
  createdAt: string
  applicant: { name: string }
  items: Array<{ id: string; groupLabel: string | null; amount: string; quantity: number; expenseCategory: string | null; expenseMemo: string | null }>
}

function currentMonth() {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

export function ExpenseVouchersClient({ userRole = 'MEMBER' }: { userRole?: string }) {
  const isManager = userRole === 'MANAGER' || userRole === 'ADMIN'
  const searchParams = useSearchParams()
  const [period, setPeriod] = useState(() => searchParams.get('period') ?? currentMonth())
  const [userIdFilter, setUserIdFilter] = useState('')
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [vouchers, setVouchers] = useState<Voucher[]>([])
  const [loading, setLoading] = useState(true)
  const [generating, setGenerating] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [message, setMessage] = useState('')

  const fetchVouchers = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ period })
      if (userIdFilter) params.set('userId', userIdFilter)
      const res = await fetch(`/api/expense/vouchers?${params}`, { credentials: 'same-origin' })
      const json = await res.json()
      setVouchers(json.data ?? [])
    } finally {
      setLoading(false)
    }
  }, [period, userIdFilter])

  useEffect(() => { fetchVouchers() }, [fetchVouchers])

  useEffect(() => {
    if (!isManager) return
    fetch('/api/admin/users?page=1')
      .then((r) => r.json())
      .then((j) => setUsers((j.data ?? []).map((u: { id: string; name: string }) => ({ id: u.id, name: u.name }))))
      .catch(() => undefined)
  }, [isManager])

  async function generateVoucher() {
    setGenerating(true)
    setMessage('')
    try {
      const res = await fetch('/api/expense/vouchers/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ period, title: `${period} 경비청구` }),
      })
      const json = await res.json().catch(() => null) as { data?: { learnedRuleCount?: number }; error?: string } | null
      if (!res.ok) {
        setMessage(json?.error ?? '지출결의서 생성에 실패했습니다.')
        return
      }
      const learnedRuleCount = Number(json?.data?.learnedRuleCount ?? 0)
      setMessage(`지출결의서를 생성했습니다. 자동분류 규칙 ${learnedRuleCount.toLocaleString('ko-KR')}건을 반영했습니다.`)
      fetchVouchers()
    } finally {
      setGenerating(false)
    }
  }

  async function deleteVoucher(voucher: Voucher) {
    if (!['DRAFT', 'REJECTED'].includes(voucher.status)) {
      setMessage('제출, 승인, ERP 전송된 지출결의서는 삭제할 수 없습니다.')
      return
    }

    const ok = window.confirm(`${voucher.voucherNo} 지출결의서를 삭제할까요? 연결된 카드내역은 다시 분류 완료 상태로 돌아갑니다.`)
    if (!ok) return

    setDeleting(true)
    setMessage('')
    try {
      const res = await fetch(`/api/expense/vouchers/${voucher.id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setMessage(json.error ?? '지출결의서 삭제에 실패했습니다.')
        return
      }
      const restoredCount = Number(json.data?.restoredStatementCount ?? 0)
      setMessage(`지출결의서를 삭제했습니다. 카드내역 ${restoredCount.toLocaleString('ko-KR')}건을 다시 분류 완료 상태로 되돌렸습니다.`)
      fetchVouchers()
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">지출결의서</h1>
          <p className="mt-1 text-sm text-gray-500">분류 완료된 카드내역을 항목별로 묶어 결의서를 생성합니다.</p>
        </div>
        <div className="flex gap-2">
          <input type="month" className="form-input w-40" value={period} onChange={(e) => setPeriod(e.target.value)} />
          {isManager && users.length > 0 && (
            <select
              className="form-input w-32"
              value={userIdFilter}
              onChange={(e) => setUserIdFilter(e.target.value)}
              title="작성자 필터"
            >
              <option value="">전체 작성자</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>{u.name}</option>
              ))}
            </select>
          )}
          <Button variant="primary" loading={generating} onClick={generateVoucher}>결의서 생성</Button>
        </div>
      </div>

      {message && <div className="rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-700">{message}</div>}

      <div className="overflow-hidden rounded-md border border-gray-200 bg-white">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-36">결의서번호</th>
              <th>제목</th>
              <th className="w-24">상태</th>
              <th className="w-32 text-right">금액</th>
              <th className="w-28">작성자</th>
              <th className="w-28">작성일</th>
              <th className="w-24">처리</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="py-10 text-center text-gray-400">불러오는 중...</td></tr>}
            {!loading && vouchers.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-gray-400">지출결의서가 없습니다.</td></tr>}
            {!loading && vouchers.map((voucher) => (
              <tr key={voucher.id} className="align-top">
                <td className="font-mono text-xs">{voucher.voucherNo}</td>
                <td>
                  <div className="font-medium">{voucher.title || `${voucher.period} 경비청구`}</div>
                  <div className="mt-1 space-y-1">
                    {voucher.items.map((item) => (
                      <div key={item.id} className="text-xs text-gray-500">
                        {item.groupLabel ?? item.expenseCategory} · {item.quantity}건 · {Number(item.amount).toLocaleString('ko-KR')}원
                        {item.expenseMemo && <span className="ml-1 text-gray-400">· {item.expenseMemo}</span>}
                      </div>
                    ))}
                  </div>
                </td>
                <td><Badge variant="pending">{voucher.status}</Badge></td>
                <td className="text-right font-mono">{Number(voucher.totalAmount).toLocaleString('ko-KR')}원</td>
                <td className="text-xs">{voucher.applicant.name}</td>
                <td className="text-xs">{format(new Date(voucher.createdAt), 'yyyy.MM.dd')}</td>
                <td>
                  <Button
                    variant="danger"
                    size="sm"
                    disabled={deleting || !['DRAFT', 'REJECTED'].includes(voucher.status)}
                    onClick={() => deleteVoucher(voucher)}
                  >
                    삭제
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
