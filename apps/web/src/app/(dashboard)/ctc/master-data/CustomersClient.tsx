'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { useToast } from '@/components/ui/Toast'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useCallback, useEffect, useState } from 'react'

type Customer = {
  id: string
  name: string
  bizRegNo: string
  representative: string
  contactName: string
  contactEmail: string
  contactPhone: string
  isActive: boolean
  createdAt: string
  _count: { contracts: number }
}

type CustomerDetail = Customer & {
  businessType?: string
  businessItem?: string
  address?: string
  website?: string
  memo?: string
}

type Meta = { total: number; page: number; totalPages: number }

function maskBizRegNo(no: string) {
  return no.replace(/(\d{3}-?)\d{2}(-?\d{5})/, '$1**$2')
}

export function CustomersClient() {
  const toast = useToast()
  const [customers, setCustomers] = useState<Customer[]>([])
  const [meta, setMeta] = useState<Meta>({ total: 0, page: 1, totalPages: 1 })
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [filterActive, setFilterActive] = useState('')
  const [page, setPage] = useState(1)

  const [createOpen, setCreateOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<CustomerDetail | null>(null)
  const [detailTarget, setDetailTarget] = useState<CustomerDetail | null>(null)

  const fetchCustomers = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        ...(search && { search }),
        ...(filterActive !== '' && { isActive: filterActive }),
      })
      const res = await fetch(`/api/ctc/customers?${params}`)
      const json = await res.json()
      setCustomers(json.data)
      setMeta(json.meta)
    } catch {
      toast.error('고객사 목록을 불러오지 못했습니다')
    } finally {
      setLoading(false)
    }
  }, [page, search, filterActive, toast])

  useEffect(() => { fetchCustomers() }, [fetchCustomers])

  async function loadDetail(id: string) {
    const res = await fetch(`/api/ctc/customers/${id}`)
    const json = await res.json()
    return json.data as CustomerDetail
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-lg font-bold text-gray-900">고객사 관리</h1>
          <p className="text-sm text-gray-500 mt-0.5">전체 {meta.total.toLocaleString()}개</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>+ 고객사 추가</Button>
      </div>

      {/* 필터 */}
      <div className="bg-white rounded-lg border border-gray-200 p-4 mb-4 flex flex-wrap gap-3">
        <div className="w-64">
          <input
            type="text"
            placeholder="고객사명 / 사업자번호 / 담당자 검색"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            className="form-input"
          />
        </div>
        <div className="w-36">
          <select
            value={filterActive}
            onChange={(e) => { setFilterActive(e.target.value); setPage(1) }}
            className="form-input bg-white"
          >
            <option value="">전체 상태</option>
            <option value="true">활성</option>
            <option value="false">비활성</option>
          </select>
        </div>
      </div>

      {/* 테이블 */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>고객사명</th>
              <th>사업자번호</th>
              <th>대표자</th>
              <th>담당자</th>
              <th>계약 수</th>
              <th>상태</th>
              <th>등록일</th>
              <th className="text-right">작업</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} className="py-12 text-center text-gray-400">불러오는 중...</td>
              </tr>
            ) : customers.length === 0 ? (
              <tr>
                <td colSpan={8} className="py-16 text-center">
                  <p className="text-gray-400 mb-3">📋 등록된 고객사가 없습니다</p>
                  <Button onClick={() => setCreateOpen(true)}>+ 첫 고객사 추가하기</Button>
                </td>
              </tr>
            ) : (
              customers.map((c) => (
                <tr key={c.id}>
                  <td>
                    <button
                      className="font-medium text-primary-800 hover:underline"
                      onClick={async () => {
                        const detail = await loadDetail(c.id)
                        setDetailTarget(detail)
                      }}
                    >
                      {c.name}
                    </button>
                  </td>
                  <td className="text-gray-500 text-xs">{maskBizRegNo(c.bizRegNo)}</td>
                  <td className="text-gray-600">{c.representative}</td>
                  <td>
                    <div className="text-sm">{c.contactName}</div>
                    <div className="text-xs text-gray-400">{c.contactPhone}</div>
                  </td>
                  <td className="text-center">{c._count.contracts}</td>
                  <td>
                    <Badge variant={c.isActive ? 'approved' : 'closed'}>
                      {c.isActive ? '활성' : '비활성'}
                    </Badge>
                  </td>
                  <td className="text-gray-500 text-xs">
                    {format(new Date(c.createdAt), 'yy.MM.dd', { locale: ko })}
                  </td>
                  <td className="text-right">
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={async () => {
                        const detail = await loadDetail(c.id)
                        setEditTarget(detail)
                      }}
                    >
                      수정
                    </Button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
      </div>

      {/* 생성 모달 */}
      <CustomerFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSuccess={() => { setCreateOpen(false); fetchCustomers() }}
      />

      {/* 수정 모달 */}
      {editTarget && (
        <CustomerFormModal
          open
          customer={editTarget}
          onClose={() => setEditTarget(null)}
          onSuccess={() => { setEditTarget(null); fetchCustomers() }}
        />
      )}

      {/* 상세 모달 */}
      {detailTarget && (
        <CustomerDetailModal
          customer={detailTarget}
          onClose={() => setDetailTarget(null)}
          onEdit={() => { setEditTarget(detailTarget); setDetailTarget(null) }}
        />
      )}
    </div>
  )
}

// ─── 고객사 폼 모달 (생성 / 수정 통합) ───────────────────────────────────────

type FormData = {
  name: string
  bizRegNo: string
  representative: string
  businessType: string
  businessItem: string
  contactName: string
  contactEmail: string
  contactPhone: string
  address: string
  website: string
  memo: string
}

function CustomerFormModal({
  open, onClose, onSuccess, customer,
}: {
  open: boolean
  onClose: () => void
  onSuccess: () => void
  customer?: CustomerDetail
}) {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [form, setForm] = useState<FormData>({
    name: customer?.name ?? '',
    bizRegNo: customer?.bizRegNo ?? '',
    representative: customer?.representative ?? '',
    businessType: customer?.businessType ?? '',
    businessItem: customer?.businessItem ?? '',
    contactName: customer?.contactName ?? '',
    contactEmail: customer?.contactEmail ?? '',
    contactPhone: customer?.contactPhone ?? '',
    address: customer?.address ?? '',
    website: customer?.website ?? '',
    memo: customer?.memo ?? '',
  })

  const set = (key: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }))

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrors({})
    setLoading(true)
    try {
      const url = customer ? `/api/ctc/customers/${customer.id}` : '/api/ctc/customers'
      const method = customer ? 'PATCH' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(form),
      })
      const data = await res.json()
      if (!res.ok) {
        if (data.error?.fieldErrors) {
          const errs: Record<string, string> = {}
          for (const [k, v] of Object.entries(data.error.fieldErrors)) {
            errs[k] = (v as string[])[0]
          }
          setErrors(errs)
        } else {
          toast.error(data.error ?? '저장에 실패했습니다')
        }
        return
      }
      toast.success(customer ? '고객사 정보가 수정되었습니다' : '고객사가 추가되었습니다')
      onSuccess()
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={customer ? '고객사 수정' : '고객사 추가'} size="lg">
      <form onSubmit={handleSubmit}>
        <div className="grid grid-cols-2 gap-4">
          <Input label="고객사명" required value={form.name} onChange={set('name')} error={errors.name} placeholder="예: (주)테크솔루션" />
          <Input label="사업자번호" required value={form.bizRegNo} onChange={set('bizRegNo')} error={errors.bizRegNo}
            placeholder="예: 123-45-67890" disabled={!!customer} />
          <Input label="대표자명" required value={form.representative} onChange={set('representative')} error={errors.representative} placeholder="예: 홍길동" />
          <Input label="업태" value={form.businessType} onChange={set('businessType')} placeholder="예: 제조업" />
          <Input label="종목" value={form.businessItem} onChange={set('businessItem')} placeholder="예: 소프트웨어 개발" />
          <Input label="주소" value={form.address} onChange={set('address')} placeholder="사업장 주소" />
          <Input label="담당자명" required value={form.contactName} onChange={set('contactName')} error={errors.contactName} placeholder="예: 김담당" />
          <Input label="담당자 이메일" type="email" required value={form.contactEmail} onChange={set('contactEmail')} error={errors.contactEmail} placeholder="예: manager@company.com" />
          <Input label="담당자 연락처" required value={form.contactPhone} onChange={set('contactPhone')} error={errors.contactPhone} placeholder="예: 010-1234-5678" />
          <Input label="웹사이트" value={form.website} onChange={set('website')} placeholder="예: https://company.com" />
        </div>
        <div className="mt-4">
          <label className="form-label">메모</label>
          <textarea
            value={form.memo}
            onChange={set('memo')}
            rows={3}
            className="form-input resize-none"
            placeholder="내부 메모 (선택사항)"
          />
        </div>
        <div className="flex justify-end gap-2 mt-6">
          <Button variant="outline" type="button" onClick={onClose}>취소</Button>
          <Button type="submit" loading={loading}>저장</Button>
        </div>
      </form>
    </Modal>
  )
}

// ─── 고객사 상세 모달 ──────────────────────────────────────────────────────────

function CustomerDetailModal({
  customer, onClose, onEdit,
}: {
  customer: CustomerDetail
  onClose: () => void
  onEdit: () => void
}) {
  const Row = ({ label, value }: { label: string; value?: string | null }) => (
    <div className="flex gap-4 py-2 border-b border-gray-50">
      <dt className="w-28 flex-shrink-0 text-xs text-gray-500">{label}</dt>
      <dd className="text-sm text-gray-900">{value || '-'}</dd>
    </div>
  )

  return (
    <Modal open onClose={onClose} title="고객사 상세" size="md">
      <dl>
        <Row label="고객사명" value={customer.name} />
        <Row label="사업자번호" value={maskBizRegNo(customer.bizRegNo)} />
        <Row label="대표자" value={customer.representative} />
        <Row label="업태" value={customer.businessType} />
        <Row label="종목" value={customer.businessItem} />
        <Row label="주소" value={customer.address} />
        <Row label="담당자" value={customer.contactName} />
        <Row label="담당자 이메일" value={customer.contactEmail} />
        <Row label="담당자 연락처" value={customer.contactPhone} />
        <Row label="웹사이트" value={customer.website} />
        <Row label="메모" value={customer.memo} />
        <Row label="계약 수" value={`${(customer as unknown as { _count: { contracts: number } })._count?.contracts ?? 0}건`} />
      </dl>
      <div className="flex justify-end gap-2 mt-4">
        <Button variant="outline" onClick={onClose}>닫기</Button>
        <Button onClick={onEdit}>수정</Button>
      </div>
    </Modal>
  )
}
