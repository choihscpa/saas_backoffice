import { writeAuditLog } from '@/lib/audit'
import { db } from '@/lib/db'
import { parseCardStatementFile } from '@/lib/expense/card-statement-import'
import { getUserFromHeaders, hasRole } from '@/lib/route-auth'
import { CardCompany, CardOwnerType } from '@prisma/client'
import { NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'

const MAX_FILE_SIZE = 5 * 1024 * 1024

const UploadSchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/, '기간 형식은 YYYY-MM입니다'),
  cardCompany: z.enum(['SHINHAN', 'HYUNDAI', 'BC']),
  cardOwnerType: z.enum(['CORPORATE', 'PERSONAL']),
})

export async function POST(req: NextRequest) {
  const user = getUserFromHeaders(req)
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  if (!hasRole(user.role, 'MEMBER')) {
    return NextResponse.json({ error: '권한이 없습니다' }, { status: 403 })
  }

  const formData = await req.formData().catch(() => null)
  if (!formData) {
    return NextResponse.json({ error: '업로드 요청 형식이 올바르지 않습니다' }, { status: 400 })
  }

  const parsed = UploadSchema.safeParse({
    period: formData.get('period'),
    cardCompany: formData.get('cardCompany'),
    cardOwnerType: formData.get('cardOwnerType'),
  })
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.flatten() }, { status: 400 })
  }

  const file = formData.get('file')
  if (!(file instanceof File)) {
    return NextResponse.json({ error: '업로드할 파일을 선택하세요' }, { status: 400 })
  }
  if (file.size > MAX_FILE_SIZE) {
    return NextResponse.json({ error: '파일은 5MB 이하만 업로드할 수 있습니다' }, { status: 400 })
  }
  if (!isSupportedFile(file.name)) {
    return NextResponse.json({ error: 'CSV, XLSX, XLS 파일만 업로드할 수 있습니다' }, { status: 400 })
  }

  const classificationRules = await db.expenseClassificationRule.findMany({
    where: { isActive: true },
    select: { keyword: true, target: true, expenseCategory: true },
    orderBy: [{ priority: 'asc' }, { createdAt: 'asc' }],
  })
  const bytes = Buffer.from(await file.arrayBuffer())
  const parsedFile = await parseCardStatementFile(file.name, bytes, classificationRules)
  if (parsedFile.rows.length === 0) {
    return NextResponse.json({
      error: '가져올 수 있는 카드 사용내역이 없습니다',
      details: parsedFile.errors.slice(0, 20),
    }, { status: 400 })
  }

  const data = parsed.data
  const approvalNos = parsedFile.rows
    .map((row) => row.approvalNo)
    .filter((approvalNo): approvalNo is string => Boolean(approvalNo))
  const existing = approvalNos.length > 0
    ? await db.cardStatement.findMany({
      where: {
        period: data.period,
        cardCompany: data.cardCompany as CardCompany,
        cardOwnerType: data.cardOwnerType as CardOwnerType,
        approvalNo: { in: approvalNos },
      },
      select: { approvalNo: true },
    })
    : []
  const existingApprovalNos = new Set(existing.map((row) => row.approvalNo).filter(Boolean))
  const rowsToCreate = parsedFile.rows.filter((row) => !row.approvalNo || !existingApprovalNos.has(row.approvalNo))

  const result = await db.$transaction(async (tx) => {
    const task = await tx.expenseMonthlyTask.upsert({
      where: { period: data.period },
      update: { status: 'COLLECTING' },
      create: { period: data.period, status: 'COLLECTING' },
    })

    const batch = await tx.expenseImportBatch.create({
      data: {
        monthlyTaskId: task.id,
        period: data.period,
        cardCompany: data.cardCompany,
        cardOwnerType: data.cardOwnerType,
        sourceFileName: file.name,
        importedById: user.sub,
        rowCount: rowsToCreate.length,
      },
    })

    if (rowsToCreate.length > 0) {
      await tx.cardStatement.createMany({
        data: rowsToCreate.map((row) => ({
          importBatchId: batch.id,
          userId: user.sub,
          period: data.period,
          cardCompany: data.cardCompany,
          cardOwnerType: data.cardOwnerType,
          cardLast4: row.cardLast4 ?? null,
          approvalNo: row.approvalNo ?? null,
          usedAt: row.usedAt,
          merchantName: row.merchantName,
          merchantBizNo: row.merchantBizNo ?? null,
          amount: row.amount,
          supplyAmount: row.supplyAmount ?? null,
          taxAmount: row.taxAmount ?? null,
          expenseCategory: row.expenseCategory ?? null,
          status: row.expenseCategory ? 'CLASSIFIED' : 'UNCLASSIFIED',
          memo: row.memo ?? null,
        })),
      })
    }

    return batch
  })

  await writeAuditLog({
    userId: user.sub,
    action: 'CREATE',
    resourceType: 'ExpenseImportBatch',
    resourceId: result.id,
    changes: {
      period: data.period,
      fileName: file.name,
      parsedRows: parsedFile.rows.length,
      importedRows: rowsToCreate.length,
      skippedRows: parsedFile.rows.length - rowsToCreate.length,
    },
  })

  return NextResponse.json({
    data: {
      batch: result,
      parsedRows: parsedFile.rows.length,
      importedRows: rowsToCreate.length,
      skippedRows: parsedFile.rows.length - rowsToCreate.length,
      errors: parsedFile.errors.slice(0, 20),
    },
  }, { status: 201 })
}

function isSupportedFile(fileName: string): boolean {
  const lowerName = fileName.toLowerCase()
  return lowerName.endsWith('.csv') || lowerName.endsWith('.xlsx') || lowerName.endsWith('.xls')
}
