// Word 파일에서 본문 텍스트 추출 → 변수 후보 분석
import mammoth from 'mammoth'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const FORM_DIR = 'C:/Users/creat/OneDrive/10. Project/14_Automate/04_SAAS/10_Contract_To_Cash/10_02_계약서 양식'

const FILES = [
  '기장대리계약서(2025년).docx',
  '세무조정계약서(2025년).docx',
  '용역계약서(재무자문, 세무자문용)2025년.docx',
]

async function extractOne(filename) {
  const fullPath = path.join(FORM_DIR, filename)
  const buffer = await readFile(fullPath)
  const result = await mammoth.extractRawText({ buffer })
  return { filename, text: result.value, messages: result.messages }
}

const outputs = []
for (const f of FILES) {
  const r = await extractOne(f)
  outputs.push(r)
  console.log('═'.repeat(80))
  console.log(`📄 ${r.filename}`)
  console.log('─'.repeat(80))
  console.log(r.text)
  console.log()
}

await writeFile(
  'scripts/contract-extracted.json',
  JSON.stringify(outputs, null, 2),
  'utf-8'
)
console.log('✅ scripts/contract-extracted.json 저장 완료')
