// 템플릿에 실제 데이터 채워서 .docx 출력 — end-to-end 검증
import Docxtemplater from 'docxtemplater'
import PizZip from 'pizzip'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import path from 'node:path'

const TEMPLATE_DIR =
  'C:/Users/creat/OneDrive/10. Project/14_Automate/04_SAAS/10_Contract_To_Cash/10_02_계약서 양식/templated'
const OUT_DIR = path.join(TEMPLATE_DIR, '_test_output')

await mkdir(OUT_DIR, { recursive: true })

// 공통 데이터
const COMMON = {
  회사명: '주식회사 샘플전자',
  회사_상호: '주식회사 샘플전자',
  회사_주소: '서울특별시 강남구 테헤란로 123, 7층',
  회사_대표이사: '홍길동 (인)',
  계약일_년: '2026',
  계약일_월: '4',
  계약일_일: '26',
}

const TEST_DATA = {
  BOOKKEEPING: {
    template: '기장대리계약서_template.docx',
    output: '테스트_기장대리_샘플전자.docx',
    data: {
      ...COMMON,
      계약기간_년수: '1',
      해지통보_개월: '2',
      월정액보수: '500,000',
      월정액_지급일: '25',
      사무용비용_연간: '100,000',
    },
  },
  TAX_ADJUSTMENT: {
    template: '세무조정계약서_template.docx',
    output: '테스트_세무조정_샘플전자.docx',
    data: {
      ...COMMON,
      기수: '15',
      사업연도_시작: '2026년 1월 1일',
      사업연도_종료: '2026년 12월 31일',
      세무조정계산서_부수: '3',
      제출기한: '2027년 3월 31일',
      용역보수_한글: '5,000,000',
      용역보수_숫자: '5,000,000',
    },
  },
  SERVICE: {
    template: '용역계약서_template.docx',
    output: '테스트_용역계약_샘플전자.docx',
    data: {
      ...COMMON,
      용역종류: '재무자문',
      용역내용: '재무자문 용역',
      계약시작일: '2026년 5월 1일',
      계약종료일: '2026년 12월 31일',
      용역보수_한글: '10,000,000',
      용역보수_숫자: '10,000,000',
      // 새로 추가된 변수
      용역범위_상세: '① 재무 데이터 분석 및 검토\n② 경영 의사결정 자문 보고서 작성\n③ 월간 재무 리포트 제공',
      용역수행방법: '① 회사 자료 검토 후 분석 보고서 작성\n② 월 1회 정기 회의 진행\n③ 필요시 현장 방문',
      착수금_금액: '3,000,000',
      중도금_지급일: '2026년 8월 31일',
      중도금_금액: '4,000,000',
      잔금_금액: '3,000,000',
    },
  },
}

function fillTemplate(templatePath, data) {
  const content = readFileSync(templatePath, 'binary')
  const zip = new PizZip(content)
  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: '{{', end: '}}' },
  })
  doc.render(data)
  return doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' })
}

console.log('🧪 템플릿 채우기 테스트\n')

for (const [type, cfg] of Object.entries(TEST_DATA)) {
  console.log('═'.repeat(70))
  console.log(`📄 ${cfg.template}`)
  try {
    const buffer = fillTemplate(path.join(TEMPLATE_DIR, cfg.template), cfg.data)
    const outPath = path.join(OUT_DIR, cfg.output)
    await writeFile(outPath, buffer)
    console.log(`   ✅ ${cfg.output}`)
  } catch (err) {
    console.log(`   ❌ 실패:`, err.message)
    if (err.properties && err.properties.errors) {
      for (const e of err.properties.errors) {
        console.log(`      - ${e.message}`)
        if (e.properties && e.properties.context) {
          console.log(`        context: ${e.properties.context.substring(0, 80)}`)
        }
      }
    }
  }
  console.log()
}

console.log('═'.repeat(70))
console.log(`✅ 테스트 출력: ${OUT_DIR}`)
