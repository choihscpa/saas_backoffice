// 번호 채번 유틸 — DB 트랜잭션으로 중복 방지
// 예: PROP-202601-0001, CTR-202601-0001, EXP-202601-0001

import { db } from './db'

type Prefix = 'PROP' | 'CTR' | 'INV' | 'EXP'

export async function generateNumber(prefix: Prefix): Promise<string> {
  const now = new Date()
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
  const id = `${prefix}-${ym}`

  // upsert + atomic increment
  const result = await db.$transaction(async (tx) => {
    await tx.numberingSequence.upsert({
      where: { id },
      create: { id, lastSeq: 0 },
      update: {},
    })
    return tx.numberingSequence.update({
      where: { id },
      data: { lastSeq: { increment: 1 } },
    })
  })

  const seq = String(result.lastSeq).padStart(4, '0')
  return `${prefix}-${ym}-${seq}`
}
