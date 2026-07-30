import type { ExpenseCategory, PrismaClient } from '@prisma/client'
import { db } from '@/lib/db'
import { EXPENSE_CATEGORY_LABEL, EXPENSE_CATEGORY_VALUES } from './categories'

type CategorySettingClient = Pick<PrismaClient, 'expenseCategorySetting'>

export type ExpenseCategorySettingOption = {
  code: ExpenseCategory
  label: string
  sortOrder: number
  isActive: boolean
  memo: string | null
}

export const DEFAULT_EXPENSE_CATEGORY_SETTINGS: ExpenseCategorySettingOption[] = EXPENSE_CATEGORY_VALUES.map((code, index) => ({
  code,
  label: EXPENSE_CATEGORY_LABEL[code],
  sortOrder: code === 'OTHER' ? 999 : (index + 1) * 10,
  isActive: true,
  memo: null,
}))

export async function ensureExpenseCategorySettings(client: CategorySettingClient = db) {
  await Promise.all(
    DEFAULT_EXPENSE_CATEGORY_SETTINGS.map((setting) =>
      client.expenseCategorySetting.upsert({
        where: { code: setting.code },
        update: {},
        create: setting,
      }),
    ),
  )
}

export async function getExpenseCategorySettings(options: { activeOnly?: boolean } = {}) {
  await ensureExpenseCategorySettings()
  return db.expenseCategorySetting.findMany({
    where: options.activeOnly ? { isActive: true } : undefined,
    orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }],
    select: {
      code: true,
      label: true,
      sortOrder: true,
      isActive: true,
      memo: true,
    },
  })
}

export async function getExpenseCategoryLabelMap(): Promise<Record<ExpenseCategory, string>> {
  const settings = await getExpenseCategorySettings({ activeOnly: false })
  return settings.reduce<Record<ExpenseCategory, string>>((labels, setting) => {
    labels[setting.code] = setting.label
    return labels
  }, { ...EXPENSE_CATEGORY_LABEL })
}
