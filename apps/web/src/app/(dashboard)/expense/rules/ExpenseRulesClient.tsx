'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { useCallback, useEffect, useState } from 'react'

type Rule = {
  id: string
  keyword: string
  target: RuleTarget
  expenseCategory: ExpenseCategory
  priority: number
  isActive: boolean
  memo: string | null
}

type RuleTarget = 'ALL' | 'MERCHANT_NAME' | 'MERCHANT_CATEGORY'
type ExpenseCategory = 'MEAL' | 'TRANSPORT' | 'ENTERTAINMENT' | 'SUPPLIES' | 'TRAVEL' | 'WELFARE' | 'COMMUNICATION' | 'EDUCATION' | 'VEHICLE_MAINTENANCE' | 'COMMISSION' | 'OTHER'
type CategoryOption = {
  code: ExpenseCategory
  label: string
  isActive: boolean
}

const TARGET_OPTIONS: Array<[RuleTarget, string]> = [
  ['MERCHANT_CATEGORY', '가맹점업종명'],
  ['MERCHANT_NAME', '가맹점명'],
  ['ALL', '전체'],
]

const DEFAULT_CATEGORY_OPTIONS: Array<[ExpenseCategory, string]> = [
  ['MEAL', '식대'],
  ['TRANSPORT', '교통비'],
  ['ENTERTAINMENT', '접대비'],
  ['SUPPLIES', '소모품비'],
  ['TRAVEL', '출장비'],
  ['WELFARE', '복리후생비'],
  ['COMMUNICATION', '통신비'],
  ['EDUCATION', '교육훈련비'],
  ['VEHICLE_MAINTENANCE', '차량유지비'],
  ['COMMISSION', '지급수수료'],
  ['OTHER', '기타'],
]

const targetLabel = Object.fromEntries(TARGET_OPTIONS) as Record<RuleTarget, string>

export function ExpenseRulesClient({ canEdit }: { canEdit: boolean }) {
  const [rules, setRules] = useState<Rule[]>([])
  const [categoryOptions, setCategoryOptions] = useState<CategoryOption[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [form, setForm] = useState({
    keyword: '',
    target: 'MERCHANT_CATEGORY' as RuleTarget,
    expenseCategory: 'MEAL' as ExpenseCategory,
    priority: '100',
    memo: '',
  })

  const displayCategoryOptions = categoryOptions.length > 0
    ? categoryOptions.filter((category) => category.isActive).map((category) => [category.code, category.label] as [ExpenseCategory, string])
    : DEFAULT_CATEGORY_OPTIONS
  const categoryLabel = Object.fromEntries(
    categoryOptions.length > 0
      ? categoryOptions.map((category) => [category.code, category.label] as [ExpenseCategory, string])
      : DEFAULT_CATEGORY_OPTIONS,
  ) as Record<ExpenseCategory, string>

  const fetchRules = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/expense/classification-rules', { credentials: 'same-origin' })
      const json = await res.json()
      setRules(json.data ?? [])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { fetchRules() }, [fetchRules])

  useEffect(() => {
    async function fetchCategories() {
      const res = await fetch('/api/expense/categories?activeOnly=false', { credentials: 'same-origin' })
      const json = await res.json().catch(() => ({}))
      setCategoryOptions(json.data ?? [])
    }
    fetchCategories()
  }, [])

  async function createRule() {
    if (!form.keyword.trim()) {
      setMessage('키워드를 입력하세요.')
      return
    }

    setSaving(true)
    setMessage('')
    try {
      const res = await fetch('/api/expense/classification-rules', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify({
          keyword: form.keyword.trim(),
          target: form.target,
          expenseCategory: form.expenseCategory,
          priority: Number(form.priority) || 100,
          memo: form.memo.trim() || undefined,
        }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setMessage(json.error?.formErrors?.[0] ?? json.error ?? '규칙을 저장하지 못했습니다.')
        return
      }
      setForm((prev) => ({ ...prev, keyword: '', memo: '' }))
      setMessage('자동분류 규칙을 추가했습니다.')
      fetchRules()
    } finally {
      setSaving(false)
    }
  }

  async function patchRule(id: string, patch: Partial<Rule>) {
    setSaving(true)
    setMessage('')
    try {
      const res = await fetch(`/api/expense/classification-rules/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'same-origin',
        body: JSON.stringify(patch),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setMessage(json.error ?? '규칙을 수정하지 못했습니다.')
        return
      }
      fetchRules()
    } finally {
      setSaving(false)
    }
  }

  async function deleteRule(rule: Rule) {
    const ok = window.confirm(`"${rule.keyword}" 자동분류 규칙을 삭제할까요?`)
    if (!ok) return

    setSaving(true)
    setMessage('')
    try {
      const res = await fetch(`/api/expense/classification-rules/${rule.id}`, {
        method: 'DELETE',
        credentials: 'same-origin',
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) {
        setMessage(json.error ?? '규칙을 삭제하지 못했습니다.')
        return
      }
      setMessage('자동분류 규칙을 삭제했습니다.')
      fetchRules()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold">자동분류 규칙</h1>
        <p className="mt-1 text-sm text-gray-500">카드 사용내역 업로드 시 키워드 기준으로 경비분류를 먼저 입력합니다.</p>
      </div>

      {message && <div className="rounded-md bg-gray-50 px-4 py-3 text-sm text-gray-700">{message}</div>}

      <div className="rounded-md border border-gray-200 bg-white p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold text-gray-900">규칙 추가</h2>
          <Badge variant={canEdit ? 'active' : 'pending'}>{canEdit ? '편집 가능' : '조회 전용'}</Badge>
        </div>
        <div className="grid grid-cols-12 gap-2">
          <select className="form-input col-span-2" value={form.target} disabled={!canEdit} onChange={(e) => setForm((p) => ({ ...p, target: e.target.value as RuleTarget }))}>
            {TARGET_OPTIONS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <input className="form-input col-span-3" placeholder="키워드 예: 한식, 골프, 택시" value={form.keyword} disabled={!canEdit} onChange={(e) => setForm((p) => ({ ...p, keyword: e.target.value }))} />
          <select className="form-input col-span-2" value={form.expenseCategory} disabled={!canEdit} onChange={(e) => setForm((p) => ({ ...p, expenseCategory: e.target.value as ExpenseCategory }))}>
            {displayCategoryOptions.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          <input className="form-input col-span-1" placeholder="순서" value={form.priority} disabled={!canEdit} onChange={(e) => setForm((p) => ({ ...p, priority: e.target.value }))} />
          <input className="form-input col-span-3" placeholder="메모" value={form.memo} disabled={!canEdit} onChange={(e) => setForm((p) => ({ ...p, memo: e.target.value }))} />
          <Button variant="primary" onClick={createRule} disabled={!canEdit || saving}>추가</Button>
        </div>
      </div>

      <div className="overflow-hidden rounded-md border border-gray-200 bg-white">
        <table className="data-table">
          <thead>
            <tr>
              <th className="w-36">적용대상</th>
              <th>키워드</th>
              <th className="w-36">분류</th>
              <th className="w-20">순서</th>
              <th className="w-24">상태</th>
              <th>메모</th>
              <th className="w-40">처리</th>
            </tr>
          </thead>
          <tbody>
            {loading && <tr><td colSpan={7} className="py-10 text-center text-gray-400">불러오는 중...</td></tr>}
            {!loading && rules.length === 0 && <tr><td colSpan={7} className="py-10 text-center text-gray-400">등록된 자동분류 규칙이 없습니다.</td></tr>}
            {!loading && rules.map((rule) => (
              <tr key={rule.id}>
                <td>{targetLabel[rule.target]}</td>
                <td className="font-medium">{rule.keyword}</td>
                <td>{categoryLabel[rule.expenseCategory] ?? rule.expenseCategory}</td>
                <td className="font-mono text-xs">{rule.priority}</td>
                <td><Badge variant={rule.isActive ? 'approved' : 'closed'}>{rule.isActive ? '활성' : '비활성'}</Badge></td>
                <td className="text-sm text-gray-500">{rule.memo ?? '-'}</td>
                <td className="space-x-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!canEdit || saving}
                    onClick={() => patchRule(rule.id, { isActive: !rule.isActive })}
                  >
                    {rule.isActive ? '비활성' : '활성'}
                  </Button>
                  <Button variant="danger" size="sm" disabled={!canEdit || saving} onClick={() => deleteRule(rule)}>
                    삭제
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
