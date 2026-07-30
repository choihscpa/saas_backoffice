'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Pagination } from '@/components/ui/Pagination'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

type ApprovalEntry = {
  id: string
  step: number
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  approver: { id: string; name: string }
  decidedAt: string | null
}

type Contract = {
  id: string
  contractNo: string
  contractType: 'BOOKKEEPING' | 'TAX_ADJUSTMENT' | 'SERVICE' | 'EXTERNAL_AUDIT' | 'VOLUNTARY_AUDIT'
  amount: string
  startDate: string
  endDate: string
  createdAt: string
  customer: { id: string; name: string }
  createdBy: { id: string; name: string }
  approvals: ApprovalEntry[]
}

type Meta = { total: number; page: number; totalPages: number }

const TYPE_LABEL: Record<Contract['contractType'], string> = {
  BOOKKEEPING: '기장대리',
  TAX_ADJUSTMENT: '세무조정',
  SERVICE: '용역',
  EXTERNAL_AUDIT: '외부감사',
  VOLUNTARY_AUDIT: '임의감사',
}

const APPROVAL_STATUS_ICON: Record<ApprovalEntry['status'], string> = {
  PENDING: '🟡',
  APPROVED: '✅',
  REJECTED: '❌',
}

function ApprovalStepper({ approvals, currentUserId }: { approvals: ApprovalEntry[]; currentUserId: string }) {
  return (
    <div className="flex items-center gap-1">
      {approvals.map((a, idx) => {
        const isMine = a.approver.id === currentUserId
        return (
          <span key={a.id} className="flex items-center gap-1 text-xs">
            {idx > 0 && <span className="text-gray-300">→</span>}
            <span
              title={`${a.approver.name} (${a.status})`}
              className={isMine ? 'font-semibold text-blue-700' : 'text-gray-600'}
            >
              {APPROVAL_STATUS_ICON[a.status]} {a.approver.name}
            </span>
          </span>
        )
      })}
    </div>
  )
}

type Props = {
  currentUserId: string
  isManager: boolean
}

export function ApprovalListClient({ currentUserId, isManager }: Props) {
  const [contracts, setContracts] = useState<Contract[]>([])
  const [meta, setMeta] = useState<Meta>({ total: 0, page: 1, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [myPendingOnly, setMyPendingOnly] = useState(false)
  const [page, setPage] = useState(1)

  const fetchContracts = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        ...(myPendingOnly && { myPending: 'true' }),
      })
      const res = await fetch(`/api/ctc/approvals?${params}`)
      const json = await res.json()
      setContracts(json.data ?? [])
      setMeta(json.meta)
    } finally {
      setLoading(false)
    }
  }, [page, myPendingOnly])

  useEffect(() => { fetchContracts() }, [fetchContracts])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">✅ 계약 결재</h1>
        <div className="flex items-center gap-2">
          <label className="flex items-center gap-1.5 text-sm text-gray-600 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={myPendingOnly}
              onChange={(e) => { setMyPendingOnly(e.target.checked); setPage(1) }}
              className="rounded border-gray-300"
            />
            내가 결재해야 하는 것만
          </label>
        </div>
      </div>

      <div className="overflow-hidden rounded-md border border-gray-200 bg-white">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-32">계약번호</th>
              <th className="w-24">유형</th>
              <th>고객사</th>
              <th className="w-32 text-right">금액</th>
              <th>결재선</th>
              <th className="w-28">요청자</th>
              <th className="w-28">요청일</th>
              <th className="w-20"></th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-gray-400">
                  불러오는 중...
                </td>
              </tr>
            )}
            {!loading && contracts.length === 0 && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-gray-400">
                  ✅ 결재 대기 중인 계약이 없습니다
                </td>
              </tr>
            )}
            {!loading && contracts.map((c) => {
              const myApproval = c.approvals.find(
                (a) => a.approver.id === currentUserId && a.status === 'PENDING'
              )
              return (
                <tr
                  key={c.id}
                  className={myApproval ? 'bg-amber-50 hover:bg-amber-100' : 'hover:bg-gray-50'}
                >
                  <td className="font-mono text-xs">{c.contractNo}</td>
                  <td>{TYPE_LABEL[c.contractType]}</td>
                  <td className="font-medium">{c.customer.name}</td>
                  <td className="text-right font-mono text-sm">
                    {Number(c.amount).toLocaleString('ko-KR')}원
                  </td>
                  <td>
                    <ApprovalStepper approvals={c.approvals} currentUserId={currentUserId} />
                    {myApproval && (
                      <Badge variant="pending" className="mt-1 text-xs">내 결재 차례</Badge>
                    )}
                  </td>
                  <td className="text-xs">{c.createdBy.name}</td>
                  <td className="text-xs">
                    {format(new Date(c.createdAt), 'yyyy.MM.dd', { locale: ko })}
                  </td>
                  <td>
                    <Link
                      href={`/ctc/contract-draft/${c.id}`}
                      className="text-blue-600 hover:underline text-sm"
                    >
                      상세
                    </Link>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>

      {meta.totalPages > 1 && (
        <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
      )}
    </div>
  )
}
