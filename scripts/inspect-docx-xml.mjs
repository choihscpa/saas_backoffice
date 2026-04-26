// docx XML 구조 진단 — 텍스트가 어떻게 쪼개져 있는지 확인
import JSZip from 'jszip'
import { readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const FORM_DIR =
  'C:/Users/creat/OneDrive/10. Project/14_Automate/04_SAAS/10_Contract_To_Cash/10_02_계약서 양식'

const file = '기장대리계약서(2025년).docx'
const buffer = await readFile(path.join(FORM_DIR, file))
const zip = await JSZip.loadAsync(buffer)
const xml = await zip.file('word/document.xml').async('string')

// 1) 모든 <w:t>...</w:t> 텍스트 추출 (run 단위)
const textMatches = [...xml.matchAll(/<w:t[^>]*>([\s\S]*?)<\/w:t>/g)]
console.log(`총 <w:t> 요소 수: ${textMatches.length}\n`)

// 2) "주식회사" 가 들어있는 위치 주변 출력
console.log('═'.repeat(60))
console.log('🔍 "주식회사" 부근 (10개)')
console.log('═'.repeat(60))
for (let i = 0; i < textMatches.length; i++) {
  if (textMatches[i][1].includes('주식회사')) {
    for (let j = Math.max(0, i - 1); j < Math.min(textMatches.length, i + 5); j++) {
      console.log(`  [${j}] "${textMatches[j][1]}"`)
    }
    console.log()
    break
  }
}

// 3) "1년간" 부근
console.log('═'.repeat(60))
console.log('🔍 "1년간" 부근')
console.log('═'.repeat(60))
for (let i = 0; i < textMatches.length; i++) {
  if (textMatches[i][1].includes('1년간')) {
    for (let j = Math.max(0, i - 2); j < Math.min(textMatches.length, i + 5); j++) {
      console.log(`  [${j}] "${textMatches[j][1]}"`)
    }
    console.log()
    break
  }
}

// 4) "원정" 부근
console.log('═'.repeat(60))
console.log('🔍 "원정" 부근 (모든 위치)')
console.log('═'.repeat(60))
for (let i = 0; i < textMatches.length; i++) {
  if (textMatches[i][1].includes('원정')) {
    for (let j = Math.max(0, i - 4); j < Math.min(textMatches.length, i + 2); j++) {
      console.log(`  [${j}] "${textMatches[j][1]}"`)
    }
    console.log('---')
  }
}

// 5) "년   월   일" 부근
console.log('═'.repeat(60))
console.log('🔍 "년   월   일" 부근')
console.log('═'.repeat(60))
for (let i = 0; i < textMatches.length; i++) {
  if (textMatches[i][1].includes('년') && textMatches[i][1].includes('월')) {
    for (let j = Math.max(0, i - 1); j < Math.min(textMatches.length, i + 3); j++) {
      console.log(`  [${j}] "${textMatches[j][1]}"`)
    }
    console.log('---')
  }
}

// 6) 전체 첫 50개 텍스트
console.log('═'.repeat(60))
console.log('📋 첫 30개 텍스트 노드')
console.log('═'.repeat(60))
for (let i = 0; i < Math.min(30, textMatches.length); i++) {
  console.log(`  [${i}] "${textMatches[i][1]}"`)
}
