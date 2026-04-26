import { getCurrentUser } from '@/lib/auth'
import { db } from '@/lib/db'
import Link from 'next/link'

async function getStats() {
  const [userCount, customerCount, contractCount, pendingApprovals] = await Promise.all([
    db.user.count({ where: { isActive: true } }),
    db.customer.count({ where: { isActive: true } }),
    db.contract.count(),
    db.contractApproval.count({ where: { status: 'PENDING' } }),
  ])
  return { userCount, customerCount, contractCount, pendingApprovals }
}

export default async function DashboardPage() {
  const user = await getCurrentUser()
  const stats = await getStats()

  const cards = [
    { label: '활성 사용자', value: stats.userCount, unit: '명', href: '/admin/users', color: 'bg-blue-50 text-blue-700' },
    { label: '고객사', value: stats.customerCount, unit: '개', href: '/ctc/master-data', color: 'bg-emerald-50 text-emerald-700' },
    { label: '계약', value: stats.contractCount, unit: '건', href: '/ctc/contract-draft', color: 'bg-violet-50 text-violet-700' },
    { label: '결재 대기', value: stats.pendingApprovals, unit: '건', href: '/mypage/approvals', color: 'bg-amber-50 text-amber-700' },
  ]

  const quickLinks = [
    { label: '새 계약 작성', href: '/ctc/contract-draft/new', icon: '📄' },
    { label: '경비 결의서 등록', href: '/expense/voucher/new', icon: '🧾' },
    { label: '결재 수신함', href: '/mypage/approvals', icon: '✅' },
    { label: '고객사 관리', href: '/ctc/master-data', icon: '🏢' },
  ]

  return (
    <div className="max-w-5xl mx-auto">
      {/* 인사말 */}
      <div className="mb-6">
        <h1 className="text-xl font-bold text-gray-900">
          안녕하세요, {user?.name}님
        </h1>
        <p className="mt-1 text-sm text-gray-500">오늘도 좋은 하루 되세요.</p>
      </div>

      {/* 통계 카드 */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4 mb-8">
        {cards.map((card) => (
          <Link
            key={card.label}
            href={card.href}
            className="bg-white rounded-lg border border-gray-200 p-5 hover:shadow-sm transition-shadow"
          >
            <p className="text-sm text-gray-500">{card.label}</p>
            <p className="mt-2 text-3xl font-bold text-gray-900">
              {card.value.toLocaleString()}
              <span className={`ml-1 text-sm font-normal px-1.5 py-0.5 rounded ${card.color}`}>
                {card.unit}
              </span>
            </p>
          </Link>
        ))}
      </div>

      {/* 바로가기 */}
      <div className="bg-white rounded-lg border border-gray-200">
        <div className="px-5 py-4 border-b border-gray-100">
          <h2 className="text-sm font-semibold text-gray-700">빠른 메뉴</h2>
        </div>
        <div className="grid grid-cols-2 gap-px bg-gray-100 lg:grid-cols-4">
          {quickLinks.map((link) => (
            <Link
              key={link.label}
              href={link.href}
              className="flex flex-col items-center justify-center gap-2 py-6 bg-white hover:bg-gray-50 transition-colors"
            >
              <span className="text-2xl">{link.icon}</span>
              <span className="text-sm text-gray-700 font-medium">{link.label}</span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}
