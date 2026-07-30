'use client'

import { useCallback, useEffect, useState } from 'react'

type SmtpSettings = {
  smtpEmail: string
  smtpHost: string
  smtpPort: number
  hasPassword: boolean
}

type EmailProvider = 'gmail' | 'daum' | 'naver' | 'outlook' | 'custom'

type ApiResponse<T> = {
  data?: T
  error?: string | { formErrors?: string[]; fieldErrors?: Record<string, string[]> }
}

const PROVIDER_CONFIGS = {
  gmail: { host: 'smtp.gmail.com', port: 587 },
  daum: { host: 'smtp.daum.net', port: 465 },
  naver: { host: 'smtp.naver.com', port: 587 },
  outlook: { host: 'smtp.office365.com', port: 587 },
  custom: { host: '', port: 587 },
}

const PROVIDER_LABELS = {
  gmail: 'Gmail',
  daum: 'Daum(다음)',
  naver: 'Naver(네이버)',
  outlook: 'Outlook',
  custom: '직접 입력',
}

function inferProvider(host: string | null | undefined): EmailProvider {
  const entry = (Object.entries(PROVIDER_CONFIGS) as [EmailProvider, { host: string; port: number }][])
    .find(([key, config]) => key !== 'custom' && config.host === host)
  return entry?.[0] ?? 'custom'
}

export default function SmtpSettingsClient() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testing, setTesting] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [settings, setSettings] = useState<SmtpSettings | null>(null)
  const [provider, setProvider] = useState<EmailProvider>('gmail')
  const [formData, setFormData] = useState({
    smtpEmail: '',
    smtpPassword: '',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
  })
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const readApiResponse = useCallback(async function readApiResponse<T>(res: Response): Promise<ApiResponse<T>> {
    const contentType = res.headers.get('content-type') ?? ''
    if (contentType.includes('application/json')) {
      return await res.json() as ApiResponse<T>
    }

    const text = await res.text().catch(() => '')
    return {
      error: text.trim()
        ? `서버가 JSON이 아닌 응답을 반환했습니다: ${text.trim().slice(0, 120)}`
      : '서버 응답을 읽을 수 없습니다',
    }
  }, [])

  const getErrorMessage = useCallback(function getErrorMessage(error: ApiResponse<unknown>['error'], fallback: string): string {
    if (!error) return fallback
    if (typeof error === 'string') return error
    const formError = error.formErrors?.[0]
    if (formError) return formError
    const fieldError = Object.values(error.fieldErrors ?? {})[0]?.[0]
    return fieldError ?? fallback
  }, [])

  function handleProviderChange(newProvider: EmailProvider) {
    setProvider(newProvider)
    if (newProvider !== 'custom') {
      const config = PROVIDER_CONFIGS[newProvider]
      setFormData(prev => ({
        ...prev,
        smtpHost: config.host,
        smtpPort: config.port,
      }))
    }
  }

  const loadSettings = useCallback(async function loadSettings() {
    try {
      const res = await fetch('/api/mypage/smtp-settings')
      if (!res.ok) throw new Error('설정 로드 실패')
      const json = await readApiResponse<SmtpSettings>(res)
      if (!json.data) throw new Error(getErrorMessage(json.error, '설정 로드 실패'))
      const nextSettings = json.data
      setSettings(nextSettings)
      setProvider(inferProvider(nextSettings.smtpHost))
      setFormData(prev => ({
        ...prev,
        smtpEmail: nextSettings.smtpEmail || '',
        smtpHost: nextSettings.smtpHost || 'smtp.gmail.com',
        smtpPort: nextSettings.smtpPort || 587,
      }))
    } catch (err) {
      console.error(err)
      setError('설정을 불러올 수 없습니다')
    } finally {
      setLoading(false)
    }
  }, [getErrorMessage, readApiResponse])

  useEffect(() => {
    loadSettings()
  }, [loadSettings])

  async function handleSave(e: React.FormEvent) {
    e.preventDefault()
    setError(null)
    setSuccess(null)

    if (!formData.smtpEmail) {
      setError('이메일을 입력해주세요')
      return
    }
    if (!formData.smtpPassword && !settings?.hasPassword) {
      setError('앱 비밀번호를 입력해주세요')
      return
    }

    setSaving(true)
    try {
      const body = {
        smtpEmail: formData.smtpEmail,
        smtpPassword: formData.smtpPassword || undefined,
        smtpHost: formData.smtpHost,
        smtpPort: formData.smtpPort,
      }
      const res = await fetch('/api/mypage/smtp-settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) {
        const json = await readApiResponse<unknown>(res)
        throw new Error(getErrorMessage(json.error, '저장 실패'))
      }
      setSuccess('설정이 저장되었습니다')
      setFormData(prev => ({ ...prev, smtpPassword: '' }))
      await loadSettings()
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '저장에 실패했습니다')
    } finally {
      setSaving(false)
    }
  }

  async function handleTest() {
    setError(null)
    setSuccess(null)

    if (!settings?.hasPassword) {
      setError('먼저 SMTP 설정을 저장해주세요')
      return
    }

    setTesting(true)
    try {
      const res = await fetch('/api/mypage/smtp-settings', { method: 'PUT' })
      if (!res.ok) {
        const json = await readApiResponse<unknown>(res)
        throw new Error(getErrorMessage(json.error, '테스트 실패'))
      }
      setSuccess('테스트 메일이 발송되었습니다. 받은 편지함을 확인해주세요.')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : '테스트에 실패했습니다')
    } finally {
      setTesting(false)
    }
  }

  async function handleClear() {
    if (!settings?.hasPassword && !settings?.smtpEmail) {
      setError('해제할 SMTP 설정이 없습니다')
      return
    }
    if (!window.confirm('저장된 SMTP 이메일과 비밀번호를 해제하시겠습니까?')) return

    setError(null)
    setSuccess(null)
    setClearing(true)
    try {
      const res = await fetch('/api/mypage/smtp-settings', { method: 'DELETE' })
      if (!res.ok) {
        const json = await readApiResponse<unknown>(res)
        throw new Error(getErrorMessage(json.error, 'SMTP 설정 해제 실패'))
      }
      setProvider('gmail')
      setSettings({ smtpEmail: '', smtpHost: 'smtp.gmail.com', smtpPort: 587, hasPassword: false })
      setFormData({
        smtpEmail: '',
        smtpPassword: '',
        smtpHost: 'smtp.gmail.com',
        smtpPort: 587,
      })
      setSuccess('SMTP 설정을 해제했습니다')
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'SMTP 설정 해제에 실패했습니다')
    } finally {
      setClearing(false)
    }
  }

  if (loading) {
    return (
      <div className="bg-white border border-gray-200 rounded-lg p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-4 bg-gray-200 rounded w-1/4"></div>
          <div className="h-10 bg-gray-200 rounded"></div>
          <div className="h-4 bg-gray-200 rounded w-1/4"></div>
          <div className="h-10 bg-gray-200 rounded"></div>
        </div>
      </div>
    )
  }

  return (
    <div className="bg-white border border-gray-200 rounded-lg p-6">
      <h2 className="text-lg font-bold text-gray-900 mb-4">이메일 발송 설정 (SMTP)</h2>

      <div className="mb-6 rounded-lg border border-gray-200 bg-gray-50 p-4 text-sm">
        <div className="font-semibold text-gray-800">현재 개인 SMTP 설정</div>
        {settings?.smtpEmail ? (
          <p className="mt-1 text-gray-600">
            {settings.smtpEmail} · {settings.smtpHost}:{settings.smtpPort}
          </p>
        ) : (
          <p className="mt-1 text-gray-500">
            저장된 개인 SMTP가 없습니다. 메일 발송은 시스템 기본 계정으로 처리됩니다.
          </p>
        )}
      </div>

      {/* 이메일 제공자 선택 */}
      <div className="mb-6">
        <label className="block text-sm font-medium text-gray-700 mb-2">
          이메일 제공자 선택
        </label>
        <div className="grid grid-cols-5 gap-2">
          {(Object.keys(PROVIDER_CONFIGS) as EmailProvider[]).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => handleProviderChange(p)}
              className={`px-3 py-2 text-sm font-medium rounded-lg border transition-colors ${
                provider === p
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-white text-gray-700 border-gray-300 hover:bg-gray-50'
              }`}
            >
              {PROVIDER_LABELS[p]}
            </button>
          ))}
        </div>
      </div>

      {/* 제공자별 앱 비밀번호 생성 가이드 */}
      <div className="mb-6 p-4 bg-blue-50 border border-blue-200 rounded-lg">
        {provider === 'gmail' && (
          <>
            <h3 className="text-sm font-semibold text-blue-900 mb-2">📧 Gmail 앱 비밀번호 생성 방법</h3>
            <ol className="text-sm text-blue-800 space-y-1 list-decimal list-inside">
              <li>Google 계정 설정 → 보안 메뉴로 이동</li>
              <li>2단계 인증이 활성화되어 있는지 확인 (필수)</li>
              <li>&quot;앱 비밀번호&quot; 항목 선택</li>
              <li>앱 이름 입력 후 &quot;생성&quot; 클릭</li>
              <li>생성된 16자리 비밀번호를 아래에 입력</li>
            </ol>
          </>
        )}
        {provider === 'daum' && (
          <>
            <h3 className="text-sm font-semibold text-blue-900 mb-2">📧 Daum 메일 SMTP 설정 방법</h3>
            <ol className="text-sm text-blue-800 space-y-1 list-decimal list-inside">
              <li>Daum 메일 설정 → 환경설정 → POP3/SMTP 설정으로 이동</li>
              <li>POP3/SMTP 사용 옵션을 &quot;사용함&quot;으로 변경</li>
              <li>SMTP 인증 사용에 체크</li>
              <li>아래에 Daum 계정 이메일과 비밀번호를 입력</li>
              <li>SMTP 서버: smtp.daum.net, 포트: 465 (SSL)</li>
            </ol>
            <p className="mt-2 text-xs text-blue-700">
              ⚠️ Daum은 앱 비밀번호가 아닌 계정 비밀번호를 사용합니다. 보안을 위해 별도 계정 사용을 권장합니다.
            </p>
          </>
        )}
        {provider === 'naver' && (
          <>
            <h3 className="text-sm font-semibold text-blue-900 mb-2">📧 Naver 메일 SMTP 설정 방법</h3>
            <ol className="text-sm text-blue-800 space-y-1 list-decimal list-inside">
              <li>Naver 메일 설정 → POP3/IMAP 설정으로 이동</li>
              <li>IMAP/SMTP 사용 옵션을 &quot;사용함&quot;으로 변경</li>
              <li>아래에 Naver 계정 이메일과 비밀번호를 입력</li>
              <li>SMTP 서버: smtp.naver.com, 포트: 587 (TLS)</li>
            </ol>
            <p className="mt-2 text-xs text-blue-700">
              ⚠️ Naver는 앱 비밀번호가 아닌 계정 비밀번호를 사용합니다. 보안을 위해 별도 계정 사용을 권장합니다.
            </p>
          </>
        )}
        {provider === 'outlook' && (
          <>
            <h3 className="text-sm font-semibold text-blue-900 mb-2">📧 Outlook 앱 비밀번호 생성 방법</h3>
            <ol className="text-sm text-blue-800 space-y-1 list-decimal list-inside">
              <li>Microsoft 계정 보안 설정으로 이동</li>
              <li>2단계 인증이 활성화되어 있는지 확인 (필수)</li>
              <li>&quot;앱 비밀번호&quot; 또는 &quot;App passwords&quot; 선택</li>
              <li>새 앱 비밀번호 생성</li>
              <li>생성된 비밀번호를 아래에 입력</li>
            </ol>
          </>
        )}
        {provider === 'custom' && (
          <>
            <h3 className="text-sm font-semibold text-blue-900 mb-2">📧 사용자 정의 SMTP 설정</h3>
            <p className="text-sm text-blue-800">
              사용 중인 이메일 서비스의 SMTP 서버 주소와 포트를 직접 입력하세요.
              대부분의 이메일 서비스는 설정 메뉴에서 SMTP 정보를 확인할 수 있습니다.
            </p>
          </>
        )}
      </div>

      {error && (
        <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded text-sm text-red-800">
          ❌ {error}
        </div>
      )}

      {success && (
        <div className="mb-4 p-3 bg-green-50 border border-green-200 rounded text-sm text-green-800">
          ✅ {success}
        </div>
      )}

      <form onSubmit={handleSave} className="space-y-4">
        <div>
          <label htmlFor="smtpEmail" className="block text-sm font-medium text-gray-700 mb-1">
            발송 이메일 주소 <span className="text-red-500">*</span>
          </label>
          <input
            type="email"
            id="smtpEmail"
            value={formData.smtpEmail}
            onChange={(e) => setFormData(prev => ({ ...prev, smtpEmail: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder="admin@company.com"
          />
        </div>

        <div>
          <label htmlFor="smtpPassword" className="block text-sm font-medium text-gray-700 mb-1">
            앱 비밀번호 {settings?.hasPassword ? '(변경 시에만 입력)' : <span className="text-red-500">*</span>}
          </label>
          <input
            type="password"
            id="smtpPassword"
            value={formData.smtpPassword}
            onChange={(e) => setFormData(prev => ({ ...prev, smtpPassword: e.target.value }))}
            className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
            placeholder={settings?.hasPassword ? '변경하지 않으려면 비워두세요' : '16자리 앱 비밀번호'}
          />
          {settings?.hasPassword && (
            <p className="mt-1 text-xs text-gray-500">현재 저장된 비밀번호가 있습니다. 변경하지 않으려면 비워두세요.</p>
          )}
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label htmlFor="smtpHost" className="block text-sm font-medium text-gray-700 mb-1">
              SMTP 서버
            </label>
            <input
              type="text"
              id="smtpHost"
              value={formData.smtpHost}
              onChange={(e) => setFormData(prev => ({ ...prev, smtpHost: e.target.value }))}
              disabled={provider !== 'custom'}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-600"
              placeholder="smtp.example.com"
            />
            {provider === 'custom' && (
              <p className="mt-1 text-xs text-gray-500">이메일 서비스의 SMTP 서버 주소를 입력하세요</p>
            )}
          </div>

          <div>
            <label htmlFor="smtpPort" className="block text-sm font-medium text-gray-700 mb-1">
              포트
            </label>
            <input
              type="number"
              id="smtpPort"
              value={formData.smtpPort}
              onChange={(e) => setFormData(prev => ({ ...prev, smtpPort: parseInt(e.target.value) || 587 }))}
              disabled={provider !== 'custom'}
              className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 disabled:bg-gray-100 disabled:text-gray-600"
              placeholder="587"
            />
            {provider === 'custom' ? (
              <p className="mt-1 text-xs text-gray-500">일반적으로 587 (TLS) 또는 465 (SSL)</p>
            ) : (
              <p className="mt-1 text-xs text-gray-500">선택한 제공자의 기본 설정</p>
            )}
          </div>
        </div>

        <div className="flex gap-3 pt-4">
          <button
            type="submit"
            disabled={saving}
            className="flex-1 px-4 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {saving ? '저장 중...' : '설정 저장'}
          </button>

          {settings?.hasPassword && (
            <button
              type="button"
              onClick={handleTest}
              disabled={testing}
              className="px-4 py-2 bg-green-600 text-white font-medium rounded-lg hover:bg-green-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {testing ? '테스트 중...' : '연결 테스트'}
            </button>
          )}
          {(settings?.hasPassword || settings?.smtpEmail) && (
            <button
              type="button"
              onClick={handleClear}
              disabled={clearing}
              className="px-4 py-2 bg-gray-100 text-gray-700 font-medium rounded-lg hover:bg-gray-200 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {clearing ? '해제 중...' : '설정 해제'}
            </button>
          )}
        </div>
      </form>
    </div>
  )
}
