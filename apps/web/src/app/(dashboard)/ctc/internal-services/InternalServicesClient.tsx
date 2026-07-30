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

type Status = 'IN_PROGRESS' | 'BILLED' | 'SETTLED' | 'CANCELLED'

type Customer = {
  id: string
  name: string
  ownershipType: 'OWN' | 'OTHER_ACCOUNTANT'
  externalAccountantName: string | null
}

type InternalService = {
  id: string
  requestingCompanyName: string
  targetCompanyName: string
  serviceName: string | null
  externalAccountantName: string | null
  serviceStartDate: string
  serviceEndDate: string
  settlementAmount: string
  status: Status
  memo: string | null
  customer: Customer | null
  createdBy: { id: string; name: string }
}

type FormState = {
  customerId: string
  requestingCompanyName: string
  targetCompanyName: string
  serviceName: string
  externalAccountantName: string
  serviceStartDate: string
  serviceEndDate: string
  settlementAmount: string
  status: Status
  memo: string
}

type Meta = { total: number; page: number; totalPages: number }

const STATUS_LABEL: Record<Status, string> = {
  IN_PROGRESS: '진행중',
  BILLED: '청구',
  SETTLED: '정산완료',
  CANCELLED: '취소',
}

const STATUS_VARIANT: Record<Status, 'pending' | 'active' | 'approved' | 'closed'> = {
  IN_PROGRESS: 'pending',
  BILLED: 'active',
  SETTLED: 'approved',
  CANCELLED: 'closed',
}

const EMPTY_FORM: FormState = {
  customerId: '',
  requestingCompanyName: '',
  targetCompanyName: '',
  serviceName: '',
  externalAccountantName: '',
  serviceStartDate: format(new Date(), 'yyyy-MM-dd'),
  serviceEndDate: format(new Date(), 'yyyy-MM-dd'),
  settlementAmount: '',
  status: 'IN_PROGRESS',
  memo: '',
}

function money(value: number | string | null) {
  return Number(value ?? 0).toLocaleString('ko-KR')
}

function parseMoney(value: string) {
  return Number(value.replace(/,/g, '')) || 0
}

function formatMoneyInput(value: string) {
  const digits = value.replace(/[^\d]/g, '')
  return digits ? Number(digits).toLocaleString('ko-KR') : ''
}

function toForm(row: InternalService): FormState {
  return {
    customerId: row.customer?.id ?? '',
    requestingCompanyName: row.requestingCompanyName,
    targetCompanyName: row.targetCompanyName,
    serviceName: row.serviceName ?? '',
    externalAccountantName: row.externalAccountantName ?? row.customer?.externalAccountantName ?? '',
    serviceStartDate: row.serviceStartDate.substring(0, 10),
    serviceEndDate: row.serviceEndDate.substring(0, 10),
    settlementAmount: money(row.settlementAmount),
    status: row.status,
    memo: row.memo ?? '',
  }
}

export function InternalServicesClient({ userRole }: { userRole: string }) {
  const toast = useToast()
  const [rows, setRows] = useState<InternalService[]>([])
  const [customers, setCustomers] = useState<Customer[]>([])
  const [meta, setMeta] = useState<Meta>({ total: 0, page: 1, totalPages: 1 })
  const [summary, setSummary] = useState({ count: 0, totalAmount: 0 })
  const [page, setPage] = useState(1)
  const [search, setSearch] = useState('')
  const [searchInput, setSearchInput] = useState('')
  const [status, setStatus] = useState('')
  const [loading, setLoading] = useState(true)
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<InternalService | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<InternalService | null>(null)
  const [deleting, setDeleting] = useState(false)

  const canDelete = userRole === 'ADMIN' || userRole === 'MANAGER'

  const fetchRows = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        ...(search && { search }),
        ...(status && { status }),
      })
      const res = await fetch(`/api/ctc/internal-services?${params}`)
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? '내부용역 목록을 불러오지 못했습니다')
        return
      }
      setRows(json.data ?? [])
      setSummary(json.summary ?? { count: 0, totalAmount: 0 })
      setMeta(json.meta ?? { total: 0, page: 1, totalPages: 1 })
    } finally {
      setLoading(false)
    }
  }, [page, search, status, toast])

  useEffect(() => { fetchRows() }, [fetchRows])

  useEffect(() => {
    fetch('/api/ctc/customers?limit=100&isActive=true')
      .then((r) => r.json())
      .then((j) => setCustomers((j.data ?? []).map((c: Customer) => ({
        id: c.id,
        name: c.name,
        ownershipType: c.ownershipType,
        externalAccountantName: c.externalAccountantName,
      }))))
      .catch(() => undefined)
  }, [])

  function openCreate() {
    setEditing(null)
    setForm(EMPTY_FORM)
    setFormOpen(true)
  }

  function openEdit(row: InternalService) {
    setEditing(row)
    setForm(toForm(row))
    setFormOpen(true)
  }

  async function handleSave() {
    if (!form.requestingCompanyName.trim()) { toast.error('의뢰회사를 입력하세요'); return }
    if (!form.targetCompanyName.trim()) { toast.error('평가대상회사를 입력하세요'); return }
    if (parseMoney(form.settlementAmount) <= 0) { toast.error('내부정산금액을 입력하세요'); return }

    setSaving(true)
    try {
      const res = await fetch(editing ? `/api/ctc/internal-services/${editing.id}` : '/api/ctc/internal-services', {
        method: editing ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerId: form.customerId || null,
          requestingCompanyName: form.requestingCompanyName,
          targetCompanyName: form.targetCompanyName,
          serviceName: form.serviceName || null,
          externalAccountantName: form.externalAccountantName || null,
          serviceStartDate: form.serviceStartDate,
          serviceEndDate: form.serviceEndDate,
          settlementAmount: parseMoney(form.settlementAmount),
          status: form.status,
          memo: form.memo || null,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '저장 실패')
        return
      }
      toast.success(editing ? '내부용역이 수정되었습니다' : '내부용역이 등록되었습니다')
      setFormOpen(false)
      await fetchRows()
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const res = await fetch(`/api/ctc/internal-services/${deleteTarget.id}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? '삭제 실패')
        return
      }
      toast.success('내부용역이 삭제되었습니다')
      setDeleteTarget(null)
      await fetchRows()
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">내부용역리스트</h1>
          <p className="mt-1 text-sm text-gray-500">
            계약 없이 내부정산이 필요한 의뢰회사·평가대상회사·용역기간·정산금액을 관리합니다.
          </p>
        </div>
        <Button variant="primary" onClick={openCreate}>+ 내부용역 추가</Button>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-md border border-gray-200 bg-white p-4">
          <div className="text-xs font-medium text-gray-500">관리 건수</div>
          <div className="mt-2 text-xl font-bold">{summary.count.toLocaleString('ko-KR')}건</div>
        </div>
        <div className="rounded-md border border-gray-200 bg-white p-4">
          <div className="text-xs font-medium text-gray-500">내부정산금액</div>
          <div className="mt-2 text-xl font-bold">{money(summary.totalAmount)}원</div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        <form
          className="flex gap-2"
          onSubmit={(e) => { e.preventDefault(); setSearch(searchInput); setPage(1) }}
        >
          <input
            className="form-input w-72"
            placeholder="의뢰회사·평가대상회사·회계사 검색"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
          <Button type="submit" variant="outline" size="sm">검색</Button>
        </form>
        <select
          className="form-input w-36 bg-white"
          value={status}
          onChange={(e) => { setStatus(e.target.value); setPage(1) }}
        >
          <option value="">전체 상태</option>
          {Object.entries(STATUS_LABEL).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
      </div>

      <div className="overflow-hidden rounded-md border border-gray-200 bg-white">
        <table className="data-table">
          <thead>
            <tr>
              <th>의뢰회사</th>
              <th>평가대상회사</th>
              <th>담당회계사</th>
              <th>용역</th>
              <th className="w-44">용역기간</th>
              <th className="w-32 text-right">내부정산금액</th>
              <th className="w-24">상태</th>
              <th className="w-28">작성자</th>
              <th className="w-28 text-right">작업</th>
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={9} className="py-10 text-center text-gray-400">불러오는 중...</td></tr>
            )}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={9} className="py-10 text-center text-gray-400">등록된 내부용역이 없습니다.</td></tr>
            )}
            {!loading && rows.map((row) => (
              <tr key={row.id} className="hover:bg-gray-50">
                <td>
                  <div className="font-medium">{row.requestingCompanyName}</div>
                  {row.customer && <div className="text-xs text-gray-400">Client: {row.customer.name}</div>}
                </td>
                <td>{row.targetCompanyName}</td>
                <td className="text-sm">{row.externalAccountantName ?? row.customer?.externalAccountantName ?? '-'}</td>
                <td className="text-sm">{row.serviceName ?? '-'}</td>
                <td className="text-xs">
                  {format(new Date(row.serviceStartDate), 'yyyy.MM.dd', { locale: ko })}
                  <br />~ {format(new Date(row.serviceEndDate), 'yyyy.MM.dd', { locale: ko })}
                </td>
                <td className="text-right font-mono">{money(row.settlementAmount)}원</td>
                <td><Badge variant={STATUS_VARIANT[row.status]}>{STATUS_LABEL[row.status]}</Badge></td>
                <td className="text-xs">{row.createdBy.name}</td>
                <td className="text-right">
                  <div className="flex justify-end gap-1">
                    <Button size="sm" variant="ghost" onClick={() => openEdit(row)}>수정</Button>
                    {canDelete && (
                      <Button size="sm" variant="ghost" className="text-red-600 hover:bg-red-50" onClick={() => setDeleteTarget(row)}>
                        삭제
                      </Button>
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

      <Modal
        open={formOpen}
        title={editing ? '내부용역 수정' : '내부용역 추가'}
        onClose={() => setFormOpen(false)}
        size="lg"
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="form-label">연결 Client</label>
              <select
                className="form-input bg-white"
                value={form.customerId}
                onChange={(e) => {
                  const selected = customers.find((item) => item.id === e.target.value)
                  setForm((prev) => ({
                    ...prev,
                    customerId: e.target.value,
                    requestingCompanyName: selected?.name ?? prev.requestingCompanyName,
                    externalAccountantName: selected?.externalAccountantName ?? prev.externalAccountantName,
                  }))
                }}
              >
                <option value="">직접 입력</option>
                {customers
                  .filter((customer) => customer.ownershipType === 'OTHER_ACCOUNTANT')
                  .map((customer) => (
                    <option key={customer.id} value={customer.id}>
                      {customer.name}{customer.externalAccountantName ? ` · ${customer.externalAccountantName}` : ''}
                    </option>
                  ))}
              </select>
            </div>
            <Input
              label="의뢰회사"
              required
              value={form.requestingCompanyName}
              onChange={(e) => setForm({ ...form, requestingCompanyName: e.target.value })}
            />
            <Input
              label="평가대상회사"
              required
              value={form.targetCompanyName}
              onChange={(e) => setForm({ ...form, targetCompanyName: e.target.value })}
            />
            <Input
              label="담당회계사"
              value={form.externalAccountantName}
              onChange={(e) => setForm({ ...form, externalAccountantName: e.target.value })}
            />
            <Input
              label="용역명"
              value={form.serviceName}
              onChange={(e) => setForm({ ...form, serviceName: e.target.value })}
              placeholder="예: 가치평가 검토"
            />
            <Input
              label="용역 시작일"
              type="date"
              required
              value={form.serviceStartDate}
              onChange={(e) => setForm({ ...form, serviceStartDate: e.target.value })}
            />
            <Input
              label="용역 종료일"
              type="date"
              required
              value={form.serviceEndDate}
              onChange={(e) => setForm({ ...form, serviceEndDate: e.target.value })}
            />
            <Input
              label="내부정산금액"
              required
              value={form.settlementAmount}
              onChange={(e) => setForm({ ...form, settlementAmount: formatMoneyInput(e.target.value) })}
              placeholder="1,000,000"
            />
            <div>
              <label className="form-label">상태</label>
              <select
                className="form-input bg-white"
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as Status })}
              >
                {Object.entries(STATUS_LABEL).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </div>
            <div className="col-span-2">
              <label className="form-label">메모</label>
              <textarea
                className="form-input"
                rows={3}
                value={form.memo}
                onChange={(e) => setForm({ ...form, memo: e.target.value })}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setFormOpen(false)}>취소</Button>
            <Button variant="primary" loading={saving} onClick={handleSave}>저장</Button>
          </div>
        </div>
      </Modal>

      {deleteTarget && (
        <Modal open onClose={() => setDeleteTarget(null)} title="내부용역 삭제" size="sm">
          <p className="text-sm text-gray-700">
            <span className="font-semibold">{deleteTarget.requestingCompanyName}</span> 내부용역을 삭제하시겠습니까?
          </p>
          <div className="mt-6 flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>취소</Button>
            <Button variant="danger" loading={deleting} onClick={handleDelete}>삭제</Button>
          </div>
        </Modal>
      )}
    </div>
  )
}
