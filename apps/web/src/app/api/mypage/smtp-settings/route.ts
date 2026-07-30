import { getUserFromHeaders } from '@/lib/auth'
import { encrypt, decrypt } from '@/lib/crypto'
import { db } from '@/lib/db'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const SmtpSettingsSchema = z.object({
  smtpEmail: z.string().email('유효한 이메일을 입력해주세요'),
  smtpPassword: z.string().min(1, '앱 비밀번호를 입력해주세요').optional(),
  smtpHost: z.string().default('smtp.gmail.com'),
  smtpPort: z.number().int().default(587),
})

// SMTP 설정 조회
export async function GET(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const userData = await db.user.findUnique({
    where: { id: user.sub },
    select: {
      smtpEmail: true,
      smtpPassword: true,
      smtpHost: true,
      smtpPort: true,
    },
  })

  if (!userData) return NextResponse.json({ error: '사용자를 찾을 수 없습니다' }, { status: 404 })

  // 비밀번호는 마스킹하여 반환
  return NextResponse.json({
    data: {
      smtpEmail: userData.smtpEmail,
      smtpHost: userData.smtpHost,
      smtpPort: userData.smtpPort,
      hasPassword: !!userData.smtpPassword,
    },
  })
}

// SMTP 설정 저장
export async function POST(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  try {
    const body = await req.json().catch(() => null)
    const parsed = SmtpSettingsSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
    }

    const { smtpEmail, smtpPassword, smtpHost, smtpPort } = parsed.data
    const existing = await db.user.findUnique({
      where: { id: user.sub },
      select: { smtpPassword: true },
    })

    if (!smtpPassword && !existing?.smtpPassword) {
      return NextResponse.json({ error: '앱 비밀번호를 입력해주세요' }, { status: 400 })
    }

    await db.user.update({
      where: { id: user.sub },
      data: {
        smtpEmail,
        ...(smtpPassword && { smtpPassword: encrypt(smtpPassword) }),
        smtpHost,
        smtpPort,
      },
    })

    return NextResponse.json({ data: { message: 'SMTP 설정이 저장되었습니다' } })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : '알 수 없는 오류'
    return NextResponse.json({ error: `SMTP 설정 저장 실패: ${message}` }, { status: 500 })
  }
}

// SMTP 설정 테스트
export async function PUT(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const userData = await db.user.findUnique({
    where: { id: user.sub },
    select: {
      smtpEmail: true,
      smtpPassword: true,
      smtpHost: true,
      smtpPort: true,
    },
  })

  if (!userData?.smtpEmail || !userData?.smtpPassword) {
    return NextResponse.json({ error: 'SMTP 설정이 없습니다' }, { status: 400 })
  }

  // 비밀번호 복호화
  const password = decrypt(userData.smtpPassword)

  // 테스트 메일 발송
  const nodemailer = await import('nodemailer')
  const transporter = nodemailer.default.createTransport({
    host: userData.smtpHost ?? 'smtp.gmail.com',
    port: userData.smtpPort ?? 587,
    secure: (userData.smtpPort ?? 587) === 465,
    auth: {
      user: userData.smtpEmail,
      pass: password,
    },
  })

  try {
    await transporter.verify()
    await transporter.sendMail({
      from: userData.smtpEmail,
      to: userData.smtpEmail,
      subject: '[SaaS 백오피스] SMTP 연결 테스트',
      html: '<p>SMTP 설정이 정상적으로 작동합니다.</p>',
    })
    return NextResponse.json({ data: { message: '테스트 메일이 발송되었습니다' } })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : '알 수 없는 오류'
    console.error('[smtp-test]', err)
    return NextResponse.json(
      { error: `SMTP 연결 실패: ${message}` },
      { status: 500 }
    )
  }
}

// SMTP 설정 해제
export async function DELETE(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  await db.user.update({
    where: { id: user.sub },
    data: {
      smtpEmail: null,
      smtpPassword: null,
      smtpHost: null,
      smtpPort: null,
    },
  })

  return NextResponse.json({ data: { message: 'SMTP 설정이 해제되었습니다' } })
}
