'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import type { TemplateField } from '@/lib/contract-templates'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import { ApprovalCoverPanel } from './ApprovalCoverPanel'
import { IndependenceReviewPanel } from './IndependenceReviewPanel'

type Props = { id: string; userRole: string; currentUserName?: string }

type FiscalPeriodItem = { id: string; code: string; name: string }

type Approval = {
  id: string
  step: number
  status: 'PENDING' | 'APPROVED' | 'REJECTED'
  comment: string | null
  decidedAt: string | null
  approver: { id: string; name: string; email: string }
}

type Contract = {
  id: string
  contractNo: string
  contractType: 'BOOKKEEPING' | 'TAX_ADJUSTMENT' | 'SERVICE' | 'EXTERNAL_AUDIT' | 'VOLUNTARY_AUDIT'
  billingCycle: 'MONTHLY' | 'QUARTERLY' | 'ANNUALLY'
  status: 'DRAFT' | 'PENDING_APPROVAL' | 'APPROVED' | 'PENDING_SIGN' | 'ACTIVE' | 'EXPIRED' | 'TERMINATED'
  amount: string
  startDate: string
  endDate: string
  paymentTerms: string | null
  isInternalSettlementTarget: boolean
  settlementCustomerName: string | null
  settlementAccountantName: string | null
  settlementCompanyContactName: string | null
  settlementCompanyContactEmail: string | null
  settlementServiceName: string | null
  settlementMemo: string | null
  templateData: Record<string, string> | null
  uploadedDocUrl: string | null
  uploadedDocName: string | null
  uploadedDocAt: string | null
  signedPdfUrl: string | null
  signedAt: string | null
  createdAt: string
  fiscalPeriod: { id: string; code: string; name: string } | null
  customer: { id: string; name: string; bizRegNo: string }
  template: { id: string; name: string; version: string } | null
  createdBy: { id: string; name: string; email: string }
  approvals: Approval[]
  // 결재표지·독립성준수검토표
  approvalCoverData: Record<string, unknown> | null
  independenceReviewData: Record<string, unknown> | null
}

type ApproverCandidate = {
  id: string
  name: string
  email: string
  role: 'MANAGER' | 'ADMIN'
  department: { id: number; name: string } | null
}

type MiddlePayment = { id: string; paymentDate: string; amount: string }

const TYPE_LABEL: Record<Contract['contractType'], string> = {
  BOOKKEEPING: '기장대리',
  TAX_ADJUSTMENT: '세무조정',
  SERVICE: '용역',
  EXTERNAL_AUDIT: '외부감사',
  VOLUNTARY_AUDIT: '임의감사',
}

const BILLING_CYCLE_LABEL: Record<Contract['billingCycle'], string> = {
  MONTHLY: '월별',
  QUARTERLY: '분기별',
  ANNUALLY: '연간',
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

const ROLE_LABEL: Record<string, string> = {
  MANAGER: '매니저',
  ADMIN: '관리자',
  MEMBER: '직원',
  VIEWER: '조회',
}

// ── 세트 메일 발송 모달 ───────────────────────────────────────────
type StaffUser = { id: string; name: string; email: string; role: string }

function SendSetModal({
  open,
  onClose,
  contractId,
  contractNo,
  customerName,
  contractType,
  templateData,
}: {
  open: boolean
  onClose: () => void
  contractId: string
  contractNo: string
  customerName: string
  contractType: Contract['contractType']
  templateData: Record<string, string> | null
}) {
  const toast = useToast()
  const [staff, setStaff] = useState<StaffUser[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [memo, setMemo] = useState('')
  const [sending, setSending] = useState(false)
  const [showPreview, setShowPreview] = useState(false)

  useEffect(() => {
    if (!open) return
    fetch(`/api/ctc/contracts/${contractId}/send-set`)
      .then((r) => r.json())
      .then((j) => setStaff(j.data ?? []))
    setSelectedId('')
    setMemo('')
  }, [open, contractId])

  async function handleSend() {
    if (!selectedId) { toast.error('수신자를 선택해주세요'); return }
    setSending(true)
    try {
      const res = await fetch(`/api/ctc/contracts/${contractId}/send-set`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ recipientId: selectedId, memo }),
      })
      const json = await res.json()
      if (!res.ok) { toast.error(json.error?.message ?? json.error ?? '발송 실패'); return }
      toast.success('세트 메일이 발송되었습니다')
      onClose()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setSending(false)
    }
  }

  if (!open) return null

  return (
    <Modal open={open} title="📧 계약 세트 메일 발송" onClose={onClose}>
      <div className="space-y-4">
        <div className="rounded-md border border-blue-100 bg-blue-50 p-3 text-sm text-blue-800">
          <div className="font-semibold">발송 내용</div>
          <div className="mt-1 text-xs">
            [{contractNo}] {customerName} — 계약서 워드 + 결재표지 PDF + 독립성준수검토표 PDF
          </div>
        </div>

        {/* 계약서 미리보기 */}
        {templateData && (
          <div className="rounded-md border border-gray-200">
            <button
              type="button"
              onClick={() => setShowPreview(!showPreview)}
              className="flex w-full items-center justify-between px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
            >
              <span>📄 계약서 내용 미리보기</span>
              <span className="text-xs text-gray-400">{showPreview ? '▲' : '▼'}</span>
            </button>
            {showPreview && (
              <div className="border-t border-gray-200 bg-gray-50 p-3 text-xs">
                <div className="max-h-60 space-y-2 overflow-y-auto">
                  {Object.entries(templateData)
                    .filter(([k, v]) => v && v.trim() !== '')
                    .map(([key, value]) => (
                      <div key={key} className="flex border-b border-gray-100 pb-1.5">
                        <span className="w-32 shrink-0 font-medium text-gray-600">{key}:</span>
                        <span className="text-gray-800">{value}</span>
                      </div>
                    ))}
                </div>
              </div>
            )}
          </div>
        )}

        <div>
          <label className="form-label">수신자 선택 <span className="text-red-500">*</span></label>
          <select
            className="form-input"
            value={selectedId}
            onChange={(e) => setSelectedId(e.target.value)}
          >
            <option value="">— 수신자를 선택하세요 —</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} ({s.email}) · {ROLE_LABEL[s.role] ?? s.role}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="form-label">메모 (선택)</label>
          <textarea
            className="form-input"
            rows={2}
            placeholder="추가 요청사항이 있으면 입력하세요"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
          />
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>취소</Button>
          <Button variant="primary" loading={sending} onClick={handleSend}>
            발송
          </Button>
        </div>
      </div>
    </Modal>
  )
}

// 결재선 스테퍼
function ApprovalStepper({ approvals }: { approvals: Approval[] }) {
  if (approvals.length === 0) return null

  return (
    <div className="space-y-3 rounded-md border border-gray-200 bg-white p-4">
      <h2 className="text-sm font-semibold text-gray-700">🗂️ 결재선</h2>
      <div className="flex flex-wrap items-center gap-2">
        {approvals.map((a, idx) => (
          <div key={a.id} className="flex items-center gap-2">
            {idx > 0 && <span className="text-gray-300">→</span>}
            <div
              className={`flex flex-col items-center rounded-md border px-4 py-2 text-sm ${
                a.status === 'APPROVED'
                  ? 'border-emerald-200 bg-emerald-50'
                  : a.status === 'REJECTED'
                    ? 'border-red-200 bg-red-50'
                    : 'border-amber-200 bg-amber-50'
              }`}
            >
              <div className="flex items-center gap-1 font-medium">
                <span>
                  {a.status === 'APPROVED' ? '✅' : a.status === 'REJECTED' ? '❌' : '🟡'}
                </span>
                <span>{a.approver.name}</span>
              </div>
              <div className="mt-0.5 text-xs text-gray-500">
                {a.status === 'APPROVED' && a.decidedAt
                  ? `승인 ${format(new Date(a.decidedAt), 'MM.dd HH:mm', { locale: ko })}`
                  : a.status === 'REJECTED' && a.decidedAt
                    ? `반려 ${format(new Date(a.decidedAt), 'MM.dd HH:mm', { locale: ko })}`
                    : '대기 중'}
              </div>
              {a.status === 'REJECTED' && a.comment && (
                <div className="mt-1 max-w-[160px] rounded bg-red-100 px-2 py-0.5 text-xs text-red-700">
                  {a.comment}
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// 결재 요청 모달
function SubmitApprovalModal({
  open,
  onClose,
  onSubmit,
  submitting,
}: {
  open: boolean
  onClose: () => void
  onSubmit: (approverIds: string[]) => Promise<void>
  submitting: boolean
}) {
  const toast = useToast()
  const [candidates, setCandidates] = useState<ApproverCandidate[]>([])
  const [selected, setSelected] = useState<ApproverCandidate[]>([])

  useEffect(() => {
    if (!open) return
    fetch('/api/ctc/approvers')
      .then((r) => r.json())
      .then((j) => setCandidates(j.data ?? []))
    setSelected([])
  }, [open])

  function addApprover(candidate: ApproverCandidate) {
    if (selected.find((s) => s.id === candidate.id)) {
      toast.error('이미 선택된 결재자입니다')
      return
    }
    setSelected((prev) => [...prev, candidate])
  }

  function removeApprover(id: string) {
    setSelected((prev) => prev.filter((s) => s.id !== id))
  }

  const available = candidates.filter((c) => !selected.find((s) => s.id === c.id))

  return (
    <Modal open={open} title="결재 요청" onClose={onClose} size="lg">
      <div className="space-y-4">
        <p className="text-sm text-gray-600">
          결재자를 순서대로 선택해주세요. 위에서 아래 순으로 순차 결재됩니다.
        </p>

        <div className="grid grid-cols-2 gap-3">
          {/* 결재자 후보 */}
          <div>
            <div className="mb-1 text-xs font-semibold text-gray-500">결재자 후보</div>
            <div className="max-h-48 overflow-y-auto rounded border border-gray-200">
              {available.length === 0 && (
                <div className="p-3 text-center text-xs text-gray-400">
                  선택할 수 있는 결재자가 없습니다
                </div>
              )}
              {available.map((c) => (
                <button
                  key={c.id}
                  onClick={() => addApprover(c)}
                  className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-blue-50"
                >
                  <div>
                    <div className="font-medium">{c.name}</div>
                    <div className="text-xs text-gray-500">
                      {ROLE_LABEL[c.role]}{c.department ? ` · ${c.department.name}` : ''}
                    </div>
                  </div>
                  <span className="text-blue-600">추가 →</span>
                </button>
              ))}
            </div>
          </div>

          {/* 선택된 결재선 */}
          <div>
            <div className="mb-1 text-xs font-semibold text-gray-500">선택된 결재선 (순서)</div>
            <div className="min-h-48 rounded border border-gray-200 bg-gray-50">
              {selected.length === 0 && (
                <div className="flex h-full items-center justify-center p-3 text-center text-xs text-gray-400">
                  왼쪽에서 결재자를 선택하세요
                </div>
              )}
              {selected.map((s, idx) => (
                <div
                  key={s.id}
                  className="flex items-center justify-between border-b border-gray-100 px-3 py-2 last:border-0"
                >
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-blue-700 text-xs font-bold text-white">
                      {idx + 1}
                    </span>
                    <div>
                      <div className="text-sm font-medium">{s.name}</div>
                      <div className="text-xs text-gray-500">{ROLE_LABEL[s.role]}</div>
                    </div>
                  </div>
                  <button
                    onClick={() => removeApprover(s.id)}
                    className="text-gray-400 hover:text-red-500"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            취소
          </Button>
          <Button
            variant="primary"
            loading={submitting}
            onClick={async () => {
              if (selected.length === 0) {
                toast.error('결재자를 1명 이상 선택해주세요')
                return
              }
              await onSubmit(selected.map((s) => s.id))
            }}
          >
            결재 요청
          </Button>
        </div>
      </div>
    </Modal>
  )
}

type MainTab = 'contract' | 'cover' | 'independence'

export function ContractDetailClient({ id, userRole, currentUserName }: Props) {
  const router = useRouter()
  const toast = useToast()

  const [mainTab, setMainTab] = useState<MainTab>('contract')
  const [contract, setContract] = useState<Contract | null>(null)
  const [loading, setLoading] = useState(true)
  const [editMode, setEditMode] = useState(false)
  const [contractNoEditMode, setContractNoEditMode] = useState(false)
  const [contractNoDraft, setContractNoDraft] = useState('')
  const [editData, setEditData] = useState<Record<string, string>>({})
  const [editMeta, setEditMeta] = useState({
    contractNo: '',
    contractType: 'SERVICE' as Contract['contractType'],
    billingCycle: 'MONTHLY' as Contract['billingCycle'],
    amount: '',
    startDate: '',
    endDate: '',
    paymentTerms: '',
    isInternalSettlementTarget: false,
    settlementCustomerName: '',
    settlementAccountantName: '',
    settlementCompanyContactName: '',
    settlementCompanyContactEmail: '',
    settlementServiceName: '',
    settlementMemo: '',
  })
  const [middlePayments, setMiddlePayments] = useState<MiddlePayment[]>([
    { id: 'middle-1', paymentDate: '', amount: '' },
  ])
  const [fields, setFields] = useState<TemplateField[]>([])
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [saving, setSaving] = useState(false)
  const [showApprovalModal, setShowApprovalModal] = useState(false)
  const [submittingApproval, setSubmittingApproval] = useState(false)
  const [showSendSetModal, setShowSendSetModal] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [signedUploading, setSignedUploading] = useState(false)
  const [fiscalPeriods, setFiscalPeriods] = useState<FiscalPeriodItem[]>([])
  const [fiscalPeriodSaving, setFiscalPeriodSaving] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const signedFileInputRef = useRef<HTMLInputElement>(null)

  async function loadContract() {
    setLoading(true)
    try {
      const res = await fetch(`/api/ctc/contracts/${id}`)
      if (!res.ok) throw new Error('not found')
      const json = await res.json()
      const c: Contract = json.data
      setContract(c)
      setContractNoDraft(c.contractNo)
      setEditData((c.templateData ?? {}) as Record<string, string>)
      setMiddlePayments(parseMiddlePayments((c.templateData ?? {}) as Record<string, string>))
      setEditMeta({
        contractNo: c.contractNo,
        contractType: c.contractType,
        billingCycle: c.billingCycle,
        amount: Number(c.amount).toLocaleString('ko-KR'),
        startDate: c.startDate.substring(0, 10),
        endDate: c.endDate.substring(0, 10),
        paymentTerms: c.paymentTerms ?? '',
        isInternalSettlementTarget: c.isInternalSettlementTarget,
        settlementCustomerName: c.settlementCustomerName ?? '',
        settlementAccountantName: c.settlementAccountantName ?? '',
        settlementCompanyContactName: c.settlementCompanyContactName ?? '',
        settlementCompanyContactEmail: c.settlementCompanyContactEmail ?? '',
        settlementServiceName: c.settlementServiceName ?? '',
        settlementMemo: c.settlementMemo ?? '',
      })

      const tplRes = await fetch(`/api/ctc/templates?type=${c.contractType}`)
      const tplJson = await tplRes.json()
      setFields(tplJson.data?.fields ?? [])
    } catch {
      toast.error('계약 정보를 불러오지 못했습니다')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadContract()
  // id 변경 시에만 재로드 — loadContract는 클로저로 최신 id를 참조
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])

  useEffect(() => {
    fetch('/api/ctc/fiscal-periods')
      .then((r) => r.json())
      .then((j) => setFiscalPeriods(j.data ?? []))
      .catch(() => undefined)
  }, [])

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
    const nextEditData =
      editMeta.contractType === 'SERVICE'
        ? normalizeMiddlePaymentData(editData, middlePayments)
        : editData
    if (editMeta.contractType === 'SERVICE') setEditData(nextEditData)
    try {
      const res = await fetch(`/api/ctc/contracts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contractNo: editMeta.contractNo,
          contractType: editMeta.contractType,
          billingCycle: editMeta.billingCycle,
          amount: Number(editMeta.amount.replace(/,/g, '')),
          startDate: editMeta.startDate,
          endDate: editMeta.endDate,
          paymentTerms: editMeta.paymentTerms || null,
          isInternalSettlementTarget: editMeta.isInternalSettlementTarget,
          settlementCustomerName: editMeta.isInternalSettlementTarget ? editMeta.settlementCustomerName : null,
          settlementAccountantName: editMeta.isInternalSettlementTarget ? editMeta.settlementAccountantName : null,
          settlementCompanyContactName: editMeta.isInternalSettlementTarget ? editMeta.settlementCompanyContactName : null,
          settlementCompanyContactEmail: editMeta.isInternalSettlementTarget ? editMeta.settlementCompanyContactEmail : null,
          settlementServiceName: editMeta.isInternalSettlementTarget ? editMeta.settlementServiceName : null,
          settlementMemo: editMeta.isInternalSettlementTarget ? editMeta.settlementMemo : null,
          templateData: nextEditData,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '저장 실패')
        return
      }
      toast.success('수정되었습니다')
      setEditMode(false)
      await loadContract()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setSaving(false)
    }
  }

  async function handleFiscalPeriodChange(fiscalPeriodId: string | null) {
    if (!contract) return
    setFiscalPeriodSaving(true)
    try {
      const res = await fetch(`/api/ctc/contracts/${id}`, {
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
      await loadContract()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setFiscalPeriodSaving(false)
    }
  }

  async function handleSaveContractNo() {
    const nextContractNo = contractNoDraft.trim()
    if (!nextContractNo) {
      toast.error('계약번호를 입력해주세요')
      return
    }
    setSaving(true)
    try {
      const res = await fetch(`/api/ctc/contracts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ contractNo: nextContractNo }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '계약번호 저장 실패')
        return
      }
      toast.success('계약번호가 수정되었습니다')
      setContractNoEditMode(false)
      await loadContract()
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

  async function handleSubmitApproval(approverIds: string[]) {
    setSubmittingApproval(true)
    try {
      const res = await fetch(`/api/ctc/contracts/${id}/approval`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ approverIds }),
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error?.message ?? json.error ?? '결재 요청 실패')
        return
      }
      toast.success('결재 요청이 완료되었습니다')
      setShowApprovalModal(false)
      await loadContract()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setSubmittingApproval(false)
    }
  }

  async function handleActivate() {
    try {
      const res = await fetch(`/api/ctc/contracts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'ACTIVE' }),
      })
      const json = await res.json()
      if (!res.ok) { toast.error(json.error ?? '상태 변경 실패'); return }
      toast.success('계약이 활성화됐습니다')
      await loadContract()
    } catch {
      toast.error('네트워크 오류')
    }
  }

  function downloadDocx() {
    window.open(`/api/ctc/contracts/${id}/download`, '_blank')
  }

  function addMiddlePayment() {
    setMiddlePayments((prev) => [
      ...prev,
      { id: `middle-${Date.now()}`, paymentDate: '', amount: '' },
    ])
  }

  function removeMiddlePayment(id: string) {
    setMiddlePayments((prev) =>
      prev.length > 1 ? prev.filter((payment) => payment.id !== id) : prev,
    )
  }

  function updateMiddlePayment(id: string, patch: Partial<MiddlePayment>) {
    setMiddlePayments((prev) =>
      prev.map((payment) => (payment.id === id ? { ...payment, ...patch } : payment)),
    )
  }

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    // 파일 타입 검증
    if (!file.name.endsWith('.docx') && !file.name.endsWith('.doc')) {
      toast.error('Word 문서(.docx, .doc)만 업로드 가능합니다')
      return
    }

    // 파일 크기 검증 (20MB)
    if (file.size > 20 * 1024 * 1024) {
      toast.error('파일 크기는 20MB 이하이어야 합니다')
      return
    }

    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch(`/api/ctc/contracts/${id}/upload-doc`, {
        method: 'POST',
        body: formData,
      })
      const json = await res.json()
      if (!res.ok) {
        toast.error(json.error ?? '업로드 실패')
        return
      }

      toast.success('파일이 업로드되었습니다')
      await loadContract()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setUploading(false)
      // 파일 입력 초기화 (같은 파일 재업로드 가능하도록)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  async function handleSignedPdfUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.name.toLowerCase().endsWith('.pdf') && file.type !== 'application/pdf') {
      toast.error('PDF 파일만 업로드할 수 있습니다')
      return
    }
    if (file.size > 30 * 1024 * 1024) {
      toast.error('파일 크기는 30MB 이하이어야 합니다')
      return
    }

    setSignedUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch(`/api/ctc/contracts/${id}/signed-pdf`, {
        method: 'POST',
        body: formData,
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(json.error ?? '날인본 업로드 실패')
        return
      }

      toast.success('계약서 날인본이 업로드되었습니다')
      await loadContract()
    } catch {
      toast.error('네트워크 오류')
    } finally {
      setSignedUploading(false)
      if (signedFileInputRef.current) signedFileInputRef.current.value = ''
    }
  }

  if (loading) return <div className="p-8 text-center text-gray-400">불러오는 중...</div>
  if (!contract)
    return <div className="p-8 text-center text-gray-400">계약을 찾을 수 없습니다</div>

  const canEdit = contract.status === 'DRAFT'
  const canEditContractNo =
    contract.status !== 'DRAFT' && (userRole === 'ADMIN' || userRole === 'MANAGER')
  const canChangeFiscalPeriod = userRole === 'ADMIN' || userRole === 'MANAGER'
  // ADMIN: 모든 상태 삭제 가능 / MANAGER: DRAFT만
  const canDelete =
    userRole === 'ADMIN'
      ? true
      : userRole === 'MANAGER' && contract.status === 'DRAFT'
  const canSubmitApproval = contract.status === 'DRAFT'
  // 승인 단계 없이 바로 ACTIVE 전환 — MANAGER 이상만 가능
  const canActivate =
    ['DRAFT', 'PENDING_APPROVAL', 'APPROVED'].includes(contract.status) &&
    (userRole === 'ADMIN' || userRole === 'MANAGER')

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
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => router.push('/ctc/contract-draft')}>
            ← 목록
          </Button>
          <Button variant="primary" onClick={downloadDocx}>
            📥 Word 다운로드
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={handleUpload}
            style={{ display: 'none' }}
          />
          <input
            ref={signedFileInputRef}
            type="file"
            accept=".pdf,application/pdf"
            onChange={handleSignedPdfUpload}
            style={{ display: 'none' }}
          />
          <Button
            variant="secondary"
            onClick={() => fileInputRef.current?.click()}
            loading={uploading}
            disabled={uploading}
          >
            📤 Word 업로드
          </Button>
          <Button
            variant="secondary"
            onClick={() => signedFileInputRef.current?.click()}
            loading={signedUploading}
            disabled={signedUploading}
          >
            🖋️ 날인본 업로드
          </Button>
          <Button variant="outline" onClick={() => setShowSendSetModal(true)}>
            📧 세트 메일 발송
          </Button>
          {canSubmitApproval && !editMode && !contractNoEditMode && (
            <Button variant="secondary" onClick={() => setShowApprovalModal(true)}>
              📨 결재 요청
            </Button>
          )}
          {canActivate && !editMode && !contractNoEditMode && (
            <Button variant="primary" onClick={handleActivate}>
              ✅ 계약 활성화
            </Button>
          )}
          {canEdit && !editMode && !contractNoEditMode && (
            <Button variant="secondary" onClick={() => setEditMode(true)}>
              ✏️ 수정
            </Button>
          )}
          {canEditContractNo && !editMode && !contractNoEditMode && (
            <Button
              variant="secondary"
              onClick={() => {
                setMainTab('contract')
                setContractNoEditMode(true)
              }}
            >
              ✏️ 계약번호 수정
            </Button>
          )}
          {contractNoEditMode && (
            <>
              <Button
                variant="outline"
                onClick={() => {
                  setContractNoDraft(contract.contractNo)
                  setContractNoEditMode(false)
                }}
              >
                취소
              </Button>
              <Button variant="primary" onClick={handleSaveContractNo} loading={saving}>
                💾 계약번호 저장
              </Button>
            </>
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
          {canDelete && !editMode && !contractNoEditMode && (
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>
              🗑️ 삭제
            </Button>
          )}
        </div>
      </div>

      {/* 메타 정보 */}
      <div className="grid grid-cols-2 gap-4 rounded-md border border-gray-200 bg-white p-4 sm:grid-cols-4">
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
          <div className="text-xs text-gray-500">
            Summary_Contract
            {fiscalPeriodSaving && <span className="ml-1 text-blue-500">저장 중...</span>}
          </div>
          {canChangeFiscalPeriod ? (
            <select
              className="form-input mt-1 py-0.5 text-sm"
              value={contract.fiscalPeriod?.id ?? ''}
              disabled={fiscalPeriodSaving}
              onChange={(e) => void handleFiscalPeriodChange(e.target.value || null)}
            >
              <option value="">날짜 기준 (자동)</option>
              {fiscalPeriods.map((p) => (
                <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
              ))}
            </select>
          ) : (
            <div className="mt-1 font-medium">
              {contract.fiscalPeriod?.name ?? '날짜 기준'}
            </div>
          )}
          {contract.fiscalPeriod && (
            <div className="text-xs text-gray-500">{contract.fiscalPeriod.code}</div>
          )}
        </div>
        <div>
          <div className="text-xs text-gray-500">작성</div>
          <div className="mt-1 font-medium">{contract.createdBy.name}</div>
          <div className="text-xs text-gray-500">
            {format(new Date(contract.createdAt), 'yyyy.MM.dd HH:mm', { locale: ko })}
          </div>
        </div>
      </div>

      {/* 결재선 */}
      {contract.approvals.length > 0 && (
        <ApprovalStepper approvals={contract.approvals} />
      )}

      {/* 메인 탭 */}
      <div className="flex border-b border-gray-200">
        {(
          [
            { key: 'contract', label: '📄 계약서' },
            { key: 'cover', label: '📋 결재표지' },
            { key: 'independence', label: '🔍 독립성준수검토표' },
          ] as { key: MainTab; label: string }[]
        ).map((tab) => (
          <button
            key={tab.key}
            onClick={() => setMainTab(tab.key)}
            className={`px-5 py-2.5 text-sm font-medium transition-colors ${
              mainTab === tab.key
                ? 'border-b-2 border-blue-700 text-blue-700'
                : 'text-gray-500 hover:text-gray-700'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* 결재표지 탭 */}
      {mainTab === 'cover' && (
        <ApprovalCoverPanel
          contractId={id}
          contract={{
            customer: contract.customer,
            amount: contract.amount,
            startDate: contract.startDate,
            endDate: contract.endDate,
            createdAt: contract.createdAt,
            templateData: contract.templateData,
            approvalCoverData: contract.approvalCoverData as Parameters<typeof ApprovalCoverPanel>[0]['contract']['approvalCoverData'],
          }}
          onSaved={loadContract}
        />
      )}

      {/* 독립성준수검토표 탭 */}
      {mainTab === 'independence' && (
        <IndependenceReviewPanel
          contractId={id}
          contract={{
            customer: contract.customer,
            startDate: contract.startDate,
            endDate: contract.endDate,
            independenceReviewData: contract.independenceReviewData as Parameters<typeof IndependenceReviewPanel>[0]['contract']['independenceReviewData'],
          }}
          onSaved={loadContract}
        />
      )}

      {/* 계약서 탭 콘텐츠 */}
      {mainTab === 'contract' && (
      <>

      {/* 계약 정보 — 번호·유형·금액·기간·결제조건 */}
      <div className="space-y-3 rounded-md border border-gray-200 bg-white p-4">
        <h2 className="text-sm font-semibold text-gray-700">📊 계약 정보</h2>
        {editMode ? (
          <div className="grid grid-cols-2 gap-3">
            <Input
              label="계약번호"
              value={editMeta.contractNo}
              onChange={(e) => setEditMeta({ ...editMeta, contractNo: e.target.value })}
            />
            <div>
              <label className="form-label">계약 유형</label>
              <select
                className="form-input"
                value={editMeta.contractType}
                onChange={(e) => setEditMeta({ ...editMeta, contractType: e.target.value as Contract['contractType'] })}
              >
                <option value="BOOKKEEPING">기장대리</option>
                <option value="TAX_ADJUSTMENT">세무조정</option>
                <option value="SERVICE">용역</option>
                <option value="EXTERNAL_AUDIT">외부감사</option>
                <option value="VOLUNTARY_AUDIT">임의감사</option>
              </select>
            </div>
            <div>
              <label className="form-label">청구 주기</label>
              <select
                className="form-input"
                value={editMeta.billingCycle}
                onChange={(e) => setEditMeta({ ...editMeta, billingCycle: e.target.value as Contract['billingCycle'] })}
              >
                <option value="MONTHLY">월별</option>
                <option value="QUARTERLY">분기별</option>
                <option value="ANNUALLY">연간</option>
              </select>
            </div>
            <div>
              <label className="form-label">계약 금액 (원, 부가세 별도)</label>
              <input
                className="form-input"
                type="text"
                inputMode="numeric"
                value={editMeta.amount}
                onChange={(e) => setEditMeta({ ...editMeta, amount: formatCurrency(e.target.value) })}
              />
            </div>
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
            {contractNoEditMode ? (
              <Input
                label="계약번호"
                value={contractNoDraft}
                onChange={(e) => setContractNoDraft(e.target.value)}
              />
            ) : (
              <Row label="계약번호" value={contract.contractNo} />
            )}
            <Row label="계약 유형" value={TYPE_LABEL[contract.contractType]} />
            <Row label="청구 주기" value={BILLING_CYCLE_LABEL[contract.billingCycle]} />
            <Row label="계약 금액 (부가세 별도)" value={`${Number(contract.amount).toLocaleString('ko-KR')}원`} />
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

      {/* 내부정산 정보 */}
      <div className="space-y-3 rounded-md border border-gray-200 bg-white p-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-gray-700">내부정산 정보</h2>
            <p className="mt-1 text-xs text-gray-500">
              타회계사 거래처처럼 내부정산이 필요한 계약의 담당 정보를 관리합니다.
            </p>
          </div>
          {!editMode && contract.isInternalSettlementTarget && (
            <Badge variant="pending">내부정산 대상</Badge>
          )}
        </div>
        {editMode ? (
          <div className="space-y-3">
            <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                className="h-4 w-4 rounded border-gray-300"
                checked={editMeta.isInternalSettlementTarget}
                onChange={(e) =>
                  setEditMeta({
                    ...editMeta,
                    isInternalSettlementTarget: e.target.checked,
                  })
                }
              />
              내부정산 대상 계약
            </label>
            {editMeta.isInternalSettlementTarget && (
              <div className="grid grid-cols-2 gap-3">
                <Input
                  label="내부정산 고객사"
                  value={editMeta.settlementCustomerName}
                  onChange={(e) => setEditMeta({ ...editMeta, settlementCustomerName: e.target.value })}
                />
                <Input
                  label="담당 회계사"
                  value={editMeta.settlementAccountantName}
                  onChange={(e) => setEditMeta({ ...editMeta, settlementAccountantName: e.target.value })}
                />
                <Input
                  label="회사 담당자"
                  value={editMeta.settlementCompanyContactName}
                  onChange={(e) => setEditMeta({ ...editMeta, settlementCompanyContactName: e.target.value })}
                />
                <Input
                  label="회사 담당자 이메일"
                  type="email"
                  value={editMeta.settlementCompanyContactEmail}
                  onChange={(e) => setEditMeta({ ...editMeta, settlementCompanyContactEmail: e.target.value })}
                />
                <Input
                  label="용역"
                  value={editMeta.settlementServiceName}
                  onChange={(e) => setEditMeta({ ...editMeta, settlementServiceName: e.target.value })}
                />
                <div>
                  <label className="form-label">메모</label>
                  <textarea
                    className="form-input"
                    rows={2}
                    value={editMeta.settlementMemo}
                    onChange={(e) => setEditMeta({ ...editMeta, settlementMemo: e.target.value })}
                  />
                </div>
              </div>
            )}
          </div>
        ) : contract.isInternalSettlementTarget ? (
          <div className="grid grid-cols-2 gap-4 text-sm">
            <Row label="내부정산 고객사" value={contract.settlementCustomerName ?? contract.customer.name} />
            <Row label="담당 회계사" value={contract.settlementAccountantName ?? '-'} />
            <Row label="회사 담당자" value={contract.settlementCompanyContactName ?? '-'} />
            <Row label="회사 담당자 이메일" value={contract.settlementCompanyContactEmail ?? '-'} />
            <Row label="용역" value={contract.settlementServiceName ?? '-'} />
            <Row label="메모" value={contract.settlementMemo ?? '-'} multiline />
          </div>
        ) : (
          <div className="text-sm text-gray-400">내부정산 대상이 아닙니다.</div>
        )}
      </div>

      {/* 업로드 파일 상태 */}
      {contract.uploadedDocUrl && (
        <div className="rounded-md border border-green-100 bg-green-50 p-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-lg">✅</span>
              <div className="text-sm">
                <div className="font-semibold text-green-800">수정된 계약서 업로드됨</div>
                <div className="text-xs text-green-600">
                  {contract.uploadedDocName} · {contract.uploadedDocAt && format(new Date(contract.uploadedDocAt), 'yyyy-MM-dd HH:mm', { locale: ko })}
                </div>
              </div>
            </div>
            <div className="text-xs text-green-700">
              세트 메일 발송 시 이 파일이 첨부됩니다
            </div>
          </div>
        </div>
      )}

      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-gray-700">🖋️ 계약서 날인본</h2>
            <p className="mt-1 text-xs text-gray-500">
              서명·날인이 완료된 PDF를 업로드하면 이 페이지에서 바로 미리볼 수 있습니다.
            </p>
            {contract.signedAt && (
              <p className="mt-2 text-xs text-emerald-700">
                업로드 일시: {format(new Date(contract.signedAt), 'yyyy-MM-dd HH:mm', { locale: ko })}
              </p>
            )}
          </div>
          <div className="flex gap-2">
            <Button
              variant="outline"
              onClick={() => signedFileInputRef.current?.click()}
              loading={signedUploading}
              disabled={signedUploading}
            >
              PDF 업로드
            </Button>
            {contract.signedPdfUrl && (
              <a
                className="inline-flex items-center rounded-md border border-gray-300 px-3 py-2 text-sm text-gray-700 hover:bg-gray-50"
                href={`/api/ctc/contracts/${contract.id}/signed-pdf`}
                target="_blank"
                rel="noreferrer"
              >
                새 창 열기
              </a>
            )}
          </div>
        </div>
        {contract.signedPdfUrl ? (
          <div className="mt-4 overflow-hidden rounded-md border border-gray-200 bg-gray-50">
            <iframe
              title="계약서 날인본 미리보기"
              src={`/api/ctc/contracts/${contract.id}/signed-pdf`}
              className="h-[720px] w-full bg-white"
            />
          </div>
        ) : (
          <div className="mt-4 rounded-md border border-dashed border-gray-300 bg-gray-50 px-4 py-8 text-center text-sm text-gray-500">
            업로드된 계약서 날인본이 없습니다.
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
                {gFields
                  .filter((f) => !(editMode && editMeta.contractType === 'SERVICE' && MIDDLE_PAYMENT_FIELDS.has(f.name)))
                  .map((f) =>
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
                {editMode && editMeta.contractType === 'SERVICE' && groupName === '대금지급' && (
                  <MiddlePaymentEditor
                    payments={middlePayments}
                    onAdd={addMiddlePayment}
                    onRemove={removeMiddlePayment}
                    onUpdate={updateMiddlePayment}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialog
        open={confirmDelete}
        title="계약 삭제"
        message={
          contract.status !== 'DRAFT'
            ? `⚠️ [${contract.contractNo}] 은(는) 확정된 계약입니다.\n삭제 시 복구할 수 없으며 관련 청구 일정도 함께 삭제됩니다.\n정말 삭제하시겠습니까?`
            : '이 계약을 삭제하시겠습니까? 삭제 후 복구되지 않습니다.'
        }
        confirmLabel="삭제"
        confirmVariant="danger"
        onConfirm={handleDelete}
        onClose={() => setConfirmDelete(false)}
      />

      <SubmitApprovalModal
        open={showApprovalModal}
        onClose={() => setShowApprovalModal(false)}
        onSubmit={handleSubmitApproval}
        submitting={submittingApproval}
      />

      {/* 계약서 탭 닫는 태그 */}
      </>
      )}

      {/* 세트 메일 발송 모달 — 탭 외부에서 항상 렌더 */}
      <SendSetModal
        open={showSendSetModal}
        onClose={() => setShowSendSetModal(false)}
        contractId={id}
        contractNo={contract.contractNo}
        customerName={contract.customer.name}
        contractType={contract.contractType}
        templateData={contract.templateData as Record<string, string> | null}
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

function formatCurrency(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '')
  if (!digits) return ''
  return Number(digits).toLocaleString('ko-KR')
}

function toKoreanDate(raw: string): string {
  const digitsOnly = raw.replace(/[^\d]/g, '')
  if (digitsOnly.length === 8) {
    const y = digitsOnly.slice(0, 4)
    const m = parseInt(digitsOnly.slice(4, 6), 10)
    const d = parseInt(digitsOnly.slice(6, 8), 10)
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return `${y}년 ${m}월 ${d}일`
  }
  const match = raw.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/)
  if (match) {
    const m = parseInt(match[2], 10)
    const d = parseInt(match[3], 10)
    if (m >= 1 && m <= 12 && d >= 1 && d <= 31) return `${match[1]}년 ${m}월 ${d}일`
  }
  return raw
}

const KOREAN_DATE_FIELDS = new Set([
  '계약종료일', '사업연도_시작', '사업연도_종료', '제출기한',
])

function toKoreanAmount(raw: string): string {
  const digits = raw.replace(/[^\d]/g, '')
  if (!digits) return raw
  const num = parseInt(digits, 10)
  if (isNaN(num) || num <= 0) return raw

  const DIGIT = ['', '일', '이', '삼', '사', '오', '육', '칠', '팔', '구']
  const PLACE4 = ['', '십', '백', '천']

  function convert4(n: number): string {
    if (n === 0) return ''
    let s = ''
    for (let p = 3; p >= 0; p--) {
      const d = Math.floor(n / Math.pow(10, p)) % 10
      if (d === 0) continue
      if (d === 1 && p > 0) s += PLACE4[p]
      else s += DIGIT[d] + PLACE4[p]
    }
    return s
  }

  const eok = Math.floor(num / 100_000_000)
  const man = Math.floor((num % 100_000_000) / 10_000)
  const rest = num % 10_000

  let result = ''
  if (eok > 0) result += convert4(eok) + '억'
  if (man > 0) result += convert4(man) + '만'
  if (rest > 0) result += convert4(rest)

  return result + '원'
}

const KOREAN_AMOUNT_FIELDS = new Set(['용역보수_한글'])
const AUTO_FILL_ON_FOCUS_FIELDS = new Set(['착수금_지급일', '잔금_지급일'])
const MIDDLE_PAYMENT_FIELDS = new Set(['중도금_지급일', '중도금_금액'])

function parseMiddlePayments(data: Record<string, string>): MiddlePayment[] {
  const rawList = data['중도금_목록']
  if (rawList) {
    try {
      const parsed: unknown = JSON.parse(rawList)
      if (Array.isArray(parsed)) {
        const payments = parsed
          .map((item, idx) => {
            if (typeof item !== 'object' || item === null) return null
            const row = item as Record<string, unknown>
            return {
              id: `middle-${idx + 1}`,
              paymentDate: typeof row.paymentDate === 'string' ? row.paymentDate : '',
              amount: typeof row.amount === 'string' ? row.amount : '',
            }
          })
          .filter((payment): payment is MiddlePayment => payment !== null)
        if (payments.length > 0) return payments
      }
    } catch {
      // 과거 저장값이 JSON이 아니면 단일 중도금 필드로 복원한다.
    }
  }

  return [{
    id: 'middle-1',
    paymentDate: data['중도금_지급일'] ?? '',
    amount: data['중도금_금액'] ?? '',
  }]
}

function normalizeMiddlePaymentData(
  data: Record<string, string>,
  payments: MiddlePayment[],
): Record<string, string> {
  const activePayments = payments
    .map((payment) => ({
      paymentDate: payment.paymentDate.trim(),
      amount: payment.amount.trim(),
    }))
    .filter((payment) => payment.paymentDate || payment.amount)

  const next = { ...data }
  next['중도금_목록'] = JSON.stringify(activePayments)

  if (activePayments.length === 0) {
    next['중도금_지급일'] = ''
    next['중도금_금액'] = ''
    return next
  }

  next['중도금_지급일'] = activePayments
    .map((payment, idx) => `${activePayments.length > 1 ? `${idx + 1}차 ` : ''}중도금: ${payment.paymentDate}`)
    .join('\n')
  next['중도금_금액'] = activePayments
    .map((payment, idx) => `${activePayments.length > 1 ? `${idx + 1}차 ` : ''}중도금: ${payment.amount}`)
    .join('\n')

  activePayments.forEach((payment, idx) => {
    const order = idx + 1
    next[`중도금_${order}_지급일`] = payment.paymentDate
    next[`중도금_${order}_금액`] = payment.amount
  })

  return next
}

function MiddlePaymentEditor({
  payments,
  onAdd,
  onRemove,
  onUpdate,
}: {
  payments: MiddlePayment[]
  onAdd: () => void
  onRemove: (id: string) => void
  onUpdate: (id: string, patch: Partial<MiddlePayment>) => void
}) {
  return (
    <div className="col-span-2 space-y-3 rounded-md border border-gray-200 bg-white p-3">
      <div className="flex items-center justify-between">
        <div>
          <div className="text-sm font-semibold text-gray-700">중도금</div>
          <p className="text-xs text-gray-500">필요한 만큼 추가하고, 사용하지 않는 행은 비워두거나 삭제하세요.</p>
        </div>
        <button type="button" className="text-xs text-blue-600 hover:underline" onClick={onAdd}>
          + 중도금 추가
        </button>
      </div>

      {payments.map((payment, idx) => (
        <div key={payment.id} className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
          <Input
            label={`${idx + 1}차 중도금 지급일`}
            placeholder="예: 2026년 8월 31일"
            value={payment.paymentDate}
            onChange={(e) => onUpdate(payment.id, { paymentDate: e.target.value })}
            onBlur={(e) => onUpdate(payment.id, { paymentDate: toKoreanDate(e.target.value) })}
          />
          <div>
            <label className="form-label">{idx + 1}차 중도금 금액 (원)</label>
            <input
              className="form-input"
              type="text"
              inputMode="numeric"
              placeholder="예: 4,000,000"
              value={payment.amount}
              onChange={(e) => onUpdate(payment.id, { amount: formatCurrency(e.target.value) })}
            />
          </div>
          <button
            type="button"
            className="mb-1 rounded border border-gray-200 px-3 py-2 text-xs text-red-500 hover:border-red-200 hover:bg-red-50 disabled:cursor-not-allowed disabled:text-gray-300"
            disabled={payments.length === 1}
            onClick={() => onRemove(payment.id)}
          >
            삭제
          </button>
        </div>
      ))}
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
        {field.helpText && <p className="mt-1 text-xs text-gray-500">{field.helpText}</p>}
      </div>
    )
  }

  if (field.type === 'currency') {
    return (
      <div className="w-full">
        <label className="form-label">
          {field.label}
          {field.required && <span className="ml-1 text-red-500">*</span>}
        </label>
        <input
          className="form-input"
          type="text"
          inputMode="numeric"
          placeholder={field.placeholder}
          value={value}
          onChange={(e) => onChange(formatCurrency(e.target.value))}
        />
        {field.helpText && <p className="mt-1 text-xs text-gray-500">{field.helpText}</p>}
      </div>
    )
  }

  const isKoreanDateField = KOREAN_DATE_FIELDS.has(field.name)
  const isKoreanAmountField = KOREAN_AMOUNT_FIELDS.has(field.name)
  const isAutoFillOnFocus = AUTO_FILL_ON_FOCUS_FIELDS.has(field.name)

  return (
    <Input
      label={field.label}
      required={field.required}
      type={field.type === 'number' ? 'number' : 'text'}
      placeholder={field.placeholder}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onBlur={
        isKoreanDateField ? (e) => onChange(toKoreanDate(e.target.value))
        : isKoreanAmountField ? (e) => onChange(toKoreanAmount(e.target.value))
        : undefined
      }
      onFocus={
        isAutoFillOnFocus
          ? () => { if (!value && field.placeholder) onChange(field.placeholder) }
          : undefined
      }
    />
  )
}
