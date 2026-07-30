import { writeAuditLog } from '@/lib/audit'
import { getUserFromHeaders } from '@/lib/auth'
import { db } from '@/lib/db'
import { format } from 'date-fns'
import { ko } from 'date-fns/locale'
import ExcelJS from 'exceljs'
import { NextRequest, NextResponse } from 'next/server'

type ApprovalCoverData = {
  companyName?: string
  isRequesterAuditClient?: boolean
  isTargetAuditClient?: boolean
  checkedTypes?: string[]
  typeNotes?: Record<string, string>
  contractAmount?: string
  erpEntered?: boolean
  auditStaff?: string
  auditStaffExt?: string
  auditDept?: string
  auditDirector?: string
  servicePerformer?: string
  complianceMonitorDate?: string
  includeContract?: boolean
  includeIndependenceReview?: boolean
  includeConsentForm?: boolean
  includeCapitalMarketEval?: boolean
  includeOther?: boolean
  otherAttachments?: string
  memo?: string
}

// 계약구분 — ApprovalCoverPanel과 동일 구조 (클라이언트 컴포넌트 import 대신 복사)
const CONTRACT_TYPE_GROUPS = [
  {
    reportType: '보고서발행',
    groups: [
      { group: '실사용역', rows: [
          { items: [{ key: '자산/부채실사', hasNote: false }, { key: '타재무실사', hasNote: false }] },
        ],
      },
      { group: '평가용역', rows: [
          { items: [{ key: '상증법가치평가', hasNote: false }, { key: '미래가치평가', hasNote: false }, { key: '합병비율평가', hasNote: false }] },
          { items: [{ key: '기타자산평가', hasNote: false }, { key: '자본시장법상 외부평가', hasNote: false }] },
        ],
      },
      { group: '기타용역', rows: [
          { items: [{ key: '기업진단', hasNote: false }] },
          { items: [{ key: '임의용역[보고서발행]', hasNote: true }] },
        ],
      },
      { group: '세무용역', rows: [
          { items: [{ key: '세무조정', hasNote: false }] },
        ],
      },
    ],
  },
  {
    reportType: '보고서미발행',
    groups: [
      { group: '기타용역', rows: [
          { items: [{ key: '임의용역[보고서미발행]', hasNote: true }] },
        ],
      },
      { group: '세무용역', rows: [
          { items: [{ key: '심사청구', hasNote: false }, { key: '기장', hasNote: false }] },
          { items: [{ key: '기타세무', hasNote: true }] },
        ],
      },
      { group: '기타', rows: [
          { items: [{ key: '고문', hasNote: false }, { key: '자문', hasNote: true }] },
        ],
      },
    ],
  },
]

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } }
) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const contract = await db.contract.findFirst({
    where: { id: params.id },
    include: { customer: true },
  })

  if (!contract) return NextResponse.json({ error: '계약을 찾을 수 없습니다' }, { status: 404 })

  const cd = (contract.approvalCoverData ?? {}) as ApprovalCoverData
  const checkedTypes = cd.checkedTypes ?? []
  const typeNotes = cd.typeNotes ?? {}

  const period =
    contract.startDate && contract.endDate
      ? `${format(new Date(contract.startDate), 'yyyy년 M월 d일', { locale: ko })} ~ ${format(new Date(contract.endDate), 'yyyy년 M월 d일', { locale: ko })}`
      : ''
  const contractDateStr = format(new Date(contract.createdAt), 'yyyy년 M월', { locale: ko })

  // ── ExcelJS 워크북 생성 ────────────────────────────────────────────
  const wb = new ExcelJS.Workbook()
  wb.creator = '삼덕회계법인'

  const ws = wb.addWorksheet('결재표지', {
    pageSetup: {
      paperSize: 9,       // A4
      orientation: 'portrait',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      margins: { left: 0.55, right: 0.55, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 },
    },
  })

  // 컬럼 너비 (8열: A–H)
  ws.columns = [
    { width: 9 },   // A — 구분 레이블
    { width: 12 },  // B — 카테고리
    { width: 12 },  // C — 서브카테고리 / 내용
    { width: 18 },  // D — 주요 내용
    { width: 11 },  // E — 보조 레이블
    { width: 12 },  // F — 보조 내용
    { width: 9 },   // G — 3차
    { width: 9 },   // H — 3차
  ]

  // ── 스타일 헬퍼 ──────────────────────────────────────────────────
  const FONT = '맑은 고딕'
  const thin = { style: 'thin' as const, color: { argb: 'FF333333' } }
  const allBorder: Partial<ExcelJS.Borders> = { top: thin, bottom: thin, left: thin, right: thin }
  const grayFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E2E2' } }
  const blueFill: ExcelJS.Fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFDBEAFE' } }

  function hdrStyle(size = 9, hAlign: ExcelJS.Alignment['horizontal'] = 'center'): Partial<ExcelJS.Style> {
    return {
      font: { name: FONT, size, bold: true },
      fill: grayFill,
      alignment: { horizontal: hAlign, vertical: 'middle', wrapText: true },
      border: allBorder,
    }
  }

  function valStyle(opts?: {
    bold?: boolean; size?: number; center?: boolean; top?: boolean; blue?: boolean
  }): Partial<ExcelJS.Style> {
    return {
      font: { name: FONT, size: opts?.size ?? 9, bold: opts?.bold ?? false },
      fill: opts?.blue ? blueFill : undefined,
      alignment: { horizontal: opts?.center ? 'center' : 'left', vertical: opts?.top ? 'top' : 'middle', wrapText: true },
      border: allBorder,
    }
  }

  function applyStyle(cell: ExcelJS.Cell, s: Partial<ExcelJS.Style>) {
    if (s.font) cell.font = s.font
    if (s.fill) cell.fill = s.fill
    if (s.alignment) cell.alignment = s.alignment
    if (s.border) cell.border = s.border
  }

  function sc(row: number, col: number, value: ExcelJS.CellValue, s: Partial<ExcelJS.Style>) {
    const cell = ws.getCell(row, col)
    cell.value = value
    applyStyle(cell, s)
  }

  function merge(r1: number, c1: number, r2: number, c2: number) {
    ws.mergeCells(r1, c1, r2, c2)
  }

  function rh(row: number, height: number) {
    ws.getRow(row).height = height
  }

  // ── 행 작성 시작 ─────────────────────────────────────────────────
  let r = 1

  // 개정일
  rh(r, 13)
  merge(r, 1, r, 8)
  sc(r, 1, '(개정 2025.01.01.)', {
    font: { name: FONT, size: 7.5, color: { argb: 'FF888888' } },
    alignment: { horizontal: 'left', vertical: 'middle' },
  })
  r++

  // 감사부직원 / 내선 (우상단)
  rh(r, 15)
  merge(r, 1, r, 4)
  sc(r, 1, '', { alignment: { horizontal: 'left', vertical: 'middle' } })
  merge(r, 5, r, 8)
  sc(r, 5, `감사부직원: ${cd.auditStaff ?? ''}  (내선: ${cd.auditStaffExt ?? ''})`, {
    font: { name: FONT, size: 8.5 },
    alignment: { horizontal: 'right', vertical: 'middle' },
  })
  r++

  // 슬로건 (회계가 바로서야...)
  rh(r, 14)
  merge(r, 1, r, 8)
  {
    const cell = ws.getCell(r, 1)
    cell.value = {
      richText: [
        { font: { name: FONT, size: 8, bold: true, color: { argb: 'FFCC0000' } }, text: '회계' },
        { font: { name: FONT, size: 8 }, text: '가 바로서야 ' },
        { font: { name: FONT, size: 8, bold: true, color: { argb: 'FFCC0000' } }, text: '경제' },
        { font: { name: FONT, size: 8 }, text: '가 바로 섭니다' },
      ],
    }
    cell.alignment = { horizontal: 'left', vertical: 'middle' }
  }
  r++

  // 삼덕회계법인 (대제목)
  rh(r, 26)
  merge(r, 1, r, 8)
  {
    const cell = ws.getCell(r, 1)
    cell.value = '삼  덕  회  계  법  인'
    cell.font = { name: FONT, size: 16, bold: true }
    cell.alignment = { horizontal: 'left', vertical: 'middle' }
    cell.border = { bottom: { style: 'medium', color: { argb: 'FF333333' } } }
  }
  r++

  // 여백
  rh(r, 6); r++

  // 용역계약서 제목
  rh(r, 30)
  merge(r, 1, r, 8)
  {
    const cell = ws.getCell(r, 1)
    cell.value = '용  역  계  약  서'
    cell.font = { name: FONT, size: 16, bold: true, underline: true }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
  }
  r++

  // 여백
  rh(r, 6); r++

  // ── 회사명 테이블 (2행) ──────────────────────────────────────────
  const r회사명시작 = r

  rh(r, 22)
  sc(r, 1, '회  사  명', hdrStyle())
  sc(r, 2, '용역의뢰인\n(용역계약자)', hdrStyle())
  merge(r, 3, r, 5)
  sc(r, 3, cd.companyName ?? '', valStyle({ bold: true }))
  sc(r, 6, '당법인\n감사대상', hdrStyle())
  sc(r, 7, `${cd.isRequesterAuditClient ? '☑' : '☐'} 여`, valStyle({ center: true }))
  sc(r, 8, `${cd.isRequesterAuditClient ? '☐' : '☑'} 부`, valStyle({ center: true }))
  r++

  rh(r, 22)
  sc(r, 2, '용역대상자', hdrStyle())
  merge(r, 3, r, 5)
  sc(r, 3, contract.customer.name, valStyle({ bold: true }))
  sc(r, 6, '당법인\n감사대상', hdrStyle())
  sc(r, 7, `${cd.isTargetAuditClient ? '☑' : '☐'} 여`, valStyle({ center: true }))
  sc(r, 8, `${cd.isTargetAuditClient ? '☐' : '☑'} 부`, valStyle({ center: true }))
  merge(r회사명시작, 1, r, 1)  // A 열 2행 병합
  r++

  // ── 계약구분 테이블 ───────────────────────────────────────────────
  const r계약구분시작 = r
  let totalRowCount = 0
  CONTRACT_TYPE_GROUPS.forEach((g) => g.groups.forEach((sg) => (totalRowCount += sg.rows.length)))

  let cur = r
  for (const { reportType, groups } of CONTRACT_TYPE_GROUPS) {
    const reportTotalRows = groups.reduce((s, g) => s + g.rows.length, 0)
    const reportStartRow = cur

    for (const { group, rows } of groups) {
      const groupStartRow = cur
      for (const { items } of rows) {
        rh(cur, 17)
        // 한 행에 여러 항목을 이어붙여 표시 (기존 서식과 동일)
        const cellText = items.map(({ key, hasNote }) => {
          const isChecked = checkedTypes.includes(key)
          const note = hasNote && typeNotes[key] ? ` (내용: ${typeNotes[key]})` : hasNote ? ' (내용:           )' : ''
          return `${isChecked ? '☑' : '☐'} ${key}${note}`
        }).join('    ')
        const anyChecked = items.some(({ key }) => checkedTypes.includes(key))
        merge(cur, 4, cur, 8)
        sc(cur, 4, cellText, valStyle({ blue: anyChecked, bold: anyChecked }))
        cur++
      }
      // 용역구분 열 병합
      if (rows.length > 1) merge(groupStartRow, 3, groupStartRow + rows.length - 1, 3)
      sc(groupStartRow, 3, group, hdrStyle())
    }

    // 보고서발행/미발행 열 병합
    if (reportTotalRows > 1) merge(reportStartRow, 2, reportStartRow + reportTotalRows - 1, 2)
    sc(reportStartRow, 2, reportType, hdrStyle())
  }

  // 계약구분 레이블 열 병합
  if (totalRowCount > 1) merge(r계약구분시작, 1, r계약구분시작 + totalRowCount - 1, 1)
  sc(r계약구분시작, 1, '계\n약\n구\n분', hdrStyle())
  r = cur

  // ── 용역수행기간 / 계약체결일 (1행) ─────────────────────────────
  rh(r, 20)
  merge(r, 1, r, 2)
  sc(r, 1, '용역수행기간', hdrStyle())
  merge(r, 3, r, 4)
  sc(r, 3, period, valStyle())
  sc(r, 5, '계약체결일', hdrStyle())
  merge(r, 6, r, 8)
  sc(r, 6, contractDateStr, valStyle())
  r++

  // ── 감사부 / 감사부이사 / 용역수임자 ─────────────────────────────
  rh(r, 20)
  sc(r, 1, '감  사  부', hdrStyle())
  sc(r, 2, cd.auditDept ?? '', valStyle({ center: true }))
  sc(r, 3, '감사부이사', hdrStyle())
  sc(r, 4, cd.auditDirector ?? '', valStyle())
  merge(r, 5, r, 6)
  sc(r, 5, '용역수임자', hdrStyle())
  merge(r, 7, r, 8)
  sc(r, 7, cd.servicePerformer ?? '', valStyle())
  r++

  // ── 계약금액 / ERP ────────────────────────────────────────────────
  rh(r, 22)
  merge(r, 1, r, 2)
  sc(r, 1, '계 약 금 액\n(VAT별도)', hdrStyle())
  merge(r, 3, r, 5)
  sc(r, 3, cd.contractAmount ? `${cd.contractAmount}원` : '', valStyle({ bold: true, size: 11 }))
  sc(r, 6, 'ERP\n입력여부', hdrStyle())
  sc(r, 7, `${cd.erpEntered ? '☑' : '☐'} 여`, valStyle({ center: true }))
  sc(r, 8, `${cd.erpEntered ? '☐' : '☑'} 부`, valStyle({ center: true }))
  r++

  // ── 별첨 요청문 ───────────────────────────────────────────────────
  rh(r, 18)
  merge(r, 1, r, 8)
  {
    const cell = ws.getCell(r, 1)
    cell.value = {
      richText: [
        { font: { name: FONT, size: 10 }, text: '별첨과 같이 계약체결 하고자 하오니 ' },
        { font: { name: FONT, size: 10, bold: true, color: { argb: 'FF1E40AF' } }, text: '검토' },
        { font: { name: FONT, size: 10 }, text: '를 요청합니다.' },
      ],
    }
    cell.alignment = { horizontal: 'center', vertical: 'middle' }
    cell.border = allBorder
  }
  r++

  // ── 별첨 항목 (3열: 별첨 레이블 | 체크리스트 | 준법감시인 검토일) ──
  const chk = (v: boolean | undefined) => (v ? '☑' : '☐')
  const attachLines = [
    `${chk(cd.includeContract !== false)} 용역계약서 (계약체결일 전에 검토요청 하여야함)`,
    `${chk(cd.includeIndependenceReview !== false)} 용역업무 독립성준수검토표 및 위험평가검토표 (Sev 1200)`,
    `${chk(cd.includeConsentForm)} 용역수행동의서 또는, 용역수행협의서 (Sev 2000)\n    (거래처가 감사업체인 경우, 둘 중 하나는 반드시 제출해야 함.)`,
    `${chk(cd.includeCapitalMarketEval)} 자본시장법에 따른 외부평가 업무 수임평가서\n    (자본시장법 외부평가업무 계약시 제출)`,
    `${chk(cd.includeOther)} 기 타(${cd.otherAttachments ?? '                    '})`,
  ].join('\n')

  // 별첨: 레이블(rowspan 2) | 체크리스트(rowspan 2) | 준법감시인 레이블 → 다음 행에 날짜 공란
  const rAttach = r
  rh(r, 75)
  sc(r, 1, '별  첨', hdrStyle())
  merge(r, 2, r, 5)
  sc(r, 2, attachLines, { ...valStyle({ top: true }), alignment: { horizontal: 'left', vertical: 'top', wrapText: true } })
  merge(r, 6, r, 8)
  sc(r, 6, '준법감시인 검토일', { ...hdrStyle(8.5), alignment: { horizontal: 'center', vertical: 'middle', wrapText: true } })
  r++

  rh(r, 14)
  merge(rAttach, 1, r, 1)   // 별첨 레이블 rowspan 2
  merge(rAttach, 2, r, 5)   // 체크리스트 rowspan 2
  merge(r, 6, r, 8)
  sc(r, 6, cd.complianceMonitorDate ?? '', { ...valStyle({ center: true }) })
  r++

  // ── 결재란 ────────────────────────────────────────────────────────
  const rAppr1 = r
  rh(r, 22)
  sc(r, 1, '구  분', hdrStyle())              // A — rowspan 2
  sc(r, 2, '감사부\n승인', hdrStyle())
  sc(r, 3, '사무국\n검토', hdrStyle())
  merge(r, 4, r, 5)
  sc(r, 4, '품질관리실\n검토', hdrStyle())    // D:E merged
  sc(r, 6, '감사부\n본부장', hdrStyle())      // F — rowspan 2
  merge(r, 7, r, 8)
  sc(r, 7, '집행부\n검토', hdrStyle())        // G:H merged
  r++

  rh(r, 17)
  // A1:A2 merge (구분)
  // F1:F2 merge (감사부본부장)
  sc(r, 2, '담당 이사', hdrStyle(8))
  sc(r, 3, '접수담당', hdrStyle(8))
  sc(r, 4, '품질관리요원', hdrStyle(8))
  sc(r, 5, '품질관리실장', hdrStyle(8))
  sc(r, 7, '경영본부장', hdrStyle(8))
  sc(r, 8, '대표이사', hdrStyle(8))
  merge(rAppr1, 1, r, 1)  // 구분 rowspan
  merge(rAppr1, 6, r, 6)  // 감사부본부장 rowspan
  r++

  // 일자 행 — 레이블 행 + 빈 작성 행 (2행)
  const rDateLabel = r
  rh(r, 16)
  sc(r, 1, '일  자', hdrStyle())
  sc(r, 2, '검토일', valStyle({ center: true }))
  sc(r, 3, '접수일', valStyle({ center: true }))
  sc(r, 4, '검토일', valStyle({ center: true }))
  sc(r, 5, '검토일', valStyle({ center: true }))
  sc(r, 6, '검토일', valStyle({ center: true }))
  sc(r, 7, '검토일', valStyle({ center: true }))
  sc(r, 8, '검토일', valStyle({ center: true }))
  r++

  rh(r, 16)
  merge(rDateLabel, 1, r, 1)  // 일자 레이블 rowspan 2
  for (let c = 2; c <= 8; c++) {
    sc(r, c, '', valStyle({ center: true }))
  }
  r++

  // 서명/날인 행
  rh(r, 52)
  sc(r, 1, '서  명\n또는\n날  인', hdrStyle())
  for (let c = 2; c <= 8; c++) {
    sc(r, c, '', { ...valStyle(), alignment: { horizontal: 'center', vertical: 'bottom' } })
  }
  r++

  // ── 안내문 ────────────────────────────────────────────────────────
  const guideText = [
    '*담당이사의 검토일은 제일 앞선 일자로 기재되어야 합니다.',
    '이후 사무국의 접수일이 기재된 후에 품질관리실장/ 감사부 본부장→ 대표이사 순으로 검토를 합니다.',
    '따라서 계약서의 최종 계약일자는 품질관리실장, 감사부 본부장, 경영본부장의 계약서 검토일 이후로 기재되어야 합니다.',
    '(담당이사의 검토일 → 최종 승인권자 계약서 검토일 → 최종계약서일 순임.)',
  ].join('\n')
  rh(r, 55)
  merge(r, 1, r, 8)
  sc(r, 1, guideText, {
    font: { name: FONT, size: 7.5 },
    alignment: { horizontal: 'left', vertical: 'top', wrapText: true },
  })
  r++

  // 비고 (있을 때만)
  if (cd.memo) {
    rh(r, 40)
    sc(r, 1, '비  고', hdrStyle())
    merge(r, 2, r, 8)
    sc(r, 2, cd.memo, { ...valStyle({ top: true }), alignment: { horizontal: 'left', vertical: 'top', wrapText: true } })
    r++
  }

  ws.pageSetup.printArea = `A1:H${r - 1}`

  // ── 감사 로그 ─────────────────────────────────────────────────────
  await writeAuditLog({
    userId: user.sub,
    action: 'EXPORT',
    resourceType: 'Contract',
    resourceId: params.id,
    changes: { format: 'xlsx', type: 'approval-cover' },
  })

  const buffer = await wb.xlsx.writeBuffer()
  const fileName = `결재표지_${contract.customer.name}_${format(new Date(), 'yyyyMMdd')}.xlsx`

  return new NextResponse(Buffer.from(buffer as ArrayBuffer), {
    headers: {
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(fileName)}`,
      'Cache-Control': 'no-store',
    },
  })
}
