'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

type ApprovalRecord = {
  id: string
  step: number
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  comment: string | null
  decidedAt: string | null
  createdAt: string
  contract: {
    id: string
    contractNo: string
    contractType: 'BOOKKEEPING' | 'TAX_ADJUSTMENT' | 'SERVICE' | 'EXTERNAL_AUDIT' | 'VOLUNTARY_AUDIT'
    amount: string
    startDate: string
    endDate: string
    customer: { id: string; name: string }
    createdBy: { id: string; name: string }
  }
}

type Meta = { total: number; page: number; totalPages: number }

const TYPE_LABEL: Record<string, string> = {
  BOOKKEEPING: '기장대리',
  TAX_ADJUSTMENT: '세무조정',
  SERVICE: '용역',
  EXTERNAL_AUDIT: '외부감사',
  VOLUNTARY_AUDIT: '임의감사',
}

export function ApprovalsClient({ currentUserId }: { currentUserId: string }) {
  const toast = useToast()
  const [tab, setTab] = useState<'pending' | 'processed'>('pending')
  const [approvals, setApprovals] = useState<ApprovalRecord[]>([])
  const [meta, setMeta] = useState<Meta>({ total: 0, page: 1, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)

  // 반려 모달
  const [rejectTarget, setRejectTarget] = useState<ApprovalRecord | null>(null)
  const [rejectComment, setRejectComment] = useState('')
  const [processing, setProcessing] = useState(false)

  const fetchApprovals = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({ tab, page: String(page) })
      const res = await fetch(`/api/mypage/approvals?${params}`)
      const json = await res.json()
      setApprovals(json.data ?? [])
      setMeta(json.meta)
    } finally {
      setLoading(false)
    }
  }, [tab, page])

  useEffect(() => { fetchApprovals() }, [fetchApprovals])

  async function handleAction(
    approval: ApprovalRecord,
    action: 'APPROVE' | 'REJECT',
    comment?: string
  ) {
    setProcessing(true)
    try {
      const res = await fetch(
        `/api/ctc/contracts/${approval.contract.id}/approval/${approval.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action, comment }),
        }
      )
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? '처리 실패')
        return
      }
      toast.success(action === 'APPROVE' ? '승인되었습니다' : '반려되었습니다')
      setRejectTarget(null)
      setRejectComment('')
      fetchApprovals()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setProcessing(false)
    }
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">📬 결재 수신함</h1>

      {/* 탭 */}
      <div className="flex gap-0 border-b border-gray-200">
        {([['pending', '대기중'], ['processed', '처리완료']] as const).map(([key, label]) => (
          <button
            key={key}
            onClick={() => { setTab(key); setPage(1) }}
            className={`px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === key
                ? 'border-blue-700 text-blue-700'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {label}
            {key === 'pending' && meta.total > 0 && tab === 'pending' && (
              <span className="ml-1.5 rounded-full bg-amber-500 px-1.5 py-0.5 text-xs text-white">
                {meta.total}
              </span>
            )}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-md border border-gray-200 bg-white">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-32">계약번호</th>
              <th className="w-24">유형</th>
              <th>고객사</th>
              <th className="w-32 text-right">금액</th>
              <th className="w-44">계약기간</th>
              <th className="w-24">요청자</th>
              <th className="w-28">요청일</th>
              {tab === 'pending' && <th className="w-36">처리</th>}
              {tab === 'processed' && <th className="w-20">결과</th>}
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
            {!loading && approvals.length === 0 && (
              <tr>
                <td colSpan={8} className="py-10 text-center text-gray-400">
                  {tab === 'pending' ? '📬 대기 중인 결재가 없습니다' : '처리된 결재가 없습니다'}
                </td>
              </tr>
            )}
            {!loading && approvals.map((a) => (
              <tr key={a.id} className="hover:bg-gray-50">
                <td className="font-mono text-xs">
                  <Link
                    href={`/ctc/contract-draft/${a.contract.id}`}
                    className="text-blue-600 hover:underline"
                  >
                    {a.contract.contractNo}
                  </Link>
                </td>
                <td className="text-xs">{TYPE_LABEL[a.contract.contractType]}</td>
                <td className="font-medium">{a.contract.customer.name}</td>
                <td className="text-right font-mono text-sm">
                  {Number(a.contract.amount).toLocaleString('ko-KR')}원
                </td>
                <td className="text-xs">
                  {format(new Date(a.contract.startDate), 'yyyy.MM.dd', { locale: ko })}
                  {' ~ '}
                  {format(new Date(a.contract.endDate), 'yyyy.MM.dd', { locale: ko })}
                </td>
                <td className="text-xs">{a.contract.createdBy.name}</td>
                <td className="text-xs">
                  {format(new Date(a.createdAt), 'yyyy.MM.dd', { locale: ko })}
                </td>
                {tab === 'pending' && (
                  <td>
                    <div className="flex gap-1">
                      <Button
                        variant="primary"
                        size="sm"
                        onClick={() => handleAction(a, 'APPROVE')}
                        loading={processing}
                      >
                        승인
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        onClick={() => { setRejectTarget(a); setRejectComment('') }}
                      >
                        반려
                      </Button>
                    </div>
                  </td>
                )}
                {tab === 'processed' && (
                  <td>
                    {a.status === 'APPROVED' ? (
                      <Badge variant="approved">승인</Badge>
                    ) : (
                      <Badge variant="rejected">반려</Badge>
                    )}
                    {a.decidedAt && (
                      <div className="mt-0.5 text-xs text-gray-400">
                        {format(new Date(a.decidedAt), 'MM.dd HH:mm', { locale: ko })}
                      </div>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {meta.totalPages > 1 && (
        <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
      )}

      {/* 반려 사유 입력 모달 */}
      <Modal
        open={!!rejectTarget}
        title="반려 사유 입력"
        onClose={() => setRejectTarget(null)}
      >
        {rejectTarget && (
          <div className="space-y-4">
            <p className="text-sm text-gray-600">
              <strong>{rejectTarget.contract.contractNo}</strong> 계약을 반려합니다.
              반려 사유를 입력해주세요.
            </p>
            <textarea
              className="form-input min-h-24 w-full"
              placeholder="반려 사유를 입력하세요 (필수)"
              value={rejectComment}
              onChange={(e) => setRejectComment(e.target.value)}
            />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setRejectTarget(null)}>
                취소
              </Button>
              <Button
                variant="danger"
                loading={processing}
                onClick={() => {
                  if (!rejectComment.trim()) {
                    toast.error('반려 사유를 입력해주세요')
                    return
                  }
                  handleAction(rejectTarget, 'REJECT', rejectComment)
                }}
              >
                반려
              </Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  )
}
