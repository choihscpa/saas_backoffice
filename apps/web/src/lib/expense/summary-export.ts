import { db } from '@/lib/db'
import ExcelJS from 'exceljs'
import { EXPENSE_CATEGORY_LABEL } from './categories'

type SummaryRow = {
  key: string
  card: string
  category: string
  count: number
  amount: number
  supplyAmount: number
  taxAmount: number
}

type StatementForExport = {
  id: string
  usedAt: Date
  cardCompany: string
  cardOwnerType: string
  cardLast4: string | null
  approvalNo: string | null
  merchantBizNo: string | null
  merchantName: string
  amount: unknown
  supplyAmount: unknown
  taxAmount: unknown
  expenseCategory: keyof typeof EXPENSE_CATEGORY_LABEL | null
  expenseMemo: string | null
}

type DetailGroup = {
  sheetLabel: string
  summaryLabel: string
  rows: StatementForExport[]
}

const CARD_COMPANY_LABEL: Record<string, string> = {
  SHINHAN: '신한카드',
  HYUNDAI: '현대카드',
  BC: 'BC카드',
}

const CARD_OWNER_LABEL: Record<string, string> = {
  CORPORATE: '법인',
  PERSONAL: '개인',
}

const MEAL_SPLIT_AMOUNT = 300_000

export async function buildExpenseSummaryWorkbook(period: string): Promise<Buffer> {
  const statements = await db.cardStatement.findMany({
    where: {
      period,
      isPersonalUse: false,
      expenseCategory: { not: null },
    },
    orderBy: [{ expenseCategory: 'asc' }, { cardCompany: 'asc' }, { usedAt: 'asc' }],
  })

  const summary = new Map<string, SummaryRow>()
  for (const group of buildDetailGroups(statements)) {
    const firstRow = group.rows[0]
    if (!firstRow) continue
    const card = cardLabel(firstRow)
    const key = `${card}:${group.summaryLabel}`
    appendSummary(summary, key, card, group.summaryLabel, group.rows)
  }

  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'SaaS Backoffice'
  workbook.created = new Date()

  addSummarySheet(workbook, 'summary', period, Array.from(summary.values()))
  addCategoryCardDetailSheets(workbook, period, statements)

  const buffer = await workbook.xlsx.writeBuffer()
  return Buffer.from(buffer)
}

export function expenseSummaryFileName(period: string) {
  return `경비집계_${period}.xlsx`
}

function buildDetailGroups(statements: StatementForExport[]): DetailGroup[] {
  const grouped = new Map<string, StatementForExport[]>()
  statements.forEach((row) => {
    const category = row.expenseCategory ?? 'OTHER'
    const card = cardLabel(row)
    const key = `${card}:${category}`
    grouped.set(key, [...(grouped.get(key) ?? []), row])
  })

  return Array.from(grouped.values()).flatMap((rows) => {
    const firstRow = rows[0]
    if (!firstRow) return []
    const category = firstRow.expenseCategory ?? 'OTHER'
    const categoryLabel = EXPENSE_CATEGORY_LABEL[category]
    const card = cardLabel(firstRow)
    if (category !== 'MEAL') {
      return [{ sheetLabel: `${categoryLabel}_${card}`, summaryLabel: categoryLabel, rows }]
    }
    return splitMealRows(rows).map((chunk, index) => ({
      sheetLabel: `${categoryLabel}${index + 1}_${card}`,
      summaryLabel: `${categoryLabel} ${index + 1}`,
      rows: chunk,
    }))
  })
}

function appendSummary(
  map: Map<string, SummaryRow>,
  key: string,
  card: string,
  category: string,
  rows: Array<{
    amount: unknown
    supplyAmount: unknown
    taxAmount: unknown
  }>,
) {
  const current = map.get(key) ?? { key, card, category, count: 0, amount: 0, supplyAmount: 0, taxAmount: 0 }
  rows.forEach((row) => {
    current.count += 1
    current.amount += Number(row.amount)
    current.supplyAmount += Number(row.supplyAmount ?? row.amount)
    current.taxAmount += Number(row.taxAmount ?? 0)
  })
  map.set(key, current)
}

function addSummarySheet(workbook: ExcelJS.Workbook, name: string, period: string, rows: SummaryRow[]) {
  const sheet = workbook.addWorksheet(name)
  sheet.columns = [
    { header: '카드', key: 'card', width: 24 },
    { header: '구분', key: 'category', width: 18 },
    { header: '건수', key: 'count', width: 12 },
    { header: '금액', key: 'amount', width: 16 },
    { header: '공급가액', key: 'supplyAmount', width: 16 },
    { header: '부가세', key: 'taxAmount', width: 16 },
  ]
  sheet.spliceRows(1, 0, [`${period} 경비집계 - ${name}`])
  sheet.mergeCells('A1:F1')
  sheet.getCell('A1').font = { bold: true, size: 14 }
  sheet.getCell('A1').alignment = { horizontal: 'center' }

  rows.forEach((row) => sheet.addRow(row))
  const total = rows.reduce((acc, row) => ({
    count: acc.count + row.count,
    amount: acc.amount + row.amount,
    supplyAmount: acc.supplyAmount + row.supplyAmount,
    taxAmount: acc.taxAmount + row.taxAmount,
  }), { count: 0, amount: 0, supplyAmount: 0, taxAmount: 0 })
  sheet.addRow({ card: '합계', category: '', ...total })

  applyTableStyle(sheet, 2)
}

function addCategoryCardDetailSheets(
  workbook: ExcelJS.Workbook,
  period: string,
  statements: StatementForExport[],
) {
  const usedSheetNames = new Set(workbook.worksheets.map((sheet) => sheet.name))
  buildDetailGroups(statements).forEach((group) => {
    addDetailSheet(workbook, uniqueSheetName(group.sheetLabel, usedSheetNames), period, group.sheetLabel, group.rows)
  })
}

function splitMealRows(rows: StatementForExport[]): StatementForExport[][] {
  const chunks: StatementForExport[][] = []
  let currentRows: StatementForExport[] = []
  let currentAmount = 0

  rows.forEach((row) => {
    const amount = Number(row.amount)
    if (currentRows.length > 0 && currentAmount + amount > MEAL_SPLIT_AMOUNT) {
      chunks.push(currentRows)
      currentRows = []
      currentAmount = 0
    }
    currentRows.push(row)
    currentAmount += amount
  })

  if (currentRows.length > 0) chunks.push(currentRows)
  return chunks
}

function addDetailSheet(
  workbook: ExcelJS.Workbook,
  sheetName: string,
  period: string,
  label: string,
  rows: StatementForExport[],
) {
  const sheet = workbook.addWorksheet(sheetName)
  sheet.columns = [
    { header: '사용일', key: 'usedAt', width: 14 },
    { header: '카드사', key: 'card', width: 18 },
    { header: '카드끝자리', key: 'cardLast4', width: 12 },
    { header: '승인번호', key: 'approvalNo', width: 14 },
    { header: '사업자번호', key: 'merchantBizNo', width: 16 },
    { header: '가맹점', key: 'merchantName', width: 28 },
    { header: '분류', key: 'category', width: 16 },
    { header: '적요', key: 'expenseMemo', width: 34 },
    { header: '금액', key: 'amount', width: 16 },
    { header: '공급가액', key: 'supplyAmount', width: 16 },
    { header: '부가세', key: 'taxAmount', width: 16 },
  ]
  sheet.spliceRows(1, 0, [`${period} 경비 상세 - ${label}`])
  sheet.mergeCells('A1:K1')
  sheet.getCell('A1').font = { bold: true, size: 14 }
  sheet.getCell('A1').alignment = { horizontal: 'center' }

  rows.forEach((row) => {
    sheet.addRow({
      usedAt: row.usedAt,
      card: cardLabel(row),
      cardLast4: row.cardLast4 ?? '',
      approvalNo: row.approvalNo ?? '',
      merchantBizNo: row.merchantBizNo ?? '',
      merchantName: row.merchantName,
      category: row.expenseCategory ? EXPENSE_CATEGORY_LABEL[row.expenseCategory] : '미분류',
      expenseMemo: row.expenseMemo ?? '',
      amount: Number(row.amount),
      supplyAmount: Number(row.supplyAmount ?? row.amount),
      taxAmount: Number(row.taxAmount ?? 0),
    })
  })
  const total = rows.reduce((acc, row) => ({
    amount: acc.amount + Number(row.amount),
    supplyAmount: acc.supplyAmount + Number(row.supplyAmount ?? row.amount),
    taxAmount: acc.taxAmount + Number(row.taxAmount ?? 0),
  }), { amount: 0, supplyAmount: 0, taxAmount: 0 })
  const totalRow = sheet.addRow({
    usedAt: '소계',
    amount: total.amount,
    supplyAmount: total.supplyAmount,
    taxAmount: total.taxAmount,
  })
  totalRow.font = { bold: true }

  applyTableStyle(sheet, 2)
  sheet.getColumn('usedAt').numFmt = 'yyyy-mm-dd'
}

function cardLabel(row: { cardCompany: string; cardOwnerType: string; cardLast4: string | null }): string {
  const company = CARD_COMPANY_LABEL[row.cardCompany] ?? row.cardCompany
  const owner = CARD_OWNER_LABEL[row.cardOwnerType] ?? row.cardOwnerType
  return row.cardLast4 ? `${company} ${owner} 끝${row.cardLast4}` : `${company} ${owner}`
}

function uniqueSheetName(label: string, usedSheetNames: Set<string>): string {
  const base = sanitizeSheetName(label).slice(0, 31) || '상세'
  let name = base
  let index = 2
  while (usedSheetNames.has(name)) {
    const suffix = `_${index}`
    name = `${base.slice(0, 31 - suffix.length)}${suffix}`
    index += 1
  }
  usedSheetNames.add(name)
  return name
}

function sanitizeSheetName(value: string): string {
  return value.replace(/[\\/*?:[\]]/g, '').replace(/\s/g, '').trim()
}

function applyTableStyle(sheet: ExcelJS.Worksheet, headerRowNumber: number) {
  const header = sheet.getRow(headerRowNumber)
  header.font = { bold: true }
  header.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE5E7EB' } }
  header.alignment = { horizontal: 'center' }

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
  ;['amount', 'supplyAmount', 'taxAmount'].forEach((key) => {
    sheet.getColumn(key).numFmt = '#,##0'
  })
}
