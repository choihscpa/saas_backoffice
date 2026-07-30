import type { ExpenseCategory, RuleMatchTarget } from '@prisma/client'

export type ClassificationSource = {
  merchantName: string
  merchantCategory: string
}

export type ClassificationRuleInput = {
  keyword: string
  target: RuleMatchTarget
  expenseCategory: ExpenseCategory
}

export function inferExpenseCategory(
  source: ClassificationSource,
  rules: ClassificationRuleInput[] = [],
): ExpenseCategory | undefined {
  const normalizedSource = {
    merchantName: normalize(source.merchantName),
    merchantCategory: normalize(source.merchantCategory),
    all: normalize(`${source.merchantCategory} ${source.merchantName}`),
  }

  for (const rule of rules) {
    const keyword = normalize(rule.keyword)
    if (!keyword) continue

    if (rule.target === 'MERCHANT_CATEGORY' && normalizedSource.merchantCategory.includes(keyword)) {
      return rule.expenseCategory
    }
    if (rule.target === 'MERCHANT_NAME' && normalizedSource.merchantName.includes(keyword)) {
      return rule.expenseCategory
    }
    if (rule.target === 'ALL' && normalizedSource.all.includes(keyword)) {
      return rule.expenseCategory
    }
  }

  return inferDefaultExpenseCategory(normalizedSource.all)
}

function inferDefaultExpenseCategory(source: string): ExpenseCategory | undefined {
  if (!source) return undefined

  if (matches(source, ['골프', '유흥', '주점', '주류', '단란', '노래', '관광단지'])) return 'ENTERTAINMENT'
  if (matches(source, ['음식', '한식', '일식', '중식', '양식', '카페', '커피', '식당', '레스토랑', '막국수', '김치찌개', '갈비', '소바'])) return 'MEAL'
  if (matches(source, ['정비', '세차', '타이어', '자동차수리', '카센터', '차량', '주유', '충전소'])) return 'VEHICLE_MAINTENANCE'
  if (matches(source, ['수수료', '자문', '용역', '대행', '법무', '노무', '세무', '회계', '컨설팅'])) return 'COMMISSION'
  if (matches(source, ['택시', '철도', '고속버스', '항공', '주차', '하이패스', '통행료', '렌터카'])) return 'TRANSPORT'
  if (matches(source, ['호텔', '숙박', '여행', '리조트', '항공권'])) return 'TRAVEL'
  if (matches(source, ['문구', '사무', '복사', '프린트', '소모품', '마트', '편의점'])) return 'SUPPLIES'
  if (matches(source, ['통신', '휴대폰', '인터넷', '우편', '택배'])) return 'COMMUNICATION'
  if (matches(source, ['교육', '강의', '세미나', '도서', '서점', '자격', '연수'])) return 'EDUCATION'
  if (matches(source, ['병원', '약국', '복지', '건강검진'])) return 'WELFARE'
  return undefined
}

function matches(source: string, keywords: string[]): boolean {
  return keywords.some((keyword) => source.includes(normalize(keyword)))
}

function normalize(value: string): string {
  return value.replace(/\s/g, '').toLowerCase()
}
