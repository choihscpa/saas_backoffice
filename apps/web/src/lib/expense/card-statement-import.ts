import ExcelJS from 'exceljs'
import type { ExpenseCategory } from '@prisma/client'
import * as XLSX from 'xlsx'
import { inferExpenseCategory, type ClassificationRuleInput } from './classification'

export type ParsedCardStatementRow = {
  usedAt: Date
  merchantName: string
  amount: number
  supplyAmount?: number
  taxAmount?: number
  approvalNo?: string
  cardLast4?: string
  merchantBizNo?: string
  expenseCategory?: ExpenseCategory
  memo?: string
}

export type CardStatementImportResult = {
  rows: ParsedCardStatementRow[]
  errors: string[]
}

type RawRow = Record<string, string>

const HEADER_ALIASES = {
  usedAt: ['사용일', '사용일자', '이용일', '이용일자', '승인일', '승인일자', '거래일', '거래일자', '일자', '날짜'],
  usedTime: ['사용시간', '이용시간', '승인시간', '승인시각', '거래시간', '시간'],
  merchantName: ['가맹점명', '이용가맹점명', '사용처', '장소', '상호', '거래처', '적요', '내용'],
  amount: ['승인금액', '승인금액원화', '승인금액외화', '이용금액', '사용금액', '결제금액', '금액', '합계', '청구금액'],
  supplyAmount: ['공급가액', '공급가액원화', '공급액', '매출금액', '과세금액'],
  taxAmount: ['부가세', '부가가치세', '세액', 'vat'],
  approvalNo: ['승인번호', '승인 no', '승인no', 'approval no', 'approvalno'],
  cardNo: ['카드번호', '카드 no', '카드no', '카드', '카드종류', 'card no', 'cardno'],
  memo: ['메모', '비고', '업종', '카테고리'],
  cardOwnerName: ['카드소유자명', '소유자명', '사용자명'],
  cardUserType: ['카드구분'],
  usageType: ['사용구분', '거래구분'],
  useType: ['이용구분'],
  saleType: ['매출종류', '매입구분', '매출구분'],
  approvalStatus: ['승인구분', '승인상태', '처리상태', '거래상태', '상태', '취소여부'],
  cancelDate: ['취소일', '취소일자', '취소일시'],
  installmentMonths: ['할부개월'],
  merchantBizNo: ['가맹점사업자번호', '사업자번호'],
  merchantCategory: ['가맹점업종명', '업종명', '업종'],
  merchantAddress1: ['가맹점주소1', '주소1', '주소'],
  merchantAddress2: ['가맹점주소2', '주소2'],
  merchantPhone: ['가맹점전화번호', '전화번호'],
} as const

type FieldKey = keyof typeof HEADER_ALIASES
const REQUIRED_HEADER_KEYS: FieldKey[] = ['usedAt', 'merchantName', 'amount']

export async function parseCardStatementFile(
  fileName: string,
  bytes: Buffer,
  classificationRules: ClassificationRuleInput[] = [],
): Promise<CardStatementImportResult> {
  const lowerName = fileName.toLowerCase()
  const rawRows = lowerName.endsWith('.xls')
    ? parseLegacyExcelRows(bytes)
    : lowerName.endsWith('.xlsx')
      ? await parseXlsxRows(bytes)
      : parseCsvRows(decodeCsv(bytes))

  return normalizeRows(rawRows, classificationRules)
}

function decodeCsv(bytes: Buffer): string {
  const utf8 = new TextDecoder('utf-8').decode(bytes).replace(/^\uFEFF/, '')
  if (!utf8.includes('�')) return utf8
  return new TextDecoder('euc-kr').decode(bytes).replace(/^\uFEFF/, '')
}

function normalizeRows(rawRows: RawRow[], classificationRules: ClassificationRuleInput[]): CardStatementImportResult {
  const rows: ParsedCardStatementRow[] = []
  const errors: string[] = []

  rawRows.forEach((raw, index) => {
    const lineNo = index + 2
    const usedAtText = pick(raw, 'usedAt')
    const usedTimeText = pick(raw, 'usedTime')
    const merchantName = pick(raw, 'merchantName')
    const amount = parseAmount(pick(raw, 'amount'))

    if (!usedAtText && !merchantName && amount === null) return
    if (usedAtText === '-') return
    if (isCancelledApproval(raw)) return
    if (!usedAtText) {
      errors.push(`${lineNo}행: 사용일을 찾지 못했습니다`)
      return
    }
    if (!merchantName) {
      errors.push(`${lineNo}행: 사용처를 찾지 못했습니다`)
      return
    }
    if (amount === null || amount <= 0) {
      errors.push(`${lineNo}행: 금액을 확인하세요`)
      return
    }

    const usedAt = parseDate(usedAtText, usedTimeText)
    if (!usedAt) {
      errors.push(`${lineNo}행: 사용일 형식을 확인하세요`)
      return
    }

    const supplyAmount = parseAmount(pick(raw, 'supplyAmount'))
    const taxAmount = parseAmount(pick(raw, 'taxAmount'))
    const merchantBizNo = pick(raw, 'merchantBizNo')
    const merchantCategory = pick(raw, 'merchantCategory')
    const expenseCategory = inferExpenseCategory({ merchantName, merchantCategory }, classificationRules)
    const memo = compactMemo([
      pick(raw, 'memo'),
      labelValue('카드소유자', pick(raw, 'cardOwnerName')),
      labelValue('카드구분', pick(raw, 'cardUserType')),
      labelValue('사용구분', pick(raw, 'usageType')),
      labelValue('이용구분', pick(raw, 'useType')),
      labelValue('매출종류', pick(raw, 'saleType')),
      labelValue('할부개월', pick(raw, 'installmentMonths')),
      labelValue('승인구분', pick(raw, 'approvalStatus')),
      labelValue('취소일', pick(raw, 'cancelDate')),
      labelValue('가맹점사업자번호', pick(raw, 'merchantBizNo')),
      labelValue('업종', merchantCategory),
      labelValue('주소', [pick(raw, 'merchantAddress1'), pick(raw, 'merchantAddress2')].filter(Boolean).join(' ')),
      labelValue('전화번호', pick(raw, 'merchantPhone')),
    ])
    rows.push({
      usedAt,
      merchantName,
      amount,
      ...(supplyAmount !== null && { supplyAmount }),
      ...(taxAmount !== null && { taxAmount }),
      ...(pick(raw, 'approvalNo') && { approvalNo: pick(raw, 'approvalNo') }),
      ...(cardLast4(pick(raw, 'cardNo')) && { cardLast4: cardLast4(pick(raw, 'cardNo')) }),
      ...(merchantBizNo && { merchantBizNo }),
      ...(expenseCategory && { expenseCategory }),
      ...(memo && { memo }),
    })
  })

  return { rows, errors }
}

function pick(row: RawRow, key: FieldKey): string {
  for (const alias of HEADER_ALIASES[key]) {
    const value = row[normalizeHeader(alias)]
    if (value) return value.trim()
  }
  return ''
}

function normalizeHeader(value: string): string {
  return value.toLowerCase().replace(/\s|_|-|\(|\)|\[|\]|\.|:/g, '')
}

function parseCsvRows(text: string): RawRow[] {
  const table = parseCsvTable(text)
  const headerIndex = findHeaderRowIndex(table)
  if (headerIndex === -1 || table.length <= headerIndex + 1) return []

  const headers = table[headerIndex].map((cell) => normalizeHeader(cell))
  return table.slice(headerIndex + 1).map((cells) => {
    const row: RawRow = {}
    headers.forEach((header, index) => {
      if (header) row[header] = cells[index]?.trim() ?? ''
    })
    return row
  })
}

function parseCsvTable(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false

  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]
    const next = text[i + 1]

    if (char === '"' && quoted && next === '"') {
      cell += '"'
      i += 1
      continue
    }
    if (char === '"') {
      quoted = !quoted
      continue
    }
    if (char === ',' && !quoted) {
      row.push(cell)
      cell = ''
      continue
    }
    if ((char === '\n' || char === '\r') && !quoted) {
      if (char === '\r' && next === '\n') i += 1
      row.push(cell)
      if (row.some((value) => value.trim())) rows.push(row)
      row = []
      cell = ''
      continue
    }
    cell += char
  }

  row.push(cell)
  if (row.some((value) => value.trim())) rows.push(row)
  return rows
}

async function parseXlsxRows(bytes: Buffer): Promise<RawRow[]> {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(bytes as unknown as ArrayBuffer)
  const sheet = workbook.worksheets[0]
  if (!sheet) return []

  const table: string[][] = []
  sheet.eachRow((row) => {
    const cells: string[] = []
    row.eachCell({ includeEmpty: true }, (cell, colNumber) => {
      cells[colNumber - 1] = cellText(cell.value).trim()
    })
    table.push(cells)
  })

  return rowsFromTable(table)
}

function parseLegacyExcelRows(bytes: Buffer): RawRow[] {
  const workbook = XLSX.read(bytes, { type: 'buffer', cellDates: true })
  const sheetName = workbook.SheetNames[0]
  if (!sheetName) return []

  const sheet = workbook.Sheets[sheetName]
  const table = XLSX.utils.sheet_to_json<string[]>(sheet, { header: 1, raw: false, defval: '' })
  return rowsFromTable(table)
}

function rowsFromTable(table: string[][]): RawRow[] {
  const headerIndex = findHeaderRowIndex(table)
  if (headerIndex === -1 || table.length <= headerIndex + 1) return []

  const headers = table[headerIndex].map((cell) => normalizeHeader(String(cell)))
  return table.slice(headerIndex + 1).map((cells) => {
    const row: RawRow = {}
    headers.forEach((header, index) => {
      if (header) row[header] = String(cells[index] ?? '').trim()
    })
    return row
  })
}

function findHeaderRowIndex(table: string[][]): number {
  return table.findIndex((row) => {
    const headers = new Set(row.map((cell) => normalizeHeader(String(cell))))
    return REQUIRED_HEADER_KEYS.every((key) =>
      HEADER_ALIASES[key].some((alias) => headers.has(normalizeHeader(alias)))
    )
  })
}

function cellText(value: ExcelJS.CellValue): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (typeof value === 'object') {
    if ('text' in value && typeof value.text === 'string') return value.text
    if ('result' in value) return cellText(value.result as ExcelJS.CellValue)
    if ('richText' in value && Array.isArray(value.richText)) {
      return value.richText.map((part) => part.text).join('')
    }
  }
  return ''
}

function parseAmount(value: string): number | null {
  if (!value) return null
  const normalized = value
    .replace(/원|krw/gi, '')
    .replace(/\s/g, '')
    .replace(/,/g, '')
  const negative = /^\(.*\)$/.test(normalized) || normalized.startsWith('-')
  const numberText = normalized.replace(/[()]/g, '').replace(/[^0-9.-]/g, '')
  const amount = Number(numberText)
  if (!Number.isFinite(amount)) return null
  return Math.abs(negative ? -amount : amount)
}

function parseDate(dateText: string, timeText: string): Date | null {
  const compact = dateText.trim()
  const matched = compact.match(/(\d{4})\D+(\d{1,2})\D+(\d{1,2})/) ?? compact.match(/^(\d{4})(\d{2})(\d{2})$/)
  if (!matched) return null

  const [, year, month, day] = matched
  const timeMatched = timeText.match(/(\d{1,2})\D?(\d{2})?/)
  const hour = timeMatched?.[1] ? Number(timeMatched[1]) : 0
  const minute = timeMatched?.[2] ? Number(timeMatched[2]) : 0
  const date = new Date(Number(year), Number(month) - 1, Number(day), hour, minute)
  if (Number.isNaN(date.getTime())) return null
  return date
}

function cardLast4(value: string): string | undefined {
  const lastSegment = value.split('-').at(-1)?.trim()
  if (lastSegment && lastSegment.length <= 4 && /[0-9*]/.test(lastSegment)) return lastSegment
  const digits = value.replace(/\D/g, '')
  if (digits.length < 4) return undefined
  return digits.slice(-4)
}

function isCancelledApproval(row: RawRow): boolean {
  const cancelableTexts = [
    pick(row, 'approvalStatus'),
    pick(row, 'saleType'),
    pick(row, 'usageType'),
    pick(row, 'useType'),
  ]
  const cancelDate = pick(row, 'cancelDate')
  return cancelableTexts.some((text) => text.includes('취소')) || Boolean(cancelDate && cancelDate !== '-')
}

function labelValue(label: string, value: string): string {
  return value && value !== '-' ? `${label}: ${value}` : ''
}

function compactMemo(parts: string[]): string {
  return parts.filter((part) => part && part !== '-').join(' / ')
}
