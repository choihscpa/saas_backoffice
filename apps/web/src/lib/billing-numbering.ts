// 청구서·세금계산서 번호 자동 채번 — INV-YYYYMM-NNNN 형식
import { db } from './db'

export async function generateInvoiceNo(): Promise<string> {
  const now = new Date()
  const yyyymm = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
  const seqId = `INV-${yyyymm}`

  const seq = await db.numberingSequence.upsert({
    where: { id: seqId },
    create: { id: seqId, lastSeq: 1 },
    update: { lastSeq: { increment: 1 } },
  })

  return `INV-${yyyymm}-${String(seq.lastSeq).padStart(4, '0')}`
}
