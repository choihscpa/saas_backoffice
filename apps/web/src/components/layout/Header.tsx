'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

type Props = {
  user: {
    name: string
    email: string
    role: string
  }
}

const roleLabel: Record<string, string> = {
  ADMIN: '관리자',
  MANAGER: '매니저',
  MEMBER: '일반',
  VIEWER: '조회',
}

export function Header({ user }: Props) {
  const router = useRouter()
  const [open, setOpen] = useState(false)

  async function handleLogout() {
    await fetch('/api/auth/logout', { method: 'POST' })
    router.push('/login')
    router.refresh()
  }

  return (
    <header className="h-14 bg-white border-b border-gray-200 flex items-center justify-between px-6 flex-shrink-0">
      <div />

      {/* 사용자 메뉴 */}
      <div className="relative">
        <button
          onClick={() => setOpen((v) => !v)}
          className="flex items-center gap-2 px-3 py-1.5 rounded-md hover:bg-gray-100 transition-colors"
        >
          <div className="w-7 h-7 rounded-full bg-primary-800 text-white text-xs font-bold flex items-center justify-center">
            {user.name.charAt(0)}
          </div>
          <div className="text-left">
            <p className="text-sm font-medium text-gray-900 leading-none">{user.name}</p>
            <p className="text-xs text-gray-500 mt-0.5">{roleLabel[user.role] ?? user.role}</p>
          </div>
          <span className="text-gray-400 text-xs">▾</span>
        </button>

        {open && (
          <>
            <div className="fixed inset-0 z-10" onClick={() => setOpen(false)} />
            <div className="absolute right-0 mt-1 w-48 bg-white rounded-lg shadow-lg border border-gray-200 z-20 py-1">
              <div className="px-4 py-2 border-b border-gray-100">
                <p className="text-xs text-gray-500 truncate">{user.email}</p>
              </div>
              <button
                onClick={handleLogout}
                className="w-full text-left px-4 py-2 text-sm text-red-600 hover:bg-red-50 transition-colors"
              >
                로그아웃
              </button>
            </div>
          </>
        )}
      </div>
    </header>
  )
}
