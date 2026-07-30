import { Metadata } from 'next'
import SmtpSettingsClient from './SmtpSettingsClient'

export const metadata: Metadata = {
  title: '마이페이지 — 이메일 발송 설정',
  description: '개인 이메일 계정으로 메일을 발송하기 위한 SMTP 설정',
}

export default function MyPagePage() {
  return (
    <div className="p-6">
      <div className="max-w-3xl mx-auto">
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-gray-900">마이페이지</h1>
          <p className="mt-2 text-sm text-gray-600">
            이메일 발송 설정을 관리합니다. 설정 후 계약 세트 메일 발송 시 본인의 이메일 계정으로 발송됩니다.
          </p>
        </div>

        <SmtpSettingsClient />
      </div>
    </div>
  )
}
