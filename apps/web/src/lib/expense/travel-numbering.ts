import { db } from '@/lib/db'

export async function generateTravelClaimNo(period: string) {
  const compactPeriod = period.replace('-', '')
  const prefix = `TRV-${compactPeriod}-`
  const count = await db.travelClaim.count({
    where: { claimNo: { startsWith: prefix } },
  })

  return `${prefix}${String(count + 1).padStart(4, '0')}`
}
