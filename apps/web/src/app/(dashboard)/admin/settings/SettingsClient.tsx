'use client'

import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { useEffect, useState } from 'react'

type CompanySettings = {
  companyName: string
  taxHandlerName: string
  taxHandlerEmail: string
}

export function SettingsClient({ isAdmin }: { isAdmin: boolean }) {
  const [settings, setSettings] = useState<CompanySettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    async function loadSettings() {
      setLoading(true)
      setError('')
      try {
        const res = await fetch('/api/settings/company', { credentials: 'same-origin' })
        const json = await res.json()
        if (!res.ok) {
          setError(json.error ?? '시스템 설정을 불러오지 못했습니다')
          return
        }
        setSettings(json.data)
      } catch {
        setError('시스템 설정을 불러오지 못했습니다')
      } finally {
        setLoading(false)
      }
    }
    loadSettings()
  }, [])

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-gray-900">시스템 설정</h1>
          <p className="mt-0.5 text-sm text-gray-500">회사 공통 설정과 운영 상태를 확인합니다.</p>
        </div>
        <Badge variant={isAdmin ? 'active' : 'pending'}>
          {isAdmin ? '관리자' : '조회 권한'}
        </Badge>
      </div>

      {error && <div className="rounded-md bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}

      <div className="rounded-lg border border-gray-200 bg-white">
        <div className="border-b border-gray-100 px-5 py-4">
          <h2 className="text-sm font-semibold text-gray-700">회사 설정</h2>
        </div>
        <div className="grid grid-cols-3 gap-px bg-gray-100">
          <SettingCell label="회사명" value={loading ? '불러오는 중...' : settings?.companyName || '-'} />
          <SettingCell label="세금계산서 담당자" value={loading ? '불러오는 중...' : settings?.taxHandlerName || '-'} />
          <SettingCell label="담당자 이메일" value={loading ? '불러오는 중...' : settings?.taxHandlerEmail || '-'} />
        </div>
      </div>

      <div className="rounded-lg border border-gray-200 bg-white p-5">
        <h2 className="text-sm font-semibold text-gray-700">설정 방식</h2>
        <p className="mt-2 text-sm text-gray-500">
          현재 회사 설정은 환경 변수 기준 읽기 전용입니다. 수정이 필요하면 `.env`의
          `COMPANY_NAME`, `TAX_HANDLER_NAME`, `TAX_HANDLER_EMAIL` 값을 변경한 뒤 개발 서버를 재시작하세요.
        </p>
        <div className="mt-4">
          <Button variant="outline" onClick={() => window.location.reload()}>새로고침</Button>
        </div>
      </div>
    </div>
  )
}

function SettingCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-white p-5">
      <div className="text-xs font-medium text-gray-500">{label}</div>
      <div className="mt-2 text-sm font-semibold text-gray-900">{value}</div>
    </div>
  )
}
