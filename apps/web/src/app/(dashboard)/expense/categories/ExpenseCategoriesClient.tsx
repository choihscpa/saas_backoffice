'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { useCallback, useEffect, useState } from 'react'

type Category = {
  code: string
  label: string
  sortOrder: number
  isActive: boolean
  memo: string | null
}

type Draft = {
  label: string
  sortOrder: string
  memo: string
}

export function ExpenseCategoriesClient({ canEdit }: { canEdit: boolean }) {
  const [categories, setCategories] = useState<Category[]>([])
  const [drafts, setDrafts] = useState<Record<string, Draft>>({})
  const [loading, setLoading] = useState(true)
  const [savingCode, setSavingCode] = useState<string | null>(null)
  const [message, setMessage] = useState('')

  const fetchCategories = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/expense/categories?activeOnly=false', { credentials: 'same-origin' })
      const json = await res.json()
      const data = (json.data ?? []) as Category[]
      setCategories(data)
      setDrafts(Object.fromEntries(data.map((category) => [
        category.code,
        {
          label: category.label,
          sortOrder: String(category.sortOrder),
          memo: category.memo ?? '',
        },
      ])))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchCategories() }, [fetchCategories])

  function patchDraft(code: string, patch: Partial<Draft>) {
    setDrafts((prev) => ({
      ...prev,
      [code]: {
        label: prev[code]?.label ?? '',
        sortOrder: prev[code]?.sortOrder ?? '100',
        memo: prev[code]?.memo ?? '',
        ...patch,
      },
    }))
  }

  async function saveCategory(category: Category, patch: Partial<Category> = {}) {
    const draft = drafts[category.code]
    const sortOrder = Number(draft?.sortOrder ?? category.sortOrder)
    if (!draft?.label.trim()) {
      setMessage('분류명을 입력하세요.')
      return
    }
    if (!Number.isInteger(sortOrder) || sortOrder < 1 || sortOrder > 999) {
      setMessage('정렬순서는 1부터 999 사이의 숫자로 입력하세요.')
      return
    }

    setSavingCode(category.code)
    setMessage('')
    try {
      const res = await fetch(`/api/expense/categories/${category.code}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          label: draft.label.trim(),
          sortOrder,
          isActive: patch.isActive ?? category.isActive,
          memo: draft.memo.trim() || null,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setMessage(json.error?.formErrors?.[0] ?? json.error ?? '분류 설정을 저장하지 못했습니다.')
        return
      }
      setMessage('분류 설정을 저장했습니다.')
      fetchCategories()
    } finally {
      setSavingCode(null)
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">분류목록</h1>
          <p className="mt-1 text-sm text-gray-500">카드내역 입력과 자동분류 규칙에서 사용하는 경비분류 선택지를 관리합니다.</p>
        </div>
        <Badge variant={canEdit ? 'active' : 'pending'}>{canEdit ? '편집 가능' : '조회 전용'}</Badge>
      </div>

      {message && <div className="rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-700">{message}</div>}

      <div className="rounded-md border border-gray-200 bg-white p-4">
        <p className="text-sm text-gray-600">
          현재 분류 코드는 기존 카드내역과 결의서 데이터에 연결되어 있어 코드 추가·삭제는 마이그레이션이 필요합니다.
          이 화면에서는 표시명, 사용여부, 정렬순서, 메모를 수정합니다.
        </p>
      </div>

      <div className="overflow-hidden rounded-md border border-gray-200 bg-white">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-48">분류코드</th>
              <th className="w-56">표시명</th>
              <th className="w-28">정렬순서</th>
              <th className="w-28">사용여부</th>
              <th>메모</th>
              <th className="w-40">처리</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={6} className="py-10 text-center text-gray-400">불러오는 중...</td></tr>}
            {!loading && categories.map((category) => {
              const draft = drafts[category.code] ?? { label: category.label, sortOrder: String(category.sortOrder), memo: category.memo ?? '' }
              const saving = savingCode === category.code
              return (
                <tr key={category.code}>
                  <td className="font-mono text-xs">{category.code}</td>
                  <td>
                    <input
                      className="form-input w-full text-sm"
                      value={draft.label}
                      disabled={!canEdit || saving}
                      onChange={(e) => patchDraft(category.code, { label: e.target.value })}
                    />
                  </td>
                  <td>
                    <input
                      className="form-input w-full text-sm"
                      value={draft.sortOrder}
                      disabled={!canEdit || saving}
                      onChange={(e) => patchDraft(category.code, { sortOrder: e.target.value })}
                    />
                  </td>
                  <td>
                    <Badge variant={category.isActive ? 'approved' : 'closed'}>{category.isActive ? '사용' : '미사용'}</Badge>
                  </td>
                  <td>
                    <input
                      className="form-input w-full text-sm"
                      value={draft.memo}
                      placeholder="메모"
                      disabled={!canEdit || saving}
                      onChange={(e) => patchDraft(category.code, { memo: e.target.value })}
                    />
                  </td>
                  <td className="space-x-1">
                    <Button variant="outline" size="sm" disabled={!canEdit || saving} onClick={() => saveCategory(category)}>
                      저장
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={!canEdit || saving}
                      onClick={() => saveCategory(category, { isActive: !category.isActive })}
                    >
                      {category.isActive ? '미사용' : '사용'}
                    </Button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}
