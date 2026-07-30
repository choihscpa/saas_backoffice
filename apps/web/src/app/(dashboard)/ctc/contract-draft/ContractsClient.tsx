'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { Pagination } from '@/components/ui/Pagination'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/Toast'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import Link from 'next/link'
import { useCallback, useEffect, useState } from 'react'

type Contract = {
  id: string
  contractNo: string
  contractType: 'BOOKKEEPING' | 'TAX_ADJUSTMENT' | 'SERVICE' | 'EXTERNAL_AUDIT' | 'VOLUNTARY_AUDIT'
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'PENDING_SIGN' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED'
  amount: string
  startDate: string
  endDate: string
  createdAt: string
  fiscalPeriod: { id: string; code: string; name: string } | null
  customer: { id: string; name: string }
  template: { id: string; name: string } | null
  createdBy: { id: string; name: string }
}

type Meta = { total: number; page: number; totalPages: number }

type FiscalPeriod = {
  id: string
  code: string
  name: string
  isDefault: boolean
}

const TYPE_LABEL: Record<Contract['contractType'], string> = {
  BOOKKEEPING: '기장대리',
  TAX_ADJUSTMENT: '세무조정',
  SERVICE: '용역',
  EXTERNAL_AUDIT: '외부감사',
  VOLUNTARY_AUDIT: '임의감사',
}

const STATUS_LABEL: Record<Contract['status'], string> = {
  DRAFT: '작성중',
  PENDING_APPROVAL: '결재대기',
  APPROVED: '승인',
  PENDING_SIGN: '날인대기',
  ACTIVE: '진행',
  EXPIRED: '종료',
  TERMINATED: '해지',
}

const STATUS_VARIANT: Record<
  Contract['status'],
  'draft' | 'pending' | 'approved' | 'active' | 'closed' | 'rejected'
> = {
  DRAFT: 'draft',
  PENDING_APPROVAL: 'pending',
  APPROVED: 'approved',
  PENDING_SIGN: 'pending',
  ACTIVE: 'active',
  EXPIRED: 'closed',
  TERMINATED: 'rejected',
}

function formatAmount(v: string) {
  return Number(v).toLocaleString('ko-KR') + '원'
}

type Props = { userRole: string; initialStatus?: Contract['status'] | '' }

export function ContractsClient({ userRole, initialStatus = '' }: Props) {
  const toast = useToast()
  const [contracts, setContracts] = useState<Contract[]>([])
  const [meta, setMeta] = useState<Meta>({ total: 0, page: 1, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState('')
  const [filterStatus, setFilterStatus] = useState(initialStatus)
  const [filterFiscalPeriod, setFilterFiscalPeriod] = useState('')
  const [fiscalPeriods, setFiscalPeriods] = useState<FiscalPeriod[]>([])
  const [filterUserId, setFilterUserId] = useState('')
  const [users, setUsers] = useState<{ id: string; name: string }[]>([])
  const [page, setPage] = useState(1)
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; contractNo: string } | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [fiscalPeriodSavingIds, setFiscalPeriodSavingIds] = useState<Set<string>>(new Set())

  const isAdmin = userRole === 'ADMIN'
  const canDelete = userRole === 'ADMIN' || userRole === 'MANAGER'
  const canChangeFiscalPeriod = userRole === 'ADMIN' || userRole === 'MANAGER'

  // ADMIN: 모든 상태 삭제 가능 / MANAGER: DRAFT만
  function isDeletable(status: Contract['status']) {
    if (isAdmin) return true
    return status === 'DRAFT'
  }

  const fetchContracts = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        ...(search && { search }),
        ...(filterType && { contractType: filterType }),
        ...(filterStatus && { status: filterStatus }),
        ...(filterFiscalPeriod && { fiscalPeriodId: filterFiscalPeriod }),
        ...(filterUserId && { userId: filterUserId }),
      })
      const res = await fetch(`/api/ctc/contracts?${params}`)
      const json = await res.json()
      setContracts(json.data)
      setMeta(json.meta)
    } catch {
      toast.error('계약 목록을 불러오지 못했습니다')
    } finally {
      setLoading(false)
    }
  }, [page, search, filterType, filterStatus, filterFiscalPeriod, filterUserId, toast])

  useEffect(() => {
    fetchContracts()
  }, [fetchContracts])

  useEffect(() => {
    async function loadFiscalPeriods() {
      const res = await fetch('/api/ctc/fiscal-periods')
      if (!res.ok) return
      const json = await res.json()
      const nextPeriods = json.data ?? []
      setFiscalPeriods(nextPeriods)
      const defaultPeriod = nextPeriods.find((period: FiscalPeriod) => period.isDefault)
      if (defaultPeriod && !initialStatus) setFilterFiscalPeriod(defaultPeriod.id)
    }
    loadFiscalPeriods()
  }, [initialStatus])

  useEffect(() => {
    if (!canChangeFiscalPeriod) return // MEMBER는 본인 것만 보므로 사용자 목록 불필요
    fetch('/api/admin/users?page=1&limit=100')
      .then((r) => r.json())
      .then((j) => setUsers((j.data ?? []).map((u: { id: string; name: string }) => ({ id: u.id, name: u.name }))))
      .catch(() => undefined)
  }, [canChangeFiscalPeriod])

  async function handleFiscalPeriodChange(contractId: string, fiscalPeriodId: string | null) {
    setFiscalPeriodSavingIds((prev) => new Set(prev).add(contractId))
    try {
      const res = await fetch(`/api/ctc/contracts/${contractId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fiscalPeriodId }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '회계기간 수정 실패')
        return
      }
      toast.success('회계기간이 수정되었습니다')
      await fetchContracts()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setFiscalPeriodSavingIds((prev) => {
        const next = new Set(prev)
        next.delete(contractId)
        return next
      })
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/ctc/contracts/${deleteTarget.id}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? '삭제 실패')
        return
      }
      toast.success('계약이 삭제되었습니다')
      setDeleteTarget(null)
      await fetchContracts()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">📋 계약서</h1>
        <div className="flex items-center gap-2">
          <Link href="/ctc/contract-draft?status=DRAFT">
            <Button variant="outline">작성중 계약</Button>
          </Link>
          <Link href="/ctc/contract-draft/new">
            <Button variant="primary">+ 신규 계약</Button>
          </Link>
        </div>
      </div>

      <div className="flex items-center gap-2 rounded-md border border-gray-200 bg-white p-3">
        <div className="flex-1">
          <Input
            placeholder="🔍 계약번호, 고객사명 검색"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(1)
            }}
          />
        </div>
        <div className="w-44">
          <Select
            placeholder="전체 유형"
            value={filterType}
            onChange={(e) => {
              setFilterType(e.target.value)
              setPage(1)
            }}
            options={[
              { value: 'BOOKKEEPING', label: '기장대리' },
              { value: 'TAX_ADJUSTMENT', label: '세무조정' },
              { value: 'SERVICE', label: '용역' },
              { value: 'EXTERNAL_AUDIT', label: '외부감사' },
              { value: 'VOLUNTARY_AUDIT', label: '임의감사' },
            ]}
          />
        </div>
        <div className="w-44">
          <Select
            placeholder="전체 상태"
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value as Contract['status'] | '')
              setPage(1)
            }}
            options={[
              { value: 'DRAFT', label: '작성중' },
              { value: 'PENDING_APPROVAL', label: '결재대기' },
              { value: 'APPROVED', label: '승인' },
              { value: 'ACTIVE', label: '진행' },
              { value: 'EXPIRED', label: '종료' },
              { value: 'TERMINATED', label: '해지' },
            ]}
          />
        </div>
        <div className="w-52">
          <Select
            placeholder="전체 회계기간"
            value={filterFiscalPeriod}
            onChange={(e) => {
              setFilterFiscalPeriod(e.target.value)
              setPage(1)
            }}
            options={fiscalPeriods.map((period) => ({
              value: period.id,
              label: `${period.name} (${period.code})`,
            }))}
          />
        </div>
        {canChangeFiscalPeriod && users.length > 0 && (
          <div className="w-36">
            <Select
              placeholder="전체 작성자"
              value={filterUserId}
              onChange={(e) => { setFilterUserId(e.target.value); setPage(1) }}
              options={users.map((u) => ({ value: u.id, label: u.name }))}
            />
          </div>
        )}
      </div>

      <div className="overflow-hidden rounded-md border border-gray-200 bg-white">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-32">계약번호</th>
              <th className="w-24">유형</th>
              <th>고객사</th>
              <th className="w-24">상태</th>
              <th className="w-32 text-right">계약금액</th>
              <th className="w-44">계약기간</th>
              <th className="w-24">회계기간</th>
              <th className="w-28">작성자</th>
              <th className="w-28">작성일</th>
              <th className="w-24"></th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={10} className="py-10 text-center text-gray-400">
                  불러오는 중...
                </td>
              </tr>
            )}
            {!loading && contracts.length === 0 && (
              <tr>
                <td colSpan={10} className="py-10 text-center text-gray-400">
                  📋 등록된 계약이 없습니다
                </td>
              </tr>
            )}
            {!loading &&
              contracts.map((c) => (
                <tr key={c.id} className="hover:bg-gray-50">
                  <td className="font-mono text-xs">{c.contractNo}</td>
                  <td>{TYPE_LABEL[c.contractType]}</td>
                  <td>
                    <div className="font-medium">{c.customer.name}</div>
                    {c.template && (
                      <div className="text-xs text-gray-500">{c.template.name}</div>
                    )}
                  </td>
                  <td>
                    <Badge variant={STATUS_VARIANT[c.status]}>{STATUS_LABEL[c.status]}</Badge>
                  </td>
                  <td className="text-right font-mono">{formatAmount(c.amount)}</td>
                  <td className="text-xs">
                    {format(new Date(c.startDate), 'yyyy.MM.dd', { locale: ko })}
                    <br />~ {format(new Date(c.endDate), 'yyyy.MM.dd', { locale: ko })}
                  </td>
                  <td className="text-xs">
                    {canChangeFiscalPeriod ? (
                      <select
                        className="form-input py-0.5 text-xs w-28"
                        value={c.fiscalPeriod?.id ?? ''}
                        disabled={fiscalPeriodSavingIds.has(c.id)}
                        onChange={(e) => void handleFiscalPeriodChange(c.id, e.target.value || null)}
                        title="회계기간 변경"
                      >
                        <option value="">날짜 기준</option>
                        {fiscalPeriods.map((p) => (
                          <option key={p.id} value={p.id}>{p.code}</option>
                        ))}
                      </select>
                    ) : (
                      <span className="text-gray-500">{c.fiscalPeriod?.code ?? '날짜 기준'}</span>
                    )}
                  </td>
                  <td className="text-xs">{c.createdBy.name}</td>
                  <td className="text-xs">
                    {format(new Date(c.createdAt), 'yyyy.MM.dd', { locale: ko })}
                  </td>
                  <td>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/ctc/contract-draft/${c.id}`}
                        className="text-blue-600 hover:underline text-sm"
                      >
                        {c.status === 'DRAFT' ? '이어서 작성' : '상세'}
                      </Link>
                      {canDelete && isDeletable(c.status) && (
                        <button
                          onClick={() => setDeleteTarget({ id: c.id, contractNo: c.contractNo })}
                          className="text-xs text-red-500 hover:text-red-700 hover:underline"
                        >
                          삭제
                        </button>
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

      <ConfirmDialog
        open={!!deleteTarget}
        title="계약 삭제"
        message={
          deleteTarget
            ? contracts.find((c) => c.id === deleteTarget.id)?.status !== 'DRAFT'
              ? `⚠️ [${deleteTarget.contractNo}] 계약은 확정된 계약입니다.\n삭제 시 복구할 수 없으며 관련 청구 일정도 함께 삭제됩니다.\n정말 삭제하시겠습니까?`
              : `[${deleteTarget.contractNo}] 계약을 삭제하시겠습니까?\n삭제 후 복구되지 않습니다.`
            : ''
        }
        confirmLabel={deleting ? '삭제 중...' : '삭제'}
        confirmVariant="danger"
        onConfirm={handleDelete}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  )
}
