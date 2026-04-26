// 템플릿 변환 결과 검증 — {{변수}} 가 실제로 들어갔는지 확인
import mammoth from 'mammoth'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const OUT_DIR =
  'C:/Users/creat/OneDrive/10. Project/14_Automate/04_SAAS/10_Contract_To_Cash/10_02_계약서 양식/templated'

const files = [
  '기장대리계약서_template.docx',
  '세무조정계약서_template.docx',
  '용역계약서_template.docx',
]

for (const f of files) {
  const buffer = await readFile(path.join(OUT_DIR, f))
  const result = await mammoth.extractRawText({ buffer })
  const placeholders = [...result.value.matchAll(/\{\{[^}]+\}\}/g)].map((m) => m[0])
  const unique = [...new Set(placeholders)]

  console.log('═'.repeat(60))
  console.log(`📄 ${f}`)
  console.log(`   감지된 변수 (${unique.length}개):`)
  for (const p of unique) {
    const count = placeholders.filter((x) => x === p).length
    console.log(`     - ${p}${count > 1 ? ` (${count}회)` : ''}`)
  }
  console.log()
}
