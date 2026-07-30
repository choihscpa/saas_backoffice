import type { ExpenseCategory } from '@prisma/client'

export const EXPENSE_CATEGORY_VALUES = [
  'MEAL',
  'TRANSPORT',
  'ENTERTAINMENT',
  'SUPPLIES',
  'TRAVEL',
  'WELFARE',
  'COMMUNICATION',
  'EDUCATION',
  'VEHICLE_MAINTENANCE',
  'COMMISSION',
  'OTHER',
] as const satisfies readonly ExpenseCategory[]

export const EXPENSE_CATEGORY_LABEL: Record<ExpenseCategory, string> = {
  MEAL: '식대',
  TRANSPORT: '교통비',
  ENTERTAINMENT: '접대비',
  SUPPLIES: '소모품비',
  TRAVEL: '출장비',
  WELFARE: '복리후생비',
  COMMUNICATION: '통신비',
  EDUCATION: '교육훈련비',
  VEHICLE_MAINTENANCE: '차량유지비',
  COMMISSION: '지급수수료',
  OTHER: '기타',
}
