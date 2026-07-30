import { db } from '@/lib/db'
import { EXPENSE_CATEGORY_LABEL } from './categories'
import * as XLSX from 'xlsx'
import path from 'node:path'
import { readFileSync } from 'node:fs'

type CorporateVoucherRow = {
  usedAt: Date
  amount: unknown
  supplyAmount: unknown
  taxAmount: unknown
  merchantBizNo: string | null
  expenseCategory: keyof typeof EXPENSE_CATEGORY_LABEL | null
}

type CorporateVoucherAttachment = {
  filename: string
  content: Buffer
  contentType: string
}

const TEMPLATE_FILE_NAME = '법인카드 전표파일_업로드용.xls'
const CONTENT_TYPE = 'application/vnd.ms-excel'

export async function buildCorporateVoucherAttachments(period: string): Promise<CorporateVoucherAttachment[]> {
  const statements = await db.cardStatement.findMany({
    where: {
      period,
      cardOwnerType: 'CORPORATE',
      isPersonalUse: false,
      expenseCategory: { not: null },
    },
    orderBy: [{ expenseCategory: 'asc' }, { usedAt: 'asc' }],
  })

  const grouped = new Map<string, CorporateVoucherRow[]>()
  for (const statement of statements) {
    const category = statement.expenseCategory ?? 'OTHER'
    grouped.set(category, [...(grouped.get(category) ?? []), statement])
  }

  return Array.from(grouped.entries()).map(([category, rows]) => {
    const label = EXPENSE_CATEGORY_LABEL[category as keyof typeof EXPENSE_CATEGORY_LABEL] ?? category
    return {
      filename: corporateVoucherFileName(label),
      content: buildCorporateVoucherWorkbook(label, rows),
      contentType: CONTENT_TYPE,
    }
  })
}

function buildCorporateVoucherWorkbook(categoryLabel: string, rows: CorporateVoucherRow[]): Buffer {
  const templatePath = path.join(process.cwd(), 'template', TEMPLATE_FILE_NAME)
  const workbook = XLSX.read(readFileSync(templatePath), { type: 'buffer', cellDates: true })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) throw new Error('법인카드 전표 업로드 양식의 시트를 찾을 수 없습니다')

  const sheet = workbook.Sheets[sheetName]
  clearTemplateRows(sheet, rows.length)

  rows.forEach((row, index) => {
    const rowNumber = index + 2
    const supplyAmount = Number(row.supplyAmount ?? row.amount)
    const taxAmount = Number(row.taxAmount ?? 0)

    setCell(sheet, `A${rowNumber}`, formatDate(row.usedAt))
    setCell(sheet, `B${rowNumber}`, `[법인카드] ${categoryLabel}`)
    setCell(sheet, `D${rowNumber}`, supplyAmount)
    setCell(sheet, `E${rowNumber}`, taxAmount)
    setCell(sheet, `J${rowNumber}`, row.merchantBizNo ?? '')
  })

  sheet['!ref'] = `A1:P${Math.max(rows.length + 1, 2)}`
  return XLSX.write(workbook, { type: 'buffer', bookType: 'xls' }) as Buffer
}

function clearTemplateRows(sheet: XLSX.WorkSheet, rowCount: number) {
  const range = XLSX.utils.decode_range(sheet['!ref'] ?? 'A1:P70')
  const lastRow = Math.max(range.e.r + 1, rowCount + 1)
  for (let row = 2; row <= lastRow; row += 1) {
    for (let col = 0; col < 16; col += 1) {
      delete sheet[XLSX.utils.encode_cell({ r: row - 1, c: col })]
    }
  }
}

function setCell(sheet: XLSX.WorkSheet, address: string, value: string | number) {
  sheet[address] = {
    t: typeof value === 'number' ? 'n' : 's',
    v: value,
  }
}

function formatDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function corporateVoucherFileName(categoryLabel: string): string {
  return `법인카드 전표파일_업로드용_${sanitizeFileName(categoryLabel)}.xls`
}

function sanitizeFileName(value: string): string {
  return value.replace(/[\\/:*?"<>|]/g, '').trim() || '기타'
}
