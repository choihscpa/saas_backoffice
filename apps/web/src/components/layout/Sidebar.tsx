'use client'

import { cn } from '@/lib/cn'
import Link from 'next/link'
import { usePathname } from 'next/navigation'

type NavItem = {
  label: string
  href: string
  icon?: string
  children?: NavItem[]
}

const navItems: NavItem[] = [
  {
    label: '대시보드',
    href: '/',
    icon: '🏠',
  },
  {
    label: '관리자',
    href: '/admin',
    icon: '⚙️',
    children: [
      { label: '사용자 관리', href: '/admin/users' },
      { label: '부서 관리', href: '/admin/departments' },
      { label: '시스템 설정', href: '/admin/settings' },
    ],
  },
  {
    label: 'Contract-to-Cash',
    href: '/ctc',
    icon: '📄',
    children: [
      { label: '마스터 데이터', href: '/ctc/master-data' },
      { label: '계약 초안', href: '/ctc/contract-draft' },
      { label: '계약 결재', href: '/ctc/contract-approval' },
      { label: '제안서', href: '/ctc/proposal' },
      { label: '청구 일정', href: '/ctc/billing' },
      { label: '수금 관리', href: '/ctc/collection' },
    ],
  },
  {
    label: '경비청구',
    href: '/expense',
    icon: '🧾',
    children: [
      { label: '경비 결의서', href: '/expense/voucher' },
      { label: '카드 내역', href: '/expense/card' },
    ],
  },
  {
    label: '내부자금대장',
    href: '/fund',
    icon: '💰',
    children: [
      { label: '자금 잔액', href: '/fund/balance' },
      { label: '거래 내역', href: '/fund/transactions' },
      { label: '내부 정산', href: '/fund/settlement' },
    ],
  },
  {
    label: '내 업무',
    href: '/mypage',
    icon: '👤',
    children: [
      { label: '결재 수신함', href: '/mypage/approvals' },
      { label: '알림', href: '/mypage/notifications' },
    ],
  },
]

function NavItemRow({ item, depth = 0 }: { item: NavItem; depth?: number }) {
  const pathname = usePathname()
  const isActive = pathname === item.href || (item.href !== '/' && pathname.startsWith(item.href))

  if (item.children) {
    const isOpen = item.href === '/' ? false : pathname.startsWith(item.href)
    return (
      <div>
        <div
          className={cn(
            'flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-md cursor-default',
            'text-gray-500',
            depth === 0 && 'mt-1',
          )}
        >
          {item.icon && <span className="text-base">{item.icon}</span>}
          <span>{item.label}</span>
        </div>
        {(isOpen || depth > 0) && (
          <div className="ml-4 border-l border-gray-200 pl-2 mt-0.5 space-y-0.5">
            {item.children.map((child) => (
              <NavItemRow key={child.href} item={child} depth={depth + 1} />
            ))}
          </div>
        )}
        {!isOpen && depth === 0 && (
          <div className="ml-4 border-l border-gray-200 pl-2 mt-0.5 space-y-0.5">
            {item.children.map((child) => (
              <NavItemRow key={child.href} item={child} depth={depth + 1} />
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <Link
      href={item.href}
      className={cn(
        'flex items-center gap-2 px-3 py-1.5 text-sm rounded-md transition-colors',
        depth === 0 && 'font-medium',
        isActive
          ? 'bg-primary-50 text-primary-800 font-medium'
          : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900',
      )}
    >
      {item.icon && <span className="text-base">{item.icon}</span>}
      <span>{item.label}</span>
    </Link>
  )
}

export function Sidebar() {
  return (
    <aside className="w-56 flex-shrink-0 bg-white border-r border-gray-200 flex flex-col h-full">
      {/* 로고 */}
      <div className="h-14 flex items-center px-4 border-b border-gray-200">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 bg-primary-800 rounded-lg text-white text-sm font-bold flex items-center justify-center">
            B
          </div>
          <span className="text-sm font-semibold text-gray-900">백오피스</span>
        </div>
      </div>

      {/* 메뉴 */}
      <nav className="flex-1 overflow-y-auto py-3 px-2 space-y-0.5">
        {navItems.map((item) => (
          <NavItemRow key={item.href} item={item} />
        ))}
      </nav>
    </aside>
  )
}
