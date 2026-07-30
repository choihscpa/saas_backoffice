import { Prisma, type FiscalPeriod } from '@prisma/client'
import { db } from './db'

type DbLike = typeof db | Prisma.TransactionClient

export function buildFiscalPeriodDateWhere(period: Pick<FiscalPeriod, 'startDate' | 'endDate'>, dateField: string) {
  return {
    [dateField]: {
      gte: period.startDate,
      lte: period.endDate,
    },
  }
}

export async function findFiscalPeriodByDate(date: Date, client: DbLike = db) {
  return client.fiscalPeriod.findFirst({
    where: {
      startDate: { lte: date },
      endDate: { gte: date },
    },
    orderBy: [
      { isDefault: 'desc' },
      { startDate: 'desc' },
    ],
  })
}

export async function getFiscalPeriodFilter(
  fiscalPeriodId: string | null,
  dateField: 'startDate' | 'billingDate',
) {
  if (!fiscalPeriodId) return null

  const period = await db.fiscalPeriod.findUnique({
    where: { id: fiscalPeriodId },
    select: { id: true, startDate: true, endDate: true },
  })
  if (!period) return null

  return {
    OR: [
      { fiscalPeriodId: period.id },
      {
        fiscalPeriodId: null,
        ...buildFiscalPeriodDateWhere(period, dateField),
      },
    ],
  }
}
