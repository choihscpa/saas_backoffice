import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: '백오피스 관리 시스템',
  description: '계약·청구·경비·자금 통합 관리',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <body>{children}</body>
    </html>
  )
}
