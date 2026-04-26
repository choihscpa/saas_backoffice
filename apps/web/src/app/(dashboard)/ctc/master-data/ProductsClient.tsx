'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Input'
import { Modal } from '@/components/ui/Modal'
import { Select } from '@/components/ui/Select'
import { useToast } from '@/components/ui/Toast'
import { useCallback, useEffect, useState } from 'react'

type Product = {
  id: string
  code: string
  name: string
  unit: 'USER' | 'COUNT' | 'MONTH'
  basePrice: string
  isActive: boolean
  updatedAt: string
}

const unitLabel: Record<string, string> = {
  USER: '사용자 수', COUNT: '건수', MONTH: '월정액',
}
const unitOptions = [
  { value: 'USER', label: '사용자 수' },
  { value: 'COUNT', label: '건수' },
  { value: 'MONTH', label: '월정액' },
]

function formatAmount(val: string) {
  return Number(val).toLocaleString('ko-KR') + '원'
}

export function ProductsClient() {
  const toast = useToast()
  const [products, setProducts] = useState<Product[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [createOpen, setCreateOpen] = useState(false)
  const [editTarget, setEditTarget] = useState<Product | null>(null)

  const fetchProducts = useCallback(async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams(search ? { search } : {})
      const res = await fetch(`/api/ctc/products?${params}`)
      const json = await res.json()
      setProducts(json.data)
    } catch {
      toast.error('상품 목록을 불러오지 못했습니다')
    } finally {
      setLoading(false)
    }
  }, [search, toast])

  useEffect(() => { fetchProducts() }, [fetchProducts])

  async function toggleActive(p: Product) {
    const res = await fetch(`/api/ctc/products/${p.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: !p.isActive }),
    })
    if (res.ok) {
      toast.success(`${p.name} 상품이 ${p.isActive ? '비활성화' : '활성화'}되었습니다`)
      fetchProducts()
    } else {
      toast.error('처리에 실패했습니다')
    }
  }

  return (
    <div>
      <div className="flex items-center justify-between mb-5">
        <div>
          <h2 className="text-base font-bold text-gray-900">상품 · 단가표</h2>
          <p className="text-sm text-gray-500 mt-0.5">전체 {products.length}개</p>
        </div>
        <Button onClick={() => setCreateOpen(true)}>+ 상품 추가</Button>
      </div>

      <div className="bg-white rounded-lg border border-gray-200 p-4 mb-4">
        <input
          type="text"
          placeholder="상품명 또는 코드 검색"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="form-input w-64"
        />
      </div>

      <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
        <table className="data-table">
          <thead>
            <tr>
              <th>상품 코드</th>
              <th>상품명</th>
              <th>단위</th>
              <th className="text-right">기본 단가</th>
              <th>상태</th>
              <th className="text-right">작업</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr><td colSpan={6} className="py-12 text-center text-gray-400">불러오는 중...</td></tr>
            ) : products.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-16 text-center">
                  <p className="text-gray-400 mb-3">📦 등록된 상품이 없습니다</p>
                  <Button onClick={() => setCreateOpen(true)}>+ 첫 상품 추가하기</Button>
                </td>
              </tr>
            ) : (
              products.map((p) => (
                <tr key={p.id}>
                  <td><code className="text-xs bg-gray-100 px-2 py-0.5 rounded">{p.code}</code></td>
                  <td className="font-medium">{p.name}</td>
                  <td><Badge variant="default">{unitLabel[p.unit]}</Badge></td>
                  <td className="text-right font-mono">{formatAmount(p.basePrice)}</td>
                  <td>
                    <Badge variant={p.isActive ? 'approved' : 'closed'}>
                      {p.isActive ? '활성' : '비활성'}
                    </Badge>
                  </td>
                  <td className="text-right">
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="ghost" onClick={() => setEditTarget(p)}>수정</Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        className={p.isActive ? 'text-red-600 hover:bg-red-50' : 'text-emerald-600 hover:bg-emerald-50'}
                        onClick={() => toggleActive(p)}
                      >
                        {p.isActive ? '비활성화' : '활성화'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <ProductFormModal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSuccess={() => { setCreateOpen(false); fetchProducts() }}
      />

      {editTarget && (
        <ProductFormModal
          open
          product={editTarget}
          onClose={() => setEditTarget(null)}
          onSuccess={() => { setEditTarget(null); fetchProducts() }}
        />
      )}
    </div>
  )
}

function ProductFormModal({ open, onClose, onSuccess, product }: {
  open: boolean; onClose: () => void; onSuccess: () => void; product?: Product
}) {
  const toast = useToast()
  const [loading, setLoading] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [form, setForm] = useState({
    code: product?.code ?? '',
    name: product?.name ?? '',
    unit: product?.unit ?? 'MONTH',
    basePrice: product ? String(Number(product.basePrice)) : '',
  })

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setErrors({})
    setLoading(true)
    try {
      const url = product ? `/api/ctc/products/${product.id}` : '/api/ctc/products'
      const method = product ? 'PATCH' : 'POST'
      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, basePrice: Number(form.basePrice) }),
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
      toast.success(product ? '상품 정보가 수정되었습니다' : '상품이 추가되었습니다')
      onSuccess()
    } finally {
      setLoading(false)
    }
  }

  return (
    <Modal open={open} onClose={onClose} title={product ? '상품 수정' : '상품 추가'} size="sm">
      <form onSubmit={handleSubmit} className="space-y-4">
        <Input
          label="상품 코드" required
          value={form.code}
          onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
          error={errors.code}
          placeholder="예: SW-BASIC"
          disabled={!!product}
        />
        <Input
          label="상품명" required
          value={form.name}
          onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
          error={errors.name}
          placeholder="예: 기본 구독 서비스"
        />
        <Select
          label="단위" required
          value={form.unit}
          onChange={(e) => setForm((f) => ({ ...f, unit: e.target.value as Product['unit'] }))}
          options={unitOptions}
        />
        <Input
          label="기본 단가 (원)" required
          type="number"
          min="0"
          value={form.basePrice}
          onChange={(e) => setForm((f) => ({ ...f, basePrice: e.target.value }))}
          error={errors.basePrice}
          placeholder="예: 100000"
        />
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="outline" type="button" onClick={onClose}>취소</Button>
          <Button type="submit" loading={loading}>저장</Button>
        </div>
      </form>
    </Modal>
  )
}
