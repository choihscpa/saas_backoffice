import { generatePdf } from '@/lib/pdf'
import fs from 'fs'
import path from 'path'
import * as XLSX from 'xlsx'

export const TRAVEL_TEMPLATE_FILE_NAME = '25년 1월_대구_출장비지출.xlsx'

function getTemplatePath() {
  const candidates = [
    path.join(process.cwd(), 'template', TRAVEL_TEMPLATE_FILE_NAME),
    path.join(process.cwd(), 'apps/web/template', TRAVEL_TEMPLATE_FILE_NAME),
  ]
  const found = candidates.find((candidate) => fs.existsSync(candidate))
  return found ?? candidates[0]
}

export type TravelArea = 'GAPJI' | 'EULJI'
export type TravelTripScope = 'DOMESTIC' | 'INTERNATIONAL'

export type TravelAllowanceRate = {
  tripScope: TravelTripScope
  rankGroup: string
  positionTitle: string
  transportLabel: string
  lodgingGapji: number
  lodgingEulji: number
  mealGapji: number
  mealEulji: number
  dailyAllowance: number
  currency: string
  sourceRow: number
}

export type TravelTemplateSummary = {
  fileName: string
  sheets: Array<{ name: string; ref: string; mergeCount: number; purpose: string }>
  approvalLabels: string[]
  rates: TravelAllowanceRate[]
}

export type TravelClaimForRender = {
  claimNo: string
  customerName: string
  workDescription: string
  detailDescription: string | null
  evidenceSummary: string | null
  accountantName: string
  applicantLabel: string
  contractAmount: unknown
  contractDate: Date | null
  workStartDate: Date
  workEndDate: Date
  claimDate: Date
  destination: string
  travelerNames: string
  departmentLabel: string
  extraNotes: string | null
  positionTitle: string
  areaType: TravelArea
  totalAmount: unknown
  items: Array<{
    itemType: string
    usedAt: Date | null
    description: string
    actualAmount: unknown
    allowanceAmount: unknown
    claimAmount: unknown
    quantity: number
    memo: string | null
  }>
}

const SHEET_PURPOSE: Record<string, string> = {
  지출결의서: '출장비 지출결의서 본문',
  여비청구서: '교통비·숙박비·식비·일비 계산',
  업무출장명령서: '출장 명령 정보',
  출장복명서: '출장 결과 보고',
  정액표: '직위·갑지/을지 기준 정액표',
  택시비: '택시 카드내역 보조자료',
  표시: '결재란 표시 기준',
}

export function loadTravelTemplateSummary(): TravelTemplateSummary {
  const workbook = readTemplateWorkbook({ cellFormula: true, cellDates: true })
  const sheets = workbook.SheetNames.map((name) => {
    const sheet = workbook.Sheets[name]
    return {
      name,
      ref: sheet['!ref'] ?? '',
      mergeCount: sheet['!merges']?.length ?? 0,
      purpose: SHEET_PURPOSE[name] ?? '출장비 양식 시트',
    }
  })

  return {
    fileName: TRAVEL_TEMPLATE_FILE_NAME,
    sheets,
    approvalLabels: readApprovalLabels(workbook),
    rates: readAllowanceRates(workbook),
  }
}

export function readAllowanceRates(workbook = readTemplateWorkbook({ cellDates: true })): TravelAllowanceRate[] {
  const sheet = workbook.Sheets['정액표']
  if (!sheet) return []

  const rows: TravelAllowanceRate[] = []
  let currentScope: TravelTripScope = 'DOMESTIC'
  let currentRank = ''

  for (let row = 6; row <= 25; row += 1) {
    const scopeOrRank = cellText(sheet, `A${row}`)
    const positionTitle = cellText(sheet, `B${row}`)
    if (!positionTitle) continue
    if (scopeOrRank === '해외출장비') currentScope = 'INTERNATIONAL'
    if (scopeOrRank && scopeOrRank !== '국내출장비' && scopeOrRank !== '해외출장비') currentRank = scopeOrRank

    const currency = row >= 18 ? 'USD' : 'KRW'
    rows.push({
      tripScope: row >= 18 ? 'INTERNATIONAL' : currentScope,
      rankGroup: currentRank,
      positionTitle,
      transportLabel: cellText(sheet, `C${row}`) || '실비',
      lodgingGapji: cellNumber(sheet, `D${row}`),
      lodgingEulji: cellNumber(sheet, `E${row}`),
      mealGapji: cellNumber(sheet, `F${row}`),
      mealEulji: cellNumber(sheet, `G${row}`),
      dailyAllowance: cellNumber(sheet, `H${row}`),
      currency,
      sourceRow: row,
    })
  }
  return rows
}

export function findAllowanceRate(positionTitle: string, tripScope: TravelTripScope = 'DOMESTIC') {
  const rates = readAllowanceRates()
  return rates.find((rate) => rate.tripScope === tripScope && rate.positionTitle === positionTitle)
    ?? rates.find((rate) => rate.tripScope === tripScope && rate.positionTitle === '담당회계사')
    ?? rates[0]
}

export function calculateTravelDays(startDate: Date, endDate: Date) {
  const start = Date.UTC(startDate.getFullYear(), startDate.getMonth(), startDate.getDate())
  const end = Date.UTC(endDate.getFullYear(), endDate.getMonth(), endDate.getDate())
  return Math.max(1, Math.floor((end - start) / 86_400_000) + 1)
}

export async function buildTravelClaimPdf(claim: TravelClaimForRender): Promise<Buffer> {
  return generatePdf(buildTravelClaimHtml(claim), {
    format: 'A4',
    margin: { top: '0mm', right: '0mm', bottom: '0mm', left: '0mm' },
    preferCSSPageSize: true,
  })
}

export function travelClaimFileName(claim: Pick<TravelClaimForRender, 'claimNo' | 'workStartDate' | 'workEndDate'>) {
  return `출장비청구_${claim.claimNo}_${formatDate(claim.workStartDate)}_${formatDate(claim.workEndDate)}.pdf`
}

export function travelClaimRequestHtml(params: {
  claimNo: string
  customerName: string
  travelPeriod: string
  totalAmount: string
  message?: string
}) {
  return `
  <div style="font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;max-width:640px;margin:0 auto">
    <h2 style="margin:0 0 16px;color:#111827">출장비 청구 요청</h2>
    <p>출장비 청구서가 작성되었습니다. 첨부된 PDF를 확인해 주세요.</p>
    <table style="width:100%;border-collapse:collapse;margin:18px 0">
      <tr><td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb">청구번호</td><td style="padding:8px;border:1px solid #e5e7eb">${escapeHtml(params.claimNo)}</td></tr>
      <tr><td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb">거래처명</td><td style="padding:8px;border:1px solid #e5e7eb">${escapeHtml(params.customerName)}</td></tr>
      <tr><td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb">출장기간</td><td style="padding:8px;border:1px solid #e5e7eb">${escapeHtml(params.travelPeriod)}</td></tr>
      <tr><td style="padding:8px;border:1px solid #e5e7eb;background:#f9fafb">청구금액</td><td style="padding:8px;border:1px solid #e5e7eb">${escapeHtml(params.totalAmount)}</td></tr>
    </table>
    ${params.message ? `<p style="white-space:pre-wrap">${escapeHtml(params.message)}</p>` : ''}
    <p style="color:#6b7280;font-size:12px">본 메일은 백오피스에서 자동 발송되었습니다.</p>
  </div>`
}

function readApprovalLabels(workbook: XLSX.WorkBook) {
  const sheet = workbook.Sheets['표시']
  if (!sheet) return []
  return ['A1', 'B1', 'C1', 'D1', 'F1', 'G1', 'H1', 'I1', 'J1']
    .map((addr) => cellText(sheet, addr).replace(/\s+/g, ''))
    .filter(Boolean)
}

function readTemplateWorkbook(options?: XLSX.ParsingOptions) {
  const bytes = fs.readFileSync(getTemplatePath())
  return XLSX.read(bytes, { type: 'buffer', ...options })
}

function cellText(sheet: XLSX.WorkSheet, address: string) {
  const cell = sheet[address] as XLSX.CellObject | undefined
  const value = cell?.w ?? cell?.v
  return value === undefined || value === null ? '' : String(value).replace(/\r/g, '').trim()
}

function cellNumber(sheet: XLSX.WorkSheet, address: string) {
  const text = cellText(sheet, address)
  const cleaned = text.replace(/[$,\s]/g, '')
  const parsed = Number(cleaned)
  return Number.isFinite(parsed) ? parsed : 0
}

function buildTravelClaimHtml(claim: TravelClaimForRender) {
  const totalAmount = toNumber(claim.totalAmount)
  const start = formatDate(claim.workStartDate)
  const end = formatDate(claim.workEndDate)
  const travelPeriod = `${start} ~ ${end}`
  const detail = claim.detailDescription || claim.workDescription
  const evidenceSummary = claim.evidenceSummary || '기차표'
  const contractAmount = toNumber(claim.contractAmount)
  const travelExpenseRows = buildTravelExpenseRows(claim)
  const travelExpenseTotal = travelExpenseRows.reduce((sum, row) => sum + row.total, 0)
  const travelExpenseBody = travelExpenseRows.map((row) => `
    <tr>
      <td>${escapeHtml(row.dateLabel)}</td>
      <td>${escapeHtml(row.routeLabel)}</td>
      <td class="right">${formatMoneyOrBlank(row.airRail)}</td>
      <td class="right">${formatMoneyOrBlank(row.ship)}</td>
      <td class="right">${formatMoneyOrBlank(row.car)}</td>
      <td class="right">${formatMoneyOrBlank(row.taxi)}</td>
      <td class="right">${formatMoneyOrBlank(row.lodging)}</td>
      <td class="right">${formatMoneyOrBlank(row.meal)}</td>
      <td class="right">${formatMoneyOrBlank(row.dailyAllowance)}</td>
      <td class="right">${formatMoney(row.total)}</td>
    </tr>
  `).join('')
  const displayTotal = travelExpenseTotal || totalAmount

  return `<!doctype html>
  <html lang="ko">
  <head>
    <meta charset="utf-8" />
    <style>
      @page { size: A4; margin: 0; }
      * { box-sizing: border-box; }
      html, body { margin:0; padding:0; }
      body { font-family: 'Malgun Gothic', 'Apple SD Gothic Neo', sans-serif; color:#111; font-size:11px; line-height:1.35; -webkit-print-color-adjust:exact; print-color-adjust:exact; }
      .page { width:210mm; height:297mm; page-break-after: always; padding:15mm 18mm 11mm; overflow:hidden; position:relative; }
      .page:last-child { page-break-after: auto; }
      h1 { text-align:center; font-size:23px; letter-spacing:7px; margin:15mm 0 8mm; font-weight:700; }
      h2 { text-align:center; font-size:20px; margin:0 0 18mm; font-weight:700; text-decoration:underline; text-underline-offset:3px; }
      table { width:100%; border-collapse:collapse; table-layout:fixed; }
      td, th { border:1px solid #222; padding:5px 6px; vertical-align:middle; word-break:keep-all; }
      th { font-weight:700; text-align:center; }
      .label { font-weight:700; text-align:center; }
      .right { text-align:right; }
      .center { text-align:center; }
      .no-border td { border:0; }
      .approval-top { display:flex; align-items:flex-start; justify-content:space-between; gap:14mm; margin:8mm 0 12mm; position:relative; }
      .approval-left-wrap { width:60mm; position:relative; }
      .approval-date { position:absolute; left:0; top:-7mm; font-size:10px; line-height:1; }
      .approval-box { border-collapse:collapse; width:100%; table-layout:fixed; }
      .approval-box td { border:1px solid #111; height:8mm; text-align:center; font-size:10px; padding:1.2mm; }
      .approval-box .sign-cell { height:13mm; }
      .approval-box .dept { width:8mm; line-height:1.45; }
      .approval-box.right-box { width:82mm; }
      .approval-single { width:40mm; margin-left:auto; margin-bottom:8mm; }
      .approval-single td { height:8mm; text-align:center; font-size:10px; padding:1.2mm; }
      .approval-single .sign-cell { height:16mm; }
      .page-header { position:relative; min-height:28mm; margin-bottom:8mm; }
      .page-header h2 { margin:0; padding-top:5mm; }
      .page-header .approval-single { position:absolute; right:0; top:0; margin:0; width:42mm; }
      .mt { margin-top:14mm; }
      .large { height:34mm; vertical-align:top; }
      .decision td { height:10mm; }
      .decision .right-table-cell { padding:0; border-left:0; border-right:0; }
      .decision .evidence-cell { height:78mm; padding:6mm 1mm 4mm; vertical-align:top; }
      .evidence-line { margin:0 0 8mm; font-size:12px; }
      .evidence-checks { margin-left:26mm; display:flex; gap:8mm; }
      .contract-confirm { margin-top:8mm; }
      .contract-confirm-title { margin:0 0 3mm; font-size:12px; }
      .contract-mini { width:136mm; margin-left:auto; border-collapse:collapse; }
      .contract-mini td { height:9mm; padding:4px 6px; }
      .travel-table th, .travel-table td { padding:4px 3px; font-size:10px; }
      .travel-table .sum td { height:9mm; font-weight:700; }
      .expense-title { margin-top:0; margin-bottom:14mm; }
      .small-note { font-size:10px; color:#333; }
      .signature-right { text-align:right; padding-right:8mm; }
      .firm-right { position:absolute; right:18mm; bottom:18mm; text-align:right; }
      .command-table { margin-top:3mm; }
      .command-table td { height:12mm; font-size:11px; }
      .report-page { padding:24mm 27mm 13mm; }
      .report-frame { border:1px solid #111; min-height:252mm; position:relative; }
      .report-frame h2 { margin:0; padding:12mm 0 18mm; border-bottom:1px solid #111; font-size:23px; letter-spacing:6px; text-decoration:none; }
      .report-frame .approval-single { position:absolute; right:8mm; top:6mm; margin:0; width:32mm; }
      .report-table td { height:8mm; font-size:11px; }
      .report-content { height:70mm; vertical-align:top; padding:6mm; }
      .report-sign { position:absolute; left:0; right:0; bottom:10mm; text-align:center; }
    </style>
  </head>
  <body>
    <section class="page">
      ${approvalTopTable()}
      <h1>지 출 결 의 서</h1>
      <table class="decision">
        <colgroup><col style="width:21mm"/><col/><col style="width:22mm"/><col/><col style="width:25mm"/><col/></colgroup>
        <tr><td class="label">과&nbsp;&nbsp;&nbsp;&nbsp;목</td><td colspan="5">여비교통비</td></tr>
        <tr><td class="label">금&nbsp;&nbsp;&nbsp;&nbsp;액</td><td colspan="5">일 금 : ${formatMoney(displayTotal)} 원 정</td></tr>
        <tr><td class="label">내&nbsp;&nbsp;&nbsp;&nbsp;역</td><td colspan="5">${escapeHtml(detail)}</td></tr>
        <tr>
          <td colspan="6" class="evidence-cell">
            <p class="evidence-line">▶첨부서류&nbsp;&nbsp;&nbsp;&nbsp; □ 출장사실 입증자료 (내용 : &nbsp; ${escapeHtml(evidenceSummary)} &nbsp; )</p>
            <div class="evidence-checks">□ 여비청구서 <span>□ 업무출장명령서</span> <span>□ 출장복명서</span></div>
            <div class="contract-confirm">
              <p class="contract-confirm-title">▶해당출장 계약확인</p>
            <table class="contract-mini">
              <tr><td class="label">담당회계사</td><td>${escapeHtml(claim.accountantName)}</td><td class="label">거래처명</td><td>${escapeHtml(claim.customerName)}</td></tr>
              <tr><td class="label">업무 내용</td><td>${escapeHtml(claim.workDescription)}</td><td class="label">총계약금액</td><td class="right">${contractAmount ? `${formatMoney(contractAmount)} 원` : ''}</td></tr>
              <tr><td class="label">계약일</td><td>${claim.contractDate ? formatDate(claim.contractDate) : ''}</td><td class="label">업무(예정)기간</td><td>${escapeHtml(travelPeriod)}</td></tr>
            </table>
            </div>
          </td>
        </tr>
      </table>
      <p class="center mt">상기와 같이 출장비를 청구합니다.</p>
      <p class="center">${formatKoreanDate(claim.claimDate)}</p>
      <p class="signature-right">신 청 인&nbsp;&nbsp;&nbsp;&nbsp; ${escapeHtml(claim.applicantLabel)} &nbsp;&nbsp;&nbsp;&nbsp; (인)</p>
      <div class="firm-right">삼덕회계법인</div>
    </section>

    <section class="page">
      <div class="page-header">
        <h2 class="expense-title">출장여비 청구서</h2>
        ${approvalSingleTable(['담당자', '감사부이사'])}
      </div>
      <table class="no-border" style="margin-bottom:6mm">
        <tr><td style="width:20mm">일금</td><td>${formatMoney(displayTotal)} 원정</td></tr>
        <tr><td>내역:</td><td>${escapeHtml(detail)}</td></tr>
      </table>
      <table class="travel-table">
        <colgroup>
          <col style="width:20mm"/><col style="width:24mm"/><col style="width:18mm"/><col style="width:13mm"/><col style="width:13mm"/>
          <col style="width:14mm"/><col style="width:18mm"/><col style="width:17mm"/><col style="width:16mm"/><col style="width:24mm"/>
        </colgroup>
        <tr><th rowspan="2">일자</th><th rowspan="2">구분<br/>출발지/도착지</th><th colspan="4">여 비</th><th rowspan="2">숙박비</th><th rowspan="2">식비</th><th rowspan="2">일비</th><th rowspan="2">합계</th></tr>
        <tr><th>항공·철도</th><th>선박</th><th>자동차</th><th>택시</th></tr>
        ${travelExpenseBody}
        <tr class="sum"><td>계</td><td></td><td class="right">${formatMoneyOrBlank(sumRows(travelExpenseRows, 'airRail'))}</td><td class="right">${formatMoneyOrBlank(sumRows(travelExpenseRows, 'ship'))}</td><td class="right">${formatMoneyOrBlank(sumRows(travelExpenseRows, 'car'))}</td><td class="right">${formatMoneyOrBlank(sumRows(travelExpenseRows, 'taxi'))}</td><td class="right">${formatMoneyOrBlank(sumRows(travelExpenseRows, 'lodging'))}</td><td class="right">${formatMoneyOrBlank(sumRows(travelExpenseRows, 'meal'))}</td><td class="right">${formatMoneyOrBlank(sumRows(travelExpenseRows, 'dailyAllowance'))}</td><td class="right">${formatMoney(displayTotal)}</td></tr>
      </table>
      <table class="no-border" style="margin-top:12mm">
        <tr><td class="small-note">외화 경우 적용환율:</td><td class="center">위와 같이 청구합니다.</td></tr>
      </table>
      <p class="center">${formatKoreanDate(claim.claimDate)}</p>
      <p class="signature-right">청구인 : ${escapeHtml(claim.travelerNames)} &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp; (인)</p>
    </section>

    <section class="page">
      <div class="page-header">
        <h2>업무 출장 명령서</h2>
        ${approvalSingleTable(['감사부이사'])}
      </div>
      <table class="command-table">
        <tr><td class="label">기업체명</td><td>${escapeHtml(claim.customerName)}</td></tr>
        <tr><td class="label">전화번호</td><td></td></tr>
        <tr><td class="label">출장지</td><td>${escapeHtml(claim.destination)}</td></tr>
        <tr><td class="label">출장기간</td><td>${escapeHtml(travelPeriod)}</td></tr>
        <tr><td class="label">출장자 성명</td><td>${escapeHtml(claim.travelerNames)}</td></tr>
        <tr><td class="label">출장 사유</td><td class="large">${escapeHtml(claim.workDescription)}</td></tr>
        <tr><td class="label">기타 사항</td><td class="large">${escapeHtml(claim.extraNotes || '')}</td></tr>
      </table>
    </section>

    <section class="page report-page">
      <div class="report-frame">
        <h2>출 장 복 명 서</h2>
        ${approvalSingleTable(['감사부이사'])}
        <table class="report-table">
          <colgroup><col style="width:14mm"/><col style="width:38mm"/><col style="width:18mm"/><col style="width:26mm"/><col/></colgroup>
          <tr><td class="label" rowspan="2">출장<br/>기간</td><td>${escapeHtml(formatKoreanDate(claim.workStartDate))}</td><td class="label">출발</td><td class="label">소속부서</td><td>${escapeHtml(claim.departmentLabel)}</td></tr>
          <tr><td>${escapeHtml(formatKoreanDate(claim.workEndDate))}</td><td class="label">귀사</td><td class="label">성명</td><td>${escapeHtml(claim.travelerNames)}</td></tr>
          <tr><td class="label" colspan="2">기업체명</td><td colspan="3">${escapeHtml(claim.customerName)}</td></tr>
          <tr><td class="label" colspan="2">출장지</td><td colspan="3">${escapeHtml(claim.destination)}</td></tr>
          <tr><td colspan="5">1. 출장목적과 수행내용</td></tr>
          <tr><td colspan="5" class="report-content">${escapeHtml(claim.workDescription)}</td></tr>
          <tr><td colspan="5">2. 기타 참고 사항</td></tr>
          <tr><td colspan="5" class="large">${escapeHtml(claim.extraNotes || '')}</td></tr>
        </table>
        <div class="report-sign">
          <p>위와 같이 복명합니다.</p>
          <p>${formatKoreanDate(claim.claimDate)}</p>
          <p>출장자 : &nbsp;&nbsp;&nbsp;&nbsp; ${escapeHtml(claim.applicantLabel)} &nbsp;&nbsp;&nbsp;&nbsp; </p>
        </div>
      </div>
      <div class="firm-right">삼덕회계법인</div>
    </section>
  </body>
  </html>`
}

function approvalTopTable() {
  return `<div class="approval-top">
    <div class="approval-left-wrap">
      <div class="approval-date">[제정: 2018.11.01]</div>
      <table class="approval-box">
        <colgroup><col style="width:8mm"/><col/><col/><col/></colgroup>
        <tr><td class="dept" rowspan="2">감<br/>사<br/>부</td><td>담&nbsp;&nbsp;당</td><td>담당회계사</td><td>감사부이사</td></tr>
        <tr><td class="sign-cell"></td><td class="sign-cell"></td><td class="sign-cell"></td></tr>
      </table>
    </div>
    <table class="approval-box right-box">
      <colgroup><col style="width:8mm"/><col/><col/><col/><col/></colgroup>
      <tr><td class="dept" rowspan="2">사<br/>무<br/>국</td><td>담&nbsp;&nbsp;당</td><td>부&nbsp;&nbsp;장</td><td>경영본부장</td><td>대표이사</td></tr>
      <tr><td class="sign-cell"></td><td class="sign-cell"></td><td class="sign-cell"></td><td class="sign-cell"></td></tr>
    </table>
  </div>`
}

function approvalSingleTable(headers: string[]) {
  const width = Math.max(24, headers.length * 19)
  return `<table class="approval-single" style="width:${width}mm">
    <tr>${headers.map((header) => `<td>${escapeHtml(header)}</td>`).join('')}</tr>
    <tr>${headers.map(() => '<td class="sign-cell"></td>').join('')}</tr>
  </table>`
}

type TravelExpenseRow = {
  dateKey: string
  dateLabel: string
  routeLabel: string
  airRail: number
  ship: number
  car: number
  taxi: number
  lodging: number
  meal: number
  dailyAllowance: number
  total: number
}

type TravelExpenseAmountKey = Exclude<keyof TravelExpenseRow, 'dateKey' | 'dateLabel' | 'routeLabel' | 'total'>

function buildTravelExpenseRows(claim: TravelClaimForRender): TravelExpenseRow[] {
  const rows = new Map<string, TravelExpenseRow>()
  const sortedItems = [...claim.items].sort((a, b) => {
    const aTime = a.usedAt?.getTime() ?? 0
    const bTime = b.usedAt?.getTime() ?? 0
    return aTime - bTime
  })

  for (const item of sortedItems) {
    const key = item.usedAt ? formatDate(item.usedAt) : item.description
    const existing = rows.get(key) ?? {
      dateKey: key,
      dateLabel: item.usedAt ? formatShortDate(item.usedAt) : '',
      routeLabel: '',
      airRail: 0,
      ship: 0,
      car: 0,
      taxi: 0,
      lodging: 0,
      meal: 0,
      dailyAllowance: 0,
      total: 0,
    }
    const amount = toNumber(item.claimAmount)
    if (item.itemType === 'TRANSPORT') {
      existing.airRail += amount
      existing.routeLabel = existing.routeLabel || item.description
    } else if (item.itemType === 'TOLL') {
      existing.car += amount
    } else if (item.itemType === 'TAXI') {
      existing.taxi += amount
    } else if (item.itemType === 'LODGING') {
      existing.lodging += amount
    } else if (item.itemType === 'MEAL') {
      existing.meal += amount
    } else if (item.itemType === 'DAILY_ALLOWANCE') {
      existing.dailyAllowance += amount
    } else {
      existing.car += amount
      existing.routeLabel = existing.routeLabel || item.description
    }
    existing.total += amount
    rows.set(key, existing)
  }

  return Array.from(rows.values())
}

function sumRows(rows: TravelExpenseRow[], key: TravelExpenseAmountKey) {
  return rows.reduce((sum, row) => sum + row[key], 0)
}

function toNumber(value: unknown) {
  if (typeof value === 'number') return value
  if (typeof value === 'string') return Number(value)
  if (value && typeof value === 'object' && 'toString' in value) return Number(value.toString())
  return 0
}

function formatMoney(value: number) {
  return Math.round(value).toLocaleString('ko-KR')
}

function formatMoneyOrBlank(value: number) {
  return value > 0 ? formatMoney(value) : ''
}

export function formatDate(date: Date) {
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, '0')}.${String(date.getDate()).padStart(2, '0')}`
}

function formatShortDate(date: Date) {
  return `${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()}`
}

export function formatKoreanDate(date: Date) {
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`
}

function escapeHtml(value: string) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
}
