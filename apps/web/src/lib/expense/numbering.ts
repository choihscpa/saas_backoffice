import { db } from '@/lib/db'

export async function generateExpenseVoucherNo(period: string) {
  const compactPeriod = period.replace('-', '')
  const prefix = `EXP-${compactPeriod}-`
  const count = await db.expenseVoucher.count({
    where: { voucherNo: { startsWith: prefix } },
  })

  return `${prefix}${String(count + 1).padStart(4, '0')}`
}
