'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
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
  contractType: 'BOOKKEEPING' | 'TAX_ADJUSTMENT' | 'SERVICE' | 'EXTERNAL_AUDIT'
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'PENDING_SIGN' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED'
  amount: string
  startDate: string
  endDate: string
  createdAt: string
  customer: { id: string; name: string }
  template: { id: string; name: string } | null
  createdBy: { id: string; name: string }
}

type Meta = { total: number; page: number; totalPages: number }

const TYPE_LABEL: Record<Contract['contractType'], string> = {
  BOOKKEEPING: '기장대리',
  TAX_ADJUSTMENT: '세무조정',
  SERVICE: '용역',
  EXTERNAL_AUDIT: '외부감사',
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

export function ContractsClient() {
  const toast = useToast()
  const [contracts, setContracts] = useState<Contract[]>([])
  const [meta, setMeta] = useState<Meta>({ total: 0, page: 1, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState('')
  const [filterStatus, setFilterStatus] = useState('')
  const [page, setPage] = useState(1)

  const fetchContracts = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        ...(search && { search }),
        ...(filterType && { contractType: filterType }),
        ...(filterStatus && { status: filterStatus }),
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
  }, [page, search, filterType, filterStatus, toast])

  useEffect(() => {
    fetchContracts()
  }, [fetchContracts])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold">📋 계약서 초안</h1>
        <Link href="/ctc/contract-draft/new">
          <Button variant="primary">+ 신규 계약</Button>
        </Link>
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
            ]}
          />
        </div>
        <div className="w-44">
          <Select
            placeholder="전체 상태"
            value={filterStatus}
            onChange={(e) => {
              setFilterStatus(e.target.value)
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
              <th className="w-28">작성자</th>
              <th className="w-28">작성일</th>
              <th className="w-24"></th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr>
                <td colSpan={9} className="py-10 text-center text-gray-400">
                  불러오는 중...
                </td>
              </tr>
            )}
            {!loading && contracts.length === 0 && (
              <tr>
                <td colSpan={9} className="py-10 text-center text-gray-400">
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
                  <td className="text-xs">{c.createdBy.name}</td>
                  <td className="text-xs">
                    {format(new Date(c.createdAt), 'yyyy.MM.dd', { locale: ko })}
                  </td>
                  <td>
                    <Link
                      href={`/ctc/contract-draft/${c.id}`}
                      className="text-blue-600 hover:underline"
                    >
                      상세
                    </Link>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {meta.totalPages > 1 && (
        <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
      )}
    </div>
  )
}
