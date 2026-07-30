'use client'

import { cn } from '@/lib/cn'
import { createContext, useCallback, useContext, useMemo, useState } from 'react'

type ToastType = 'success' | 'error' | 'warning'

type Toast = {
  id: number
  type: ToastType
  message: string
}

type ToastContextType = {
  success: (message: string) => void
  error: (message: string) => void
  warning: (message: string) => void
}

const ToastContext = createContext<ToastContextType | null>(null)

let nextId = 0

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const add = useCallback((type: ToastType, message: string) => {
    const id = ++nextId
    setToasts((prev) => [...prev, { id, type, message }])
    // 성공은 3초, 에러는 수동 닫기
    if (type !== 'error') {
      setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 3000)
    }
  }, [])

  const remove = useCallback((id: number) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  const ctx: ToastContextType = useMemo(() => ({
    success: (m) => add('success', m),
    error: (m) => add('error', m),
    warning: (m) => add('warning', m),
  }), [add])

  const iconMap = { success: '✅', error: '❌', warning: '⚠️' }
  const colorMap = {
    success: 'border-l-emerald-500 bg-white',
    error: 'border-l-red-500 bg-white',
    warning: 'border-l-amber-500 bg-white',
  }

  return (
    <ToastContext.Provider value={ctx}>
      {children}
      <div className="fixed bottom-4 right-4 z-[100] flex flex-col gap-2 w-80">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'flex items-start gap-3 px-4 py-3 rounded shadow-lg border border-gray-200 border-l-4',
              colorMap[t.type],
            )}
          >
            <span>{iconMap[t.type]}</span>
            <p className="flex-1 text-sm text-gray-800">{t.message}</p>
            <button
              onClick={() => remove(t.id)}
              className="text-gray-400 hover:text-gray-600 text-lg leading-none"
              aria-label="닫기"
            >
              ×
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('ToastProvider 안에서 사용해야 합니다')
  return ctx
}
