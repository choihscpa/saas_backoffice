import type { HouseholdCategory } from '@prisma/client'

export const HOUSEHOLD_CATEGORY_VALUES = [
  'GROCERY',
  'DINING',
  'CAFE_SNACK',
  'TRANSPORT',
  'FUEL_CAR',
  'SHOPPING',
  'MEDICAL',
  'EDUCATION',
  'COMMUNICATION_SUBSCRIPTION',
  'CULTURE_LEISURE',
  'HOUSING',
  'INSURANCE_FINANCE',
  'FAMILY_EVENT_GIFT',
  'CHILDCARE',
  'OTHER',
] as const satisfies readonly HouseholdCategory[]

export const HOUSEHOLD_CATEGORY_LABEL: Record<HouseholdCategory, string> = {
  GROCERY: '장보기',
  DINING: '외식',
  CAFE_SNACK: '카페/간식',
  TRANSPORT: '교통',
  FUEL_CAR: '주유/차량',
  SHOPPING: '쇼핑',
  MEDICAL: '의료/건강',
  EDUCATION: '교육',
  COMMUNICATION_SUBSCRIPTION: '통신/구독',
  CULTURE_LEISURE: '문화/여가',
  HOUSING: '주거/관리비',
  INSURANCE_FINANCE: '보험/금융',
  FAMILY_EVENT_GIFT: '경조사/선물',
  CHILDCARE: '육아',
  OTHER: '기타',
}

const PERSONAL_CATEGORY_RULES: Array<{ category: HouseholdCategory; keywords: string[] }> = [
  { category: 'GROCERY', keywords: ['마트', '슈퍼', '농협', '축협', '하나로', '이마트', '홈플러스', '롯데마트', '코스트코', '쿠팡', '마켓컬리', '컬리'] },
  { category: 'DINING', keywords: ['식당', '분식', '김밥', '국밥', '갈비', '치킨', '피자', '버거', '초밥', '횟집', '한식', '중식', '일식'] },
  { category: 'CAFE_SNACK', keywords: ['카페', '커피', '스타벅스', '투썸', '이디야', '빽다방', '파리바게뜨', '뚜레쥬르', '베이커리'] },
  { category: 'TRANSPORT', keywords: ['택시', '버스', '지하철', '철도', '코레일', '고속버스', '카카오모빌리티'] },
  { category: 'FUEL_CAR', keywords: ['주유', '충전소', '정비', '세차', '하이패스', '톨게이트', 'GS칼텍스', 'SK에너지', 'S-OIL', '현대오일뱅크'] },
  { category: 'SHOPPING', keywords: ['백화점', '아울렛', '무신사', '올리브영', '다이소', '네이버페이', '11번가', 'G마켓', '옥션'] },
  { category: 'MEDICAL', keywords: ['병원', '의원', '약국', '치과', '한의원', '검진'] },
  { category: 'EDUCATION', keywords: ['학원', '교습', '교육', '서점', '문고'] },
  { category: 'COMMUNICATION_SUBSCRIPTION', keywords: ['통신', 'SKT', 'KT', 'LG유플러스', '넷플릭스', '유튜브', '멜론', '구독', '애플', '구글'] },
  { category: 'CULTURE_LEISURE', keywords: ['영화', 'CGV', '메가박스', '롯데시네마', '공연', '호텔', '리조트', '여행'] },
  { category: 'HOUSING', keywords: ['관리비', '전기', '가스', '수도', '렌탈', '정수기'] },
  { category: 'INSURANCE_FINANCE', keywords: ['보험', '카드수수료', '은행', '증권'] },
  { category: 'FAMILY_EVENT_GIFT', keywords: ['화원', '꽃', '선물', '기프트', '축하', '조의'] },
  { category: 'CHILDCARE', keywords: ['어린이집', '유치원', '키즈', '소아과', '장난감'] },
]

export function inferHouseholdCategory(merchantName: string, memo?: string | null): HouseholdCategory {
  const target = `${merchantName} ${memo ?? ''}`.toLowerCase()
  const matched = PERSONAL_CATEGORY_RULES.find((rule) =>
    rule.keywords.some((keyword) => target.includes(keyword.toLowerCase())),
  )
  return matched?.category ?? 'OTHER'
}
