import { PrismaClient, Role } from '@prisma/client'
import bcrypt from 'bcryptjs'

const db = new PrismaClient()

async function main() {
  console.log('🌱 시드 데이터 생성 시작...')

  // ── 부서 생성 ──────────────────────────────
  const departments = await Promise.all([
    db.department.upsert({ where: { code: 'MGT' }, update: {}, create: { name: '경영지원팀', code: 'MGT' } }),
    db.department.upsert({ where: { code: 'SALES' }, update: {}, create: { name: '영업팀', code: 'SALES' } }),
    db.department.upsert({ where: { code: 'DEV' }, update: {}, create: { name: '개발팀', code: 'DEV' } }),
    db.department.upsert({ where: { code: 'FIN' }, update: {}, create: { name: '재무팀', code: 'FIN' } }),
  ])
  console.log(`✅ 부서 ${departments.length}개 생성`)

  const [mgt, sales, dev, fin] = departments

  // ── 사용자 생성 (20명) ──────────────────────
  const password = await bcrypt.hash('Password1!', 10)

  const users = [
    // ADMIN
    { email: 'admin@example.com', name: '시스템관리자', role: Role.ADMIN, departmentId: mgt.id },
    // MANAGER
    { email: 'manager.mgt@example.com', name: '경영지원팀장', role: Role.MANAGER, departmentId: mgt.id },
    { email: 'manager.sales@example.com', name: '영업팀장', role: Role.MANAGER, departmentId: sales.id },
    { email: 'manager.dev@example.com', name: '개발팀장', role: Role.MANAGER, departmentId: dev.id },
    { email: 'manager.fin@example.com', name: '재무팀장', role: Role.MANAGER, departmentId: fin.id },
    // MEMBER — 경영지원
    { email: 'member.mgt1@example.com', name: '경영지원1', role: Role.MEMBER, departmentId: mgt.id },
    { email: 'member.mgt2@example.com', name: '경영지원2', role: Role.MEMBER, departmentId: mgt.id },
    // MEMBER — 영업
    { email: 'member.sales1@example.com', name: '영업담당1', role: Role.MEMBER, departmentId: sales.id },
    { email: 'member.sales2@example.com', name: '영업담당2', role: Role.MEMBER, departmentId: sales.id },
    { email: 'member.sales3@example.com', name: '영업담당3', role: Role.MEMBER, departmentId: sales.id },
    // MEMBER — 개발
    { email: 'member.dev1@example.com', name: '개발자1', role: Role.MEMBER, departmentId: dev.id },
    { email: 'member.dev2@example.com', name: '개발자2', role: Role.MEMBER, departmentId: dev.id },
    { email: 'member.dev3@example.com', name: '개발자3', role: Role.MEMBER, departmentId: dev.id },
    // MEMBER — 재무
    { email: 'member.fin1@example.com', name: '재무담당1', role: Role.MEMBER, departmentId: fin.id },
    { email: 'member.fin2@example.com', name: '재무담당2', role: Role.MEMBER, departmentId: fin.id },
    // VIEWER
    { email: 'viewer1@example.com', name: '조회사용자1', role: Role.VIEWER, departmentId: mgt.id },
    { email: 'viewer2@example.com', name: '조회사용자2', role: Role.VIEWER, departmentId: sales.id },
    { email: 'viewer3@example.com', name: '조회사용자3', role: Role.VIEWER, departmentId: dev.id },
    { email: 'viewer4@example.com', name: '조회사용자4', role: Role.VIEWER, departmentId: fin.id },
    { email: 'ceo@example.com', name: '대표이사', role: Role.VIEWER, departmentId: mgt.id },
  ]

  for (const u of users) {
    await db.user.upsert({
      where: { email: u.email },
      update: {},
      create: { ...u, passwordHash: password },
    })
  }
  console.log(`✅ 사용자 ${users.length}명 생성 (초기 비밀번호: Password1!)`)

  // ── 샘플 고객사 ─────────────────────────────
  const customers = [
    // 테스트 이메일 수신용 — creatm77@gmail.com으로 청구서 발송 확인
    { name: '(주)테스트기업A', bizRegNo: '123-45-67890', representative: '홍길동', contactName: '테스트담당', contactTitle: '부장', contactEmail: 'creatm77@gmail.com', contactPhone: '02-1234-5678' },
    { name: '(주)샘플기업B', bizRegNo: '234-56-78901', representative: '이순신', contactName: '박담당', contactTitle: '과장', contactEmail: 'contact@company-b.com', contactPhone: '02-2345-6789' },
    { name: '(주)데모기업C', bizRegNo: '345-67-89012', representative: '강감찬', contactName: '최담당', contactTitle: '팀장', contactEmail: 'contact@company-c.com', contactPhone: '02-3456-7890' },
  ]

  for (const c of customers) {
    await db.customer.upsert({
      where: { bizRegNo: c.bizRegNo },
      update: { contactName: c.contactName, contactTitle: c.contactTitle, contactEmail: c.contactEmail },
      create: c,
    })
  }
  console.log(`✅ 고객사 ${customers.length}개 생성`)

  // ── 샘플 상품 ──────────────────────────────
  const products = [
    { code: 'SVC-001', name: 'SaaS 기본 구독', unit: 'MONTH' as const, basePrice: 500000 },
    { code: 'SVC-002', name: 'SaaS 프리미엄 구독', unit: 'MONTH' as const, basePrice: 1000000 },
    { code: 'SVC-003', name: '사용자 라이선스', unit: 'USER' as const, basePrice: 50000 },
    { code: 'SVC-004', name: '구축 서비스', unit: 'COUNT' as const, basePrice: 5000000 },
    { code: 'SVC-005', name: '유지보수', unit: 'MONTH' as const, basePrice: 300000 },
  ]

  for (const p of products) {
    await db.product.upsert({
      where: { code: p.code },
      update: {},
      create: p,
    })
  }
  console.log(`✅ 상품 ${products.length}개 생성`)

  // ── 회계기간 ──────────────────────────────
  const fiscalPeriod = await db.fiscalPeriod.upsert({
    where: { code: 'FY2026' },
    update: {
      name: '2026 회계연도',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-12-31T23:59:59.999Z'),
      status: 'OPEN',
      isDefault: true,
    },
    create: {
      code: 'FY2026',
      name: '2026 회계연도',
      startDate: new Date('2026-01-01T00:00:00.000Z'),
      endDate: new Date('2026-12-31T23:59:59.999Z'),
      status: 'OPEN',
      isDefault: true,
    },
  })
  await db.contract.updateMany({
    where: {
      fiscalPeriodId: null,
      startDate: { gte: fiscalPeriod.startDate, lte: fiscalPeriod.endDate },
    },
    data: { fiscalPeriodId: fiscalPeriod.id },
  })
  await db.billingSchedule.updateMany({
    where: {
      fiscalPeriodId: null,
      billingDate: { gte: fiscalPeriod.startDate, lte: fiscalPeriod.endDate },
    },
    data: { fiscalPeriodId: fiscalPeriod.id },
  })
  console.log('✅ 회계기간 1개 생성')

  // ── 계약 템플릿 (Word 파일 기반) ─────────────────────────
  const templates = [
    {
      id: 'tpl-bookkeeping',
      type: 'BOOKKEEPING' as const,
      name: '기장대리계약서',
      version: '2025년',
      filePath: 'contract-templates/기장대리계약서_template.docx',
      variables: { source: 'lib/contract-templates.ts' },
    },
    {
      id: 'tpl-tax-adjust',
      type: 'TAX_ADJUSTMENT' as const,
      name: '세무조정계약서',
      version: '2025년',
      filePath: 'contract-templates/세무조정계약서_template.docx',
      variables: { source: 'lib/contract-templates.ts' },
    },
    {
      id: 'tpl-service',
      type: 'SERVICE' as const,
      name: '용역계약서',
      version: '2025년 (재무자문/세무자문용)',
      filePath: 'contract-templates/용역계약서_template.docx',
      variables: { source: 'lib/contract-templates.ts' },
    },
  ]

  for (const t of templates) {
    await db.contractTemplate.upsert({
      where: { id: t.id },
      update: {
        type: t.type,
        name: t.name,
        version: t.version,
        filePath: t.filePath,
        variables: t.variables,
      },
      create: t,
    })
  }
  console.log(`✅ 계약 템플릿 ${templates.length}개 생성 (기장대리·세무조정·용역)`)

  console.log('\n🎉 시드 데이터 생성 완료!')
  console.log('─────────────────────────────────')
  console.log('테스트 계정:')
  console.log('  ADMIN   : admin@example.com / Password1!')
  console.log('  MANAGER : manager.mgt@example.com / Password1!')
  console.log('  MEMBER  : member.sales1@example.com / Password1!')
  console.log('  VIEWER  : ceo@example.com / Password1!')
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(() => db.$disconnect())
