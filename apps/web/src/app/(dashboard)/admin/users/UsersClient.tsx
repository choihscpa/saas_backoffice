'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { ConfirmDialog } from '@/components/ui/ConfirmDialog'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Pagination } from '@/components/ui/Pagination'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/Toast'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import { useCallback, useEffect, useState } from 'react'

type Department = { id: number; name: string; code: string }

type User = {
  id: string
  email: string
  name: string
  role: 'ADMIN' | 'MANAGER' | 'MEMBER' | 'VIEWER'
  isActive: boolean
  lastLoginAt: string | null
  createdAt: string
  department: { id: number; name: string } | null
}

type Meta = { total: number; page: number; totalPages: number }

const roleOptions = [
  { value: 'ADMIN', label: '관리자' },
  { value: 'MANAGER', label: '매니저' },
  { value: 'MEMBER', label: '일반' },
  { value: 'VIEWER', label: '조회' },
]

const roleLabel: Record<string, string> = {
  ADMIN: '관리자', MANAGER: '매니저', MEMBER: '일반', VIEWER: '조회',
}
const roleBadge: Record<string, 'active' | 'approved' | 'pending' | 'closed'> = {
  ADMIN: 'active', MANAGER: 'approved', MEMBER: 'pending', VIEWER: 'closed',
}

type Props = {
  departments: Department[]
  isAdmin: boolean
}

export function UsersClient({ departments, isAdmin }: Props) {
  const toast = useToast()
  const [users, setUsers] = useState<User[]>([])
  const [meta, setMeta] = useState<Meta>({ total: 0, page: 1, totalPages: 1 })
  const [loading, setLoading] = useState(true)

  // 필터
  const [search, setSearch] = useState('')
  const [filterRole, setFilterRole] = useState('')
  const [filterDept, setFilterDept] = useState('')
  const [page, setPage] = useState(1)

  // 모달
  const [createOpen, setCreateOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<User | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<User | null>(null)

  const fetchUsers = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams({
        page: String(page),
        ...(search && { search }),
        ...(filterRole && { role: filterRole }),
        ...(filterDept && { departmentId: filterDept }),
      })
      const res = await fetch(`/api/admin/users?${params}`)
      if (!res.ok) throw new Error()
      const json = await res.json()
      setUsers(json.data)
      setMeta(json.meta)
    } catch {
      toast.error('사용자 목록을 불러오지 못했습니다')
    } finally {
      setLoading(false)
    }
  }, [page, search, filterRole, filterDept, toast])

  useEffect(() => { fetchUsers() }, [fetchUsers])

  async function handleDeactivate() {
    if (!deleteTarget) return
    const res = await fetch(`/api/admin/users/${deleteTarget.id}`, { method: 'DELETE' })
    if (res.ok) {
      toast.success(`${deleteTarget.name} 계정을 비활성화했습니다`)
      setDeleteTarget(null)
      fetchUsers()
    } else {
      const data = await res.json()
      toast.error(data.error ?? '처리에 실패했습니다')
    }
  }

  const deptOptions = departments.map((d) => ({ value: String(d.id), label: d.name }))

  return (
    <div>
      {/* 헤더 */}
      <div className="flex items-center justify-between mb-5">
        <div>
          <h1 className="text-lg font-bold text-gray-900">사용자 관리</h1>
          <p className="text-sm text-gray-500 mt-0.5">전체 {meta.total.toLocaleString()}명</p>
        </div>
        {isAdmin && (
          <Button onClick={() => setCreateOpen(true)}>+ 사용자 추가</Button>
        )}
      </div>

      {/* 필터 */}
      <div className="bg-white rounded-lg border border-gray-200 p-4 mb-4 flex flex-wrap gap-3">
        <div className="w-64">
          <input
            type="text"
            placeholder="이름 또는 이메일 검색"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1) }}
            className="form-input"
          />
        </div>
        <div className="w-36">
          <select
            value={filterRole}
            onChange={(e) => { setFilterRole(e.target.value); setPage(1) }}
            className="form-input bg-white"
          >
            <option value="">전체 역할</option>
            {roleOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
        <div className="w-36">
          <select
            value={filterDept}
            onChange={(e) => { setFilterDept(e.target.value); setPage(1) }}
            className="form-input bg-white"
          >
            <option value="">전체 부서</option>
            {deptOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
          </select>
        </div>
      </div>

      {/* 테이블 */}
      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>이름</th>
              <th>이메일</th>
              <th>역할</th>
              <th>부서</th>
              <th>상태</th>
              <th>마지막 로그인</th>
              <th>등록일</th>
              {isAdmin && <th className="text-right">작업</th>}
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={isAdmin ? 8 : 7} className="py-12 text-center text-gray-400">
                  불러오는 중...
                </td>
              </tr>
            ) : users.length === 0 ? (
              <tr>
                <td colSpan={isAdmin ? 8 : 7} className="py-12 text-center text-gray-400">
                  사용자가 없습니다
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.id}>
                  <td className="font-medium">{u.name}</td>
                  <td className="text-gray-500">{u.email}</td>
                  <td>
                    <Badge variant={roleBadge[u.role]}>{roleLabel[u.role]}</Badge>
                  </td>
                  <td className="text-gray-600">{u.department?.name ?? '-'}</td>
                  <td>
                    <Badge variant={u.isActive ? 'approved' : 'closed'}>
                      {u.isActive ? '활성' : '비활성'}
                    </Badge>
                  </td>
                  <td className="text-gray-500 text-xs">
                    {u.lastLoginAt
                      ? format(new Date(u.lastLoginAt), 'yy.MM.dd HH:mm', { locale: ko })
                      : '-'}
                  </td>
                  <td className="text-gray-500 text-xs">
                    {format(new Date(u.createdAt), 'yy.MM.dd', { locale: ko })}
                  </td>
                  {isAdmin && (
                    <td className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setEditTarget(u)}
                        >
                          수정
                        </Button>
                        {u.isActive && (
                          <Button
                            size="sm"
                            variant="ghost"
                            className="text-red-600 hover:bg-red-50"
                            onClick={() => setDeleteTarget(u)}
                          >
                            비활성화
                          </Button>
                        )}
                      </div>
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>

        <Pagination page={meta.page} totalPages={meta.totalPages} onPageChange={setPage} />
      </div>

      {/* 사용자 생성 모달 */}
      {isAdmin && (
        <CreateUserModal
          open={createOpen}
          onClose={() => setCreateOpen(false)}
          departments={departments}
          onSuccess={() => { setCreateOpen(false); fetchUsers() }}
        />
      )}

      {/* 사용자 수정 모달 */}
      {editTarget && (
        <EditUserModal
          user={editTarget}
          departments={departments}
          onClose={() => setEditTarget(null)}
          onSuccess={() => { setEditTarget(null); fetchUsers() }}
        />
      )}

      {/* 비활성화 확인 */}
      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeactivate}
        title="사용자 비활성화"
        message={`${deleteTarget?.name} 계정을 비활성화하시겠습니까? 해당 사용자는 로그인할 수 없게 됩니다.`}
        confirmLabel="비활성화"
        confirmVariant="danger"
      />
    </div>
  )
}

// ─── 사용자 생성 모달 ───────────────────────────────────────────────────────

function CreateUserModal({
  open, onClose, departments, onSuccess,
}: {
  open: boolean
  onClose: () => void
  departments: Department[]
  onSuccess: () => void
}) {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    email: '', name: '', password: '', role: 'MEMBER', departmentId: '',
  })
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrors({})
    setLoading(true)
    try {
      const res = await fetch('/api/admin/users', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...form,
          departmentId: form.departmentId ? Number(form.departmentId) : null,
        }),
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
      toast.success('사용자가 추가되었습니다')
      onSuccess()
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title="사용자 추가">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="이름" required
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          error={errors.name}
          placeholder="예: 홍길동"
        />
        <Input
          label="이메일" type="email" required
          value={form.email}
          onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
          error={errors.email}
          placeholder="예: user@company.com"
        />
        <Input
          label="비밀번호" type="password" required
          value={form.password}
          onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          error={errors.password}
          placeholder="8자 이상"
        />
        <Select
          label="역할" required
          value={form.role}
          onChange={(e) => setForm((f) => ({ ...f, role: e.target.value }))}
          options={roleOptions}
        />
        <Select
          label="부서"
          value={form.departmentId}
          onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}
          options={departments.map((d) => ({ value: String(d.id), label: d.name }))}
          placeholder="부서 선택 (선택사항)"
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" type="button" onClick={onClose}>취소</Button>
          <Button type="submit" loading={loading}>저장</Button>
        </div>
      </form>
    </Modal>
  )
}

// ─── 사용자 수정 모달 ───────────────────────────────────────────────────────

function EditUserModal({
  user, departments, onClose, onSuccess,
}: {
  user: User
  departments: Department[]
  onClose: () => void
  onSuccess: () => void
}) {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const [form, setForm] = useState({
    name: user.name,
    role: user.role,
    departmentId: user.department ? String(user.department.id) : '',
    password: '',
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setLoading(true)
    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: form.name,
          role: form.role,
          departmentId: form.departmentId ? Number(form.departmentId) : null,
          ...(form.password && { password: form.password }),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error ?? '수정에 실패했습니다')
        return
      }
      toast.success('사용자 정보가 수정되었습니다')
      onSuccess()
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open onClose={onClose} title="사용자 수정">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="이름" required
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
        />
        <Select
          label="역할" required
          value={form.role}
          onChange={(e) => setForm((f) => ({ ...f, role: e.target.value as User['role'] }))}
          options={roleOptions}
        />
        <Select
          label="부서"
          value={form.departmentId}
          onChange={(e) => setForm((f) => ({ ...f, departmentId: e.target.value }))}
          options={departments.map((d) => ({ value: String(d.id), label: d.name }))}
          placeholder="부서 선택 (선택사항)"
        />
        <Input
          label="새 비밀번호 (변경 시만 입력)"
          type="password"
          value={form.password}
          onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))}
          placeholder="변경하지 않으면 비워두세요"
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" type="button" onClick={onClose}>취소</Button>
          <Button type="submit" loading={loading}>저장</Button>
        </div>
      </form>
    </Modal>
  )
}
