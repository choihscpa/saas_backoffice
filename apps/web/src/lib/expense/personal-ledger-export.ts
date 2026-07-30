import { db } from '@/lib/db'
import ExcelJS from 'exceljs'
import { HOUSEHOLD_CATEGORY_LABEL, inferHouseholdCategory } from './personal-categories'

type PersonalStatementForExport = {
  usedAt: Date
  cardCompany: string
  cardOwnerType: string
  cardLast4: string | null
  approvalNo: string | null
  merchantName: string
  amount: unknown
  expenseMemo: string | null
  memo: string | null
  personalCategory: keyof typeof HOUSEHOLD_CATEGORY_LABEL | null
}

type LedgerSummaryRow = {
  category: string
  count: number
  amount: number
}

const CARD_COMPANY_LABEL: Record<string, string> = {
  SHINHAN: '신한카드',
  HYUNDAI: '현대카드',
  BC: 'BC카드',
}

export async function buildPersonalLedgerWorkbook(period: string): Promise<Buffer> {
  const statements = await db.cardStatement.findMany({
    where: {
      period,
      isPersonalUse: true,
    },
    orderBy: [{ usedAt: 'asc' }, { merchantName: 'asc' }],
  })

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'SaaS Backoffice'
  workbook.created = new Date()

  addSummarySheet(workbook, period, statements)
  addDetailSheet(workbook, period, statements)

  const buffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(buffer)
}

export function personalLedgerFileName(period: string) {
  return `개인가계부_${period}.xlsx`
}

function addSummarySheet(workbook: ExcelJS.Workbook, period: string, statements: PersonalStatementForExport[]) {
  const summary = new Map<string, LedgerSummaryRow>()
  statements.forEach((row) => {
    const category = categoryLabel(row)
    const current = summary.get(category) ?? { category, count: 0, amount: 0 }
    current.count += 1
    current.amount += Number(row.amount)
    summary.set(category, current)
  })

  const sheet = workbook.addWorksheet('summary')
  sheet.columns = [
    { header: '가계부 구분', key: 'category', width: 22 },
    { header: '건수', key: 'count', width: 10 },
    { header: '금액', key: 'amount', width: 16 },
  ]
  sheet.spliceRows(1, 0, [`${period} 개인사용 가계부 요약`])
  sheet.mergeCells('A1:C1')
  sheet.getCell('A1').font = { bold: true, size: 14 }
  sheet.getCell('A1').alignment = { horizontal: 'center' }

  const rows = Array.from(summary.values()).sort((a, b) => b.amount - a.amount)
  rows.forEach((row) => sheet.addRow(row))
  sheet.addRow({
    category: '합계',
    count: rows.reduce((sum, row) => sum + row.count, 0),
    amount: rows.reduce((sum, row) => sum + row.amount, 0),
  }).font = { bold: true }

  applyTableStyle(sheet, 2)
  sheet.getColumn('amount').numFmt = '#,##0'
}

function addDetailSheet(workbook: ExcelJS.Workbook, period: string, statements: PersonalStatementForExport[]) {
  const sheet = workbook.addWorksheet('개인사용내역')
  sheet.columns = [
    { header: '사용일', key: 'usedAt', width: 14 },
    { header: '카드사', key: 'cardCompany', width: 14 },
    { header: '카드끝자리', key: 'cardLast4', width: 12 },
    { header: '승인번호', key: 'approvalNo', width: 14 },
    { header: '사용처', key: 'merchantName', width: 28 },
    { header: '가계부 구분', key: 'category', width: 18 },
    { header: '금액', key: 'amount', width: 16 },
    { header: '메모', key: 'memo', width: 34 },
  ]
  sheet.spliceRows(1, 0, [`${period} 개인사용 가계부 상세`])
  sheet.mergeCells('A1:H1')
  sheet.getCell('A1').font = { bold: true, size: 14 }
  sheet.getCell('A1').alignment = { horizontal: 'center' }

  statements.forEach((row) => {
    sheet.addRow({
      usedAt: row.usedAt,
      cardCompany: CARD_COMPANY_LABEL[row.cardCompany] ?? row.cardCompany,
      cardLast4: row.cardLast4 ?? '',
      approvalNo: row.approvalNo ?? '',
      merchantName: row.merchantName,
      category: categoryLabel(row),
      amount: Number(row.amount),
      memo: row.expenseMemo ?? row.memo ?? '',
    })
  })
  sheet.addRow({
    usedAt: '합계',
    amount: statements.reduce((sum, row) => sum + Number(row.amount), 0),
  }).font = { bold: true }

  applyTableStyle(sheet, 2)
  sheet.getColumn('usedAt').numFmt = 'yyyy-mm-dd'
  sheet.getColumn('amount').numFmt = '#,##0'
}

function categoryLabel(row: PersonalStatementForExport) {
  const category = row.personalCategory ?? inferHouseholdCategory(row.merchantName, row.memo)
  return HOUSEHOLD_CATEGORY_LABEL[category]
}

function applyTableStyle(sheet: ExcelJS.Worksheet, headerRowNumber: number) {
  const header = sheet.getRow(headerRowNumber)
  header.font = { bold: true }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } }
  header.alignment = { horizontal: 'center' }
  sheet.views = [{ state: 'frozen', ySplit: headerRowNumber }]

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber < headerRowNumber) return
    row.eachCell((cell) => {
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        left: { style: 'thin', color: { argb: 'FFD1D5DB' } },
        right: { style: 'thin', color: { argb: 'FFD1D5DB' } },
      }
    })
  })
}
