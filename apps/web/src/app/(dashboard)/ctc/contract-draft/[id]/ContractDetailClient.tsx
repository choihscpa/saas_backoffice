'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { useToast } from '@/components/ui/Toast'
import type { TemplateField } from '@/lib/contract-templates'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useState } from 'react'

type Props = { id: string; userRole: string }

type Contract = {
  id: string
  contractNo: string
  contractType: 'BOOKKEEPING' | 'TAX_ADJUSTMENT' | 'SERVICE' | 'EXTERNAL_AUDIT'
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'PENDING_SIGN' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED'
  amount: string
  startDate: string
  endDate: string
  paymentTerms: string | null
  templateData: Record<string, string> | null
  createdAt: string
  customer: { id: string; name: string; bizRegNo: string }
  template: { id: string; name: string; version: string } | null
  createdBy: { id: string; name: string; email: string }
}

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

export function ContractDetailClient({ id, userRole }: Props) {
  const router = useRouter()
  const toast = useToast()

  const [contract, setContract] = useState<Contract | null>(null)
  const [loading, setLoading] = useState(true)
  const [editMode, setEditMode] = useState(false)
  const [editData, setEditData] = useState<Record<string, string>>({})
  const [editMeta, setEditMeta] = useState({
    amount: '',
    startDate: '',
    endDate: '',
    paymentTerms: '',
  })
  const [fields, setFields] = useState<TemplateField[]>([])
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)

  // 계약 + 템플릿 메타 동시 로드
  useEffect(() => {
    let cancelled = false
    ;(async () => {
      setLoading(true)
      try {
        const res = await fetch(`/api/ctc/contracts/${id}`)
        if (!res.ok) throw new Error('not found')
        const json = await res.json()
        if (cancelled) return

        const c: Contract = json.data
        setContract(c)
        setEditData((c.templateData ?? {}) as Record<string, string>)
        setEditMeta({
          amount: c.amount,
          startDate: c.startDate.substring(0, 10),
          endDate: c.endDate.substring(0, 10),
          paymentTerms: c.paymentTerms ?? '',
        })

        const tplRes = await fetch(`/api/ctc/templates?type=${c.contractType}`)
        const tplJson = await tplRes.json()
        if (!cancelled) setFields(tplJson.data?.fields ?? [])
      } catch {
        if (!cancelled) toast.error('계약 정보를 불러오지 못했습니다')
      } finally {
        if (!cancelled) setLoading(false)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [id, toast])

  const grouped = useMemo(() => {
    const groups: Record<string, TemplateField[]> = {}
    for (const f of fields) {
      ;(groups[f.group] = groups[f.group] || []).push(f)
    }
    return groups
  }, [fields])

  async function handleSave() {
    if (!contract) return
    setSaving(true)
    try {
      const res = await fetch(`/api/ctc/contracts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: Number(editMeta.amount),
          startDate: editMeta.startDate,
          endDate: editMeta.endDate,
          paymentTerms: editMeta.paymentTerms || null,
          templateData: editData,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '저장 실패')
        return
      }
      toast.success('수정되었습니다')
      setEditMode(false)
      // 새로고침
      const refreshed = await fetch(`/api/ctc/contracts/${id}`).then((r) => r.json())
      setContract(refreshed.data)
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    setConfirmDelete(false)
    try {
      const res = await fetch(`/api/ctc/contracts/${id}`, { method: 'DELETE' })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? '삭제 실패')
        return
      }
      toast.success('삭제되었습니다')
      router.push('/ctc/contract-draft')
    } catch {
      toast.error('네트워크 오류')
    }
  }

  function downloadDocx() {
    window.open(`/api/ctc/contracts/${id}/download`, '_blank')
  }

  if (loading) return <div className="p-8 text-center text-gray-400">불러오는 중...</div>
  if (!contract)
    return <div className="p-8 text-center text-gray-400">계약을 찾을 수 없습니다</div>

  const canEdit = contract.status === 'DRAFT'
  const canDelete = contract.status === 'DRAFT' && (userRole === 'ADMIN' || userRole === 'MANAGER')

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold">{contract.contractNo}</h1>
            <Badge variant={STATUS_VARIANT[contract.status]}>
              {STATUS_LABEL[contract.status]}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            {TYPE_LABEL[contract.contractType]} · {contract.customer.name}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => router.push('/ctc/contract-draft')}>
            ← 목록
          </Button>
          <Button variant="primary" onClick={downloadDocx}>
            📥 Word 다운로드
          </Button>
          {canEdit && !editMode && (
            <Button variant="secondary" onClick={() => setEditMode(true)}>
              ✏️ 수정
            </Button>
          )}
          {editMode && (
            <>
              <Button variant="outline" onClick={() => setEditMode(false)}>
                취소
              </Button>
              <Button variant="primary" onClick={handleSave} loading={saving}>
                💾 저장
              </Button>
            </>
          )}
          {canDelete && !editMode && (
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              🗑️ 삭제
            </Button>
          )}
        </div>
      </div>

      {/* 메타 정보 */}
      <div className="grid grid-cols-3 gap-4 rounded-md border border-gray-200 bg-white p-4">
        <div>
          <div className="text-xs text-gray-500">고객사</div>
          <div className="mt-1 font-medium">{contract.customer.name}</div>
          <div className="text-xs text-gray-500">{contract.customer.bizRegNo}</div>
        </div>
        <div>
          <div className="text-xs text-gray-500">템플릿</div>
          <div className="mt-1 font-medium">{contract.template?.name ?? '-'}</div>
          <div className="text-xs text-gray-500">{contract.template?.version ?? ''}</div>
        </div>
        <div>
          <div className="text-xs text-gray-500">작성</div>
          <div className="mt-1 font-medium">{contract.createdBy.name}</div>
          <div className="text-xs text-gray-500">
            {format(new Date(contract.createdAt), 'yyyy.MM.dd HH:mm', { locale: ko })}
          </div>
        </div>
      </div>

      {/* 계약 메타 — 금액·기간·결제조건 */}
      <div className="space-y-3 rounded-md border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-gray-700">📊 계약 정보</h2>
        {editMode ? (
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="계약 금액 (원)"
              type="number"
              value={editMeta.amount}
              onChange={(e) => setEditMeta({ ...editMeta, amount: e.target.value })}
            />
            <Input
              label="결제 조건"
              value={editMeta.paymentTerms}
              onChange={(e) => setEditMeta({ ...editMeta, paymentTerms: e.target.value })}
            />
            <Input
              label="시작일"
              type="date"
              value={editMeta.startDate}
              onChange={(e) => setEditMeta({ ...editMeta, startDate: e.target.value })}
            />
            <Input
              label="종료일"
              type="date"
              value={editMeta.endDate}
              onChange={(e) => setEditMeta({ ...editMeta, endDate: e.target.value })}
            />
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-4 text-sm">
            <Row label="계약 금액" value={`${Number(contract.amount).toLocaleString('ko-KR')}원`} />
            <Row label="결제 조건" value={contract.paymentTerms ?? '-'} />
            <Row
              label="시작일"
              value={format(new Date(contract.startDate), 'yyyy년 M월 d일', { locale: ko })}
            />
            <Row
              label="종료일"
              value={format(new Date(contract.endDate), 'yyyy년 M월 d일', { locale: ko })}
            />
          </div>
        )}
      </div>

      {/* 템플릿 변수 */}
      {fields.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-sm font-semibold text-gray-700">📝 계약서 본문 변수</h2>
          {Object.entries(grouped).map(([groupName, gFields]) => (
            <div key={groupName} className="rounded-md border border-gray-200 bg-white p-4">
              <h3 className="mb-3 text-sm font-semibold">📌 {groupName}</h3>
              <div className="grid grid-cols-2 gap-3">
                {gFields.map((f) =>
                  editMode ? (
                    <FieldInput
                      key={f.name}
                      field={f}
                      value={editData[f.name] ?? ''}
                      onChange={(v) => setEditData({ ...editData, [f.name]: v })}
                    />
                  ) : (
                    <Row
                      key={f.name}
                      label={f.label}
                      value={editData[f.name] ?? '-'}
                      multiline={f.type === 'textarea'}
                    />
                  ),
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="계약 삭제"
        message="이 계약을 삭제하시겠습니까? DRAFT 상태에서만 삭제할 수 있습니다."
        confirmLabel="삭제"
        confirmVariant="danger"
        onConfirm={handleDelete}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  )
}

function Row({
  label,
  value,
  multiline = false,
}: {
  label: string
  value: string
  multiline?: boolean
}) {
  return (
    <div>
      <div className="text-xs text-gray-500">{label}</div>
      <div
        className={`mt-1 text-sm font-medium ${
          multiline ? 'whitespace-pre-wrap' : ''
        } ${value === '-' ? 'text-gray-400' : ''}`}
      >
        {value || '-'}
      </div>
    </div>
  )
}

function FieldInput({
  field,
  value,
  onChange,
}: {
  field: TemplateField
  value: string
  onChange: (v: string) => void
}) {
  if (field.type === 'textarea') {
    return (
      <div className="col-span-2 w-full">
        <label className="form-label">
          {field.label}
          {field.required && <span className="ml-1 text-red-500">*</span>}
        </label>
        <textarea
          className="form-input min-h-24"
          value={value}
          onChange={(e) => onChange(e.target.value)}
        />
      </div>
    )
  }
  return (
    <Input
      label={field.label}
      required={field.required}
      type={field.type === 'number' || field.type === 'currency' ? 'number' : 'text'}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}
