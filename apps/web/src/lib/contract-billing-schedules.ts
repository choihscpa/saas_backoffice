import { ContractType, Prisma } from '@prisma/client'
import { db } from './db'
import { findFiscalPeriodByDate } from './fiscal-periods'

type DbLike = typeof db | Prisma.TransactionClient

export type PaymentMilestone = { note: string; amount: number; billingDate: Date }

function stringValue(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

function numberValue(value: unknown): number {
  if (typeof value === 'number') return value
  if (typeof value !== 'string') return 0
  const digits = value.replace(/[^\d]/g, '')
  return digits ? Number(digits) : 0
}

function parseMiddlePayments(data: Record<string, unknown>): { paymentDate: string; amount: number }[] {
  const rawList = stringValue(data['중도금_목록'])
  if (rawList) {
    try {
      const parsed: unknown = JSON.parse(rawList)
      if (Array.isArray(parsed)) {
        return parsed
          .map((item) => {
            if (typeof item !== 'object' || item === null) return null
            const row = item as Record<string, unknown>
            return {
              paymentDate: stringValue(row.paymentDate),
              amount: numberValue(row.amount),
            }
          })
          .filter((payment): payment is { paymentDate: string; amount: number } => payment !== null)
      }
    } catch {
      return []
    }
  }

  return [{
    paymentDate: stringValue(data['중도금_지급일']),
    amount: numberValue(data['중도금_금액']),
  }].filter((payment) => payment.paymentDate || payment.amount > 0)
}

function resolvePaymentDate(rawDate: string, startDate: Date, endDate: Date): Date {
  const plusContractDays = rawDate.match(/계약일로부터\s*(\d+)\s*일/)
  if (plusContractDays) return addDays(startDate, Number(plusContractDays[1]))
  if (rawDate.includes('계약일')) return new Date(startDate)

  const plusCompletionDays = rawDate.match(/완료\s*후\s*(\d+)\s*일/)
  if (plusCompletionDays) return addDays(endDate, Number(plusCompletionDays[1]))
  if (rawDate.includes('완료')) return new Date(endDate)

  const isoDate = toIsoDate(rawDate)
  if (isoDate) return new Date(isoDate)
  return new Date(startDate)
}

function addDays(base: Date, days: number): Date {
  const next = new Date(base)
  next.setDate(next.getDate() + days)
  return next
}

function toIsoDate(raw: string): string {
  const korean = raw.match(/(\d{4})년\s*(\d{1,2})월\s*(\d{1,2})일/)
  if (korean) return `${korean[1]}-${korean[2].padStart(2, '0')}-${korean[3].padStart(2, '0')}`
  const numeric = raw.match(/(\d{4})[-./](\d{1,2})[-./](\d{1,2})/)
  if (numeric) return `${numeric[1]}-${numeric[2].padStart(2, '0')}-${numeric[3].padStart(2, '0')}`
  return ''
}

export function buildPaymentMilestones(
  contractType: ContractType,
  templateData: Record<string, unknown>,
  startDate: Date,
  endDate: Date,
): PaymentMilestone[] {
  if (contractType !== 'SERVICE') return []

  const milestones: PaymentMilestone[] = []
  const depositAmount = numberValue(templateData['착수금_금액'])
  if (depositAmount > 0) {
    milestones.push({
      note: '착수금',
      amount: depositAmount,
      billingDate: resolvePaymentDate(stringValue(templateData['착수금_지급일']), startDate, endDate),
    })
  }

  const middlePayments = parseMiddlePayments(templateData)
  middlePayments.forEach((payment, idx) => {
    if (payment.amount <= 0) return
    milestones.push({
      note: middlePayments.length > 1 ? `${idx + 1}차 중도금` : '중도금',
      amount: payment.amount,
      billingDate: resolvePaymentDate(payment.paymentDate, startDate, endDate),
    })
  })

  const finalAmount = numberValue(templateData['잔금_금액'])
  if (finalAmount > 0) {
    milestones.push({
      note: '잔금',
      amount: finalAmount,
      billingDate: resolvePaymentDate(stringValue(templateData['잔금_지급일']), startDate, endDate),
    })
  }

  return milestones
}

export async function createPaymentBillingSchedules(
  client: DbLike,
  contractId: string,
  milestones: PaymentMilestone[],
) {
  for (const milestone of milestones) {
    const fiscalPeriod = await findFiscalPeriodByDate(milestone.billingDate, client)
    await client.billingSchedule.create({
      data: {
        contractId,
        fiscalPeriodId: fiscalPeriod?.id ?? null,
        note: milestone.note,
        billingDate: milestone.billingDate,
        amount: milestone.amount,
        status: 'SCHEDULED',
      },
    })
  }
}
