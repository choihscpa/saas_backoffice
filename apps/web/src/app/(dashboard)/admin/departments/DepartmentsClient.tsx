'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { useToast } from '@/components/ui/Toast'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useCallback, useEffect, useState } from 'react'

type Department = {
  id: number
  name: string
  code: string
  isActive: boolean
  createdAt: string
  _count: { users: number }
}

export function DepartmentsClient({
  isAdmin,
  initialDepartments,
}: {
  isAdmin: boolean
  initialDepartments: Department[]
}) {
  const toast = useToast()
  const [departments, setDepartments] = useState<Department[]>(initialDepartments)
  const [loading, setLoading] = useState(false)
  const [createOpen, setCreateOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Department | null>(null)
  const [deactivateTarget, setDeactivateTarget] = useState<Department | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Department | null>(null)

  const fetchDepts = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/departments', { credentials: 'same-origin' })
      const json = await res.json()
      setDepartments(json.data)
    } catch {
      toast.error('부서 목록을 불러오지 못했습니다')
    } finally {
      setLoading(false)
    }
  }, [toast])

  useEffect(() => {
    if (departments.length > 0) return
    fetchDepts()
  }, [departments.length, fetchDepts])

  async function handleDeactivate() {
    if (!deactivateTarget) return
    const res = await fetch(`/api/admin/departments/${deactivateTarget.id}`, { method: 'DELETE', credentials: 'same-origin' })
    if (res.ok) {
      toast.success(`${deactivateTarget.name} 부서를 비활성화했습니다`)
      setDeactivateTarget(null)
      fetchDepts()
    } else {
      const data = await res.json()
      toast.error(data.error ?? '처리에 실패했습니다')
    }
  }

  async function handleDelete() {
    if (!deleteTarget) return
    const res = await fetch(`/api/admin/departments/${deleteTarget.id}?permanent=true`, { method: 'DELETE', credentials: 'same-origin' })
    if (res.ok) {
      toast.success(`${deleteTarget.name} 부서를 완전히 삭제했습니다`)
      setDeleteTarget(null)
      fetchDepts()
    } else {
      const data = await res.json()
      toast.error(data.error ?? '삭제에 실패했습니다')
    }
  }

  async function handleActivate(dept: Department) {
    const res = await fetch(`/api/admin/departments/${dept.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'same-origin',
      body: JSON.stringify({ isActive: true }),
    })
    if (res.ok) {
      toast.success(`${dept.name} 부서가 활성화되었습니다`)
      fetchDepts()
    } else {
      toast.error('처리에 실패했습니다')
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-lg font-bold text-gray-900">부서 관리</h1>
          <p className="text-sm text-gray-500 mt-0.5">전체 {departments.length}개 부서</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setCreateOpen(true)}>+ 부서 추가</Button>
        )}
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>부서명</th>
              <th>부서 코드</th>
              <th>사용자 수</th>
              <th>상태</th>
              <th>생성일</th>
              {isAdmin && <th className="text-right">작업</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="py-12 text-center text-gray-400">
                  불러오는 중...
                </td>
              </tr>
            ) : departments.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 6 : 5} className="py-12 text-center text-gray-400">
                  등록된 부서가 없습니다
                </td>
              </tr>
            ) : (
              departments.map((d) => (
                <tr key={d.id}>
                  <td className="font-medium">{d.name}</td>
                  <td>
                    <code className="text-xs bg-gray-100 px-2 py-0.5 rounded">{d.code}</code>
                  </td>
                  <td className="text-gray-600">{d._count.users}명</td>
                  <td>
                    <Badge variant={d.isActive ? 'approved' : 'closed'}>
                      {d.isActive ? '활성' : '비활성'}
                    </Badge>
                  </td>
                  <td className="text-gray-500 text-xs">
                    {format(new Date(d.createdAt), 'yy.MM.dd', { locale: ko })}
                  </td>
                  {isAdmin && (
                    <td className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button size="sm" variant="ghost" onClick={() => setEditTarget(d)}>
                          수정
                        </Button>
                        {d.isActive ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-orange-600 hover:bg-orange-50"
                            onClick={() => setDeactivateTarget(d)}
                          >
                            비활성화
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-emerald-600 hover:bg-emerald-50"
                            onClick={() => handleActivate(d)}
                          >
                            활성화
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-red-600 hover:bg-red-50"
                          onClick={() => setDeleteTarget(d)}
                        >
                          삭제
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {isAdmin && (
        <CreateDeptModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          onSuccess={() => { setCreateOpen(false); fetchDepts() }}
        />
      )}

      {editTarget && (
        <EditDeptModal
          dept={editTarget}
          onClose={() => setEditTarget(null)}
          onSuccess={() => { setEditTarget(null); fetchDepts() }}
        />
      )}

      {/* 비활성화 확인 */}
      <ConfirmDialog
        open={!!deactivateTarget}
        onClose={() => setDeactivateTarget(null)}
        onConfirm={handleDeactivate}
        title="부서 비활성화"
        message={`${deactivateTarget?.name} 부서를 비활성화하시겠습니까? 소속 사용자(${deactivateTarget?._count.users}명)는 유지되지만 신규 배정이 불가능합니다.`}
        confirmLabel="비활성화"
        confirmVariant="danger"
      />

      {/* 삭제 확인 */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title="부서 완전 삭제"
        message={`${deleteTarget?.name} 부서를 완전히 삭제하시겠습니까? 이 작업은 되돌릴 수 없으며, 소속 사용자가 있으면 삭제할 수 없습니다.`}
        confirmLabel="삭제"
        confirmVariant="danger"
      />
    </div>
  )
}

function CreateDeptModal({ open, onClose, onSuccess }: {
  open: boolean; onClose: () => void; onSuccess: () => void
}) {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const [name, setName] = useState('')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrors({})
    setLoading(true)
    try {
      const res = await fetch('/api/admin/departments', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ name, code }),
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
          toast.error(data.error ?? '생성에 실패했습니다')
        }
        return
      }
      toast.success('부서가 추가되었습니다')
      onSuccess()
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="부서 추가" size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input label="부서명" required value={name}
          onChange={(e) => setName(e.target.value)} error={errors.name}
          placeholder="예: 영업부" />
        <Input label="부서 코드" required value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())} error={errors.code}
          placeholder="예: SALES (영문 대문자)" />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" type="button" onClick={onClose}>취소</Button>
          <Button type="submit" loading={loading}>저장</Button>
        </div>
      </form>
    </Modal>
  )
}

function EditDeptModal({ dept, onClose, onSuccess }: {
  dept: Department; onClose: () => void; onSuccess: () => void
}) {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const [name, setName] = useState(dept.name)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/departments/${dept.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({ name }),
      })
      if (!res.ok) {
        toast.error('수정에 실패했습니다')
        return
      }
      toast.success('부서명이 수정되었습니다')
      onSuccess()
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="부서 수정" size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <p className="form-label">부서 코드</p>
          <code className="text-sm bg-gray-100 px-2 py-1 rounded">{dept.code}</code>
          <p className="form-error">부서 코드는 변경할 수 없습니다</p>
        </div>
        <Input label="부서명" required value={name}
          onChange={(e) => setName(e.target.value)} />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" type="button" onClick={onClose}>취소</Button>
          <Button type="submit" loading={loading}>저장</Button>
        </div>
      </form>
    </Modal>
  )
}
