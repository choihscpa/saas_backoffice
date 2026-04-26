// 서명란/용역범위/표 영역 XML 구조 진단
import JSZip from 'jszip'
import { readFile } from 'node:fs/promises'
import path from 'node:path'

const FORM_DIR =
  'C:/Users/creat/OneDrive/10. Project/14_Automate/04_SAAS/10_Contract_To_Cash/10_02_계약서 양식'

async function inspect(file) {
  const buffer = await readFile(path.join(FORM_DIR, file))
  const zip = await JSZip.loadAsync(buffer)
  const xml = await zip.file('word/document.xml').async('string')

  // <w:t> 노드들 추출 (속성도 포함)
  const regex = /<w:t(?:\s[^>]*)?>([\s\S]*?)<\/w:t>/g
  const texts = []
  let match
  while ((match = regex.exec(xml)) !== null) {
    texts.push(match[1])
  }

  console.log('═'.repeat(70))
  console.log(`📄 ${file} — 텍스트 노드 ${texts.length}개`)
  console.log('═'.repeat(70))

  // 서명란 부근
  console.log('\n🔍 [서명란] "용역의뢰인" ~ "용역수임인" 사이')
  for (let i = 0; i < texts.length; i++) {
    if (texts[i].includes('용역의뢰인')) {
      for (let j = i; j < Math.min(i + 25, texts.length); j++) {
        const t = texts[j].length > 60 ? texts[j].substring(0, 60) + '...' : texts[j]
        console.log(`  [${j}] "${t}"`)
        if (texts[j].includes('용역수임인')) break
      }
      break
    }
  }

  // 용역계약서만 — 용역범위, 표 부분
  if (file.includes('용역계약')) {
    console.log('\n🔍 [용역범위] "다음 각 호와 같다" 부근')
    for (let i = 0; i < texts.length; i++) {
      if (texts[i].includes('다음 각 호와 같다')) {
        for (let j = i; j < Math.min(i + 8, texts.length); j++) {
          const t = texts[j].length > 80 ? texts[j].substring(0, 80) + '...' : texts[j]
          console.log(`  [${j}] "${t}"`)
        }
        console.log('  ---')
      }
    }

    console.log('\n🔍 [제7조 표] "착수금" 부근')
    for (let i = 0; i < texts.length; i++) {
      if (texts[i].includes('착수금')) {
        for (let j = Math.max(0, i - 3); j < Math.min(i + 12, texts.length); j++) {
          const t = texts[j].length > 80 ? texts[j].substring(0, 80) + '...' : texts[j]
          console.log(`  [${j}] "${t}"`)
        }
        break
      }
    }

    // 표 부근 XML 구조 (텍스트 외 구조 포함)
    console.log('\n🔍 [표 XML 구조] "착수금" 주변 800자')
    const idx = xml.indexOf('착수금')
    if (idx > 0) {
      console.log(xml.substring(idx - 100, idx + 800))
    }
  }

  console.log('\n')
}

await inspect('기장대리계약서(2025년).docx')
await inspect('용역계약서(재무자문, 세무자문용)2025년.docx')
