// 계약번호 자동 채번 — CTR-YYYYMM-NNNN 형식
import { db } from './db'

export async function generateContractNo(): Promise<string> {
  const now = new Date()
  const yyyymm = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
  const seqId = `CTR-${yyyymm}`

  // upsert + atomic increment
  const seq = await db.numberingSequence.upsert({
    where: { id: seqId },
    create: { id: seqId, lastSeq: 1 },
    update: { lastSeq: { increment: 1 } },
  })

  return `CTR-${yyyymm}-${String(seq.lastSeq).padStart(4, '0')}`
}
