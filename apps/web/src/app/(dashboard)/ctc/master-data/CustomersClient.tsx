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
  ownershipType: 'OWN' | 'OTHER_ACCOUNTANT'
  name: string
  bizRegNo: string | null
  representative: string | null
  externalAccountantName: string | null
  contactName: string | null
  contactTitle: string | null
  contactEmail: string | null
  contactPhone: string | null
  isActive: boolean
  createdAt: string
  _count: { contracts: number }
}

type CustomerDetail = Customer & {
  businessType?: string
  businessItem?: string
  taxInvoiceContact?: string
  taxInvoiceEmail?: string
  address?: string
  website?: string
  memo?: string
}

type Meta = { total: number; page: number; totalPages: number }

function maskBizRegNo(no: string | null) {
  if (!no) return '-'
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
  const [deactivateTarget, setDeactivateTarget] = useState<Customer | null>(null)
  const [deactivateLoading, setDeactivateLoading] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Customer | null>(null)
  const [deleteLoading, setDeleteLoading] = useState(false)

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
      if (!res.ok) {
        toast.error('고객사 목록을 불러오지 못했습니다')
        return
      }
      setCustomers(json.data ?? [])
      setMeta(json.meta ?? { total: 0, page: 1, totalPages: 1 })
    } catch {
      toast.error('고객사 목록을 불러오지 못했습니다')
    } finally {
      setLoading(false)
    }
  }, [page, search, filterActive, toast])

  useEffect(() => { fetchCustomers() }, [fetchCustomers])

  async function handleDeactivate() {
    if (!deactivateTarget) return
    setDeactivateLoading(true)
    try {
      const res = await fetch(`/api/ctc/customers/${deactivateTarget.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !deactivateTarget.isActive }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error ?? '처리에 실패했습니다')
        return
      }
      toast.success(deactivateTarget.isActive ? '고객사가 비활성화되었습니다' : '고객사가 활성화되었습니다')
      setDeactivateTarget(null)
      fetchCustomers()
    } finally {
      setDeactivateLoading(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleteLoading(true)
    try {
      const res = await fetch(`/api/ctc/customers/${deleteTarget.id}`, { method: 'DELETE' })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error ?? '삭제에 실패했습니다')
        return
      }
      toast.success('고객사가 삭제되었습니다')
      setDeleteTarget(null)
      fetchCustomers()
    } finally {
      setDeleteLoading(false)
    }
  }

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
              <th>구분</th>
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
                <td colSpan={9} className="py-12 text-center text-gray-400">불러오는 중...</td>
              </tr>
            ) : customers.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-16 text-center">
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
                  <td>
                    <Badge variant={c.ownershipType === 'OWN' ? 'active' : 'pending'}>
                      {c.ownershipType === 'OWN' ? '내 거래처' : '타회계사'}
                    </Badge>
                    {c.externalAccountantName && (
                      <div className="mt-1 text-xs text-gray-500">{c.externalAccountantName}</div>
                    )}
                  </td>
                  <td className="text-gray-500 text-xs">{maskBizRegNo(c.bizRegNo)}</td>
                  <td className="text-gray-600">{c.representative ?? '-'}</td>
                  <td>
                    <div className="text-sm">{c.contactName ?? '-'}</div>
                    {c.contactTitle && <div className="text-xs text-gray-500">{c.contactTitle}</div>}
                    {c.contactPhone && <div className="text-xs text-gray-400">{c.contactPhone}</div>}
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
                    <div className="flex justify-end gap-1">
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
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                        onClick={() => setDeactivateTarget(c)}
                      >
                        {c.isActive ? '비활성화' : '활성화'}
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-red-600 hover:text-red-700 hover:bg-red-50"
                        onClick={() => setDeleteTarget(c)}
                      >
                        삭제
                      </Button>
                    </div>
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

      {/* 비활성화/활성화 확인 모달 */}
      {deactivateTarget && (
        <Modal open onClose={() => setDeactivateTarget(null)} title={deactivateTarget.isActive ? '고객사 비활성화' : '고객사 활성화'} size="sm">
          <p className="text-sm text-gray-700">
            <span className="font-semibold">{deactivateTarget.name}</span>을(를){' '}
            {deactivateTarget.isActive ? '비활성화' : '활성화'}하시겠습니까?
          </p>
          {deactivateTarget.isActive && (
            <p className="mt-2 text-xs text-gray-500 bg-gray-50 rounded px-3 py-2">
              비활성화된 고객사는 계약 작성 시 선택할 수 없습니다. 기존 계약 데이터는 유지됩니다.
            </p>
          )}
          <div className="flex justify-end gap-2 mt-6">
            <Button variant="outline" onClick={() => setDeactivateTarget(null)}>취소</Button>
            <Button
              variant={deactivateTarget.isActive ? 'secondary' : 'primary'}
              loading={deactivateLoading}
              onClick={handleDeactivate}
            >
              {deactivateTarget.isActive ? '비활성화' : '활성화'}
            </Button>
          </div>
        </Modal>
      )}

      {/* 삭제 확인 모달 */}
      {deleteTarget && (
        <Modal open onClose={() => setDeleteTarget(null)} title="고객사 삭제" size="sm">
          <p className="text-sm text-gray-700">
            <span className="font-semibold">{deleteTarget.name}</span>을(를) 영구 삭제하시겠습니까?
          </p>
          <p className="mt-2 text-xs text-red-600 bg-red-50 rounded px-3 py-2">
            삭제된 데이터는 복구할 수 없습니다. 연결된 계약이 있으면 삭제되지 않습니다.
          </p>
          <div className="flex justify-end gap-2 mt-6">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>취소</Button>
            <Button variant="danger" loading={deleteLoading} onClick={handleDelete}>
              삭제
            </Button>
          </div>
        </Modal>
      )}
    </div>
  )
}

// ─── 고객사 폼 모달 (생성 / 수정 통합) ───────────────────────────────────────

type FormData = {
  ownershipType: 'OWN' | 'OTHER_ACCOUNTANT'
  name: string
  bizRegNo: string
  representative: string
  businessType: string
  businessItem: string
  externalAccountantName: string
  contactName: string
  contactTitle: string
  contactEmail: string
  contactPhone: string
  taxInvoiceContact: string
  taxInvoiceEmail: string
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
    ownershipType: customer?.ownershipType ?? 'OWN',
    name: customer?.name ?? '',
    bizRegNo: customer?.bizRegNo ?? '',
    representative: customer?.representative ?? '',
    businessType: customer?.businessType ?? '',
    businessItem: customer?.businessItem ?? '',
    externalAccountantName: customer?.externalAccountantName ?? '',
    contactName: customer?.contactName ?? '',
    contactTitle: customer?.contactTitle ?? '',
    contactEmail: customer?.contactEmail ?? '',
    contactPhone: customer?.contactPhone ?? '',
    taxInvoiceContact: customer?.taxInvoiceContact ?? '',
    taxInvoiceEmail: customer?.taxInvoiceEmail ?? '',
    address: customer?.address ?? '',
    website: customer?.website ?? '',
    memo: customer?.memo ?? '',
  })

  const set = (key: keyof FormData) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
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
          <div className="col-span-2">
            <label className="form-label">거래처 구분</label>
            <select className="form-input bg-white" value={form.ownershipType} onChange={set('ownershipType')}>
              <option value="OWN">내 거래처</option>
              <option value="OTHER_ACCOUNTANT">타회계사 거래처</option>
            </select>
          </div>
          <Input label="고객사명" required value={form.name} onChange={set('name')} error={errors.name} placeholder="예: (주)테크솔루션" />
          {form.ownershipType === 'OTHER_ACCOUNTANT' ? (
            <Input label="담당회계사" required value={form.externalAccountantName} onChange={set('externalAccountantName')} error={errors.externalAccountantName} placeholder="예: 김회계사" />
          ) : (
            <>
              <Input label="사업자번호" required value={form.bizRegNo} onChange={set('bizRegNo')} error={errors.bizRegNo}
                placeholder="예: 123-45-67890" disabled={!!customer && !!customer.bizRegNo} />
              <Input label="대표자명" required value={form.representative} onChange={set('representative')} error={errors.representative} placeholder="예: 홍길동" />
              <Input label="업태" value={form.businessType} onChange={set('businessType')} placeholder="예: 제조업" />
              <Input label="종목" value={form.businessItem} onChange={set('businessItem')} placeholder="예: 소프트웨어 개발" />
              <Input label="주소" value={form.address} onChange={set('address')} placeholder="사업장 주소" />
              <Input label="담당자명" required value={form.contactName} onChange={set('contactName')} error={errors.contactName} placeholder="예: 김담당" />
              <Input label="담당자 직위" value={form.contactTitle} onChange={set('contactTitle')} error={errors.contactTitle} placeholder="예: 부장" />
              <Input label="담당자 이메일" type="email" required value={form.contactEmail} onChange={set('contactEmail')} error={errors.contactEmail} placeholder="예: manager@company.com" />
              <Input label="담당자 연락처" required value={form.contactPhone} onChange={set('contactPhone')} error={errors.contactPhone} placeholder="예: 010-1234-5678" />
              <Input label="웹사이트" value={form.website} onChange={set('website')} placeholder="예: https://company.com" />
            </>
          )}
        </div>
        {form.ownershipType === 'OWN' && <div className="mt-4 pt-4 border-t border-gray-100">
          <p className="text-xs font-medium text-gray-500 mb-3">세금계산서 수신 정보</p>
          <div className="grid grid-cols-2 gap-4">
            <Input label="세금계산서 담당자" value={form.taxInvoiceContact} onChange={set('taxInvoiceContact')} error={errors.taxInvoiceContact} placeholder="예: 이경리" />
            <Input label="청구서 수신 이메일" type="email" value={form.taxInvoiceEmail} onChange={set('taxInvoiceEmail')} error={errors.taxInvoiceEmail} placeholder="예: billing@company.com" />
          </div>
        </div>}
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
        <Row label="거래처 구분" value={customer.ownershipType === 'OWN' ? '내 거래처' : '타회계사 거래처'} />
        <Row label="고객사명" value={customer.name} />
        {customer.ownershipType === 'OTHER_ACCOUNTANT' && (
          <Row label="담당회계사" value={customer.externalAccountantName} />
        )}
        <Row label="사업자번호" value={maskBizRegNo(customer.bizRegNo)} />
        <Row label="대표자" value={customer.representative} />
        <Row label="업태" value={customer.businessType} />
        <Row label="종목" value={customer.businessItem} />
        <Row label="주소" value={customer.address} />
        <Row label="담당자" value={customer.contactName} />
        <Row label="담당자 직위" value={customer.contactTitle} />
        <Row label="담당자 이메일" value={customer.contactEmail} />
        <Row label="담당자 연락처" value={customer.contactPhone} />
        <Row label="세금계산서 담당자" value={customer.taxInvoiceContact} />
        <Row label="청구서 수신 이메일" value={customer.taxInvoiceEmail} />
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
