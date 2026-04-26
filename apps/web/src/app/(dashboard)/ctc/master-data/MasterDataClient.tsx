'use client'

import { useState } from 'react'
import { CustomersClient } from './CustomersClient'
import { ProductsClient } from './ProductsClient'

type Tab = 'customers' | 'products'

const tabs: { id: Tab; label: string }[] = [
  { id: 'customers', label: '고객사' },
  { id: 'products', label: '상품 · 단가' },
]

export function MasterDataClient() {
  const [tab, setTab] = useState<Tab>('customers')

  return (
    <div>
      {/* 탭 */}
      <div className="flex gap-0 border-b border-gray-200 mb-6">
        {tabs.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className={`px-5 py-2.5 text-sm font-medium border-b-2 transition-colors ${
              tab === t.id
                ? 'border-primary-800 text-primary-800'
                : 'border-transparent text-gray-500 hover:text-gray-700'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'customers' && <CustomersClient />}
      {tab === 'products' && <ProductsClient />}
    </div>
  )
}
