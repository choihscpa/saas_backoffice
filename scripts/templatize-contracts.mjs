// .docx → {{변수}} 템플릿 변환기 v2
//
// 처리 단계:
//   1. 텍스트 레벨 치환 — 인접한 <w:t> 노드를 평문으로 합쳐 정규식 매칭
//   2. XML 레벨 주입 — 빈 <w:p> 단락 / <w:tc> 표 셀에 placeholder 주입
//
// 원본은 보존, templated/ 폴더에 변환본 저장.
import JSZip from 'jszip'
import { readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'

const FORM_DIR =
  'C:/Users/creat/OneDrive/10. Project/14_Automate/04_SAAS/10_Contract_To_Cash/10_02_계약서 양식'
const OUT_DIR = path.join(FORM_DIR, 'templated')

// ─────────────────────────────────────────
// PART 1: 텍스트 노드 처리 (평문 치환)
// ─────────────────────────────────────────
function parseTextNodes(xml) {
  const regex = /(<w:t(?:\s[^>]*)?>)([\s\S]*?)(<\/w:t>)/g
  const nodes = []
  let match
  while ((match = regex.exec(xml)) !== null) {
    nodes.push({
      openTag: match[1],
      closeTag: match[3],
      text: match[2],
      start: match.index,
      end: match.index + match[0].length,
      flatStart: 0,
      flatEnd: 0,
    })
  }
  let flatPos = 0
  for (const n of nodes) {
    n.flatStart = flatPos
    flatPos += n.text.length
    n.flatEnd = flatPos
  }
  return nodes
}

const getFlatText = (nodes) => nodes.map((n) => n.text).join('')

function findNodeRange(nodes, start, end) {
  let startNode = -1, endNode = -1
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i]
    if (startNode === -1 && start >= n.flatStart && start < n.flatEnd) startNode = i
    if (endNode === -1 && end > n.flatStart && end <= n.flatEnd) {
      endNode = i
      break
    }
  }
  return { startNode, endNode }
}

function replaceRange(nodes, start, end, replacement) {
  const { startNode, endNode } = findNodeRange(nodes, start, end)
  if (startNode === -1 || endNode === -1) return false

  const sn = nodes[startNode], en = nodes[endNode]
  const beforeText = sn.text.substring(0, start - sn.flatStart)
  const afterText = en.text.substring(end - en.flatStart)

  if (startNode === endNode) {
    sn.text = beforeText + replacement + afterText
  } else {
    sn.text = beforeText + replacement
    for (let i = startNode + 1; i < endNode; i++) nodes[i].text = ''
    en.text = afterText
  }

  let flatPos = 0
  for (const n of nodes) {
    n.flatStart = flatPos
    flatPos += n.text.length
    n.flatEnd = flatPos
  }
  return true
}

function rebuildXml(originalXml, nodes) {
  let xml = originalXml
  for (let i = nodes.length - 1; i >= 0; i--) {
    const n = nodes[i]
    const escaped = n.text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
    let openTag = n.openTag
    if (n.text !== n.text.trim() && !openTag.includes('xml:space')) {
      openTag = openTag.replace(/<w:t/, '<w:t xml:space="preserve"')
    }
    xml = xml.substring(0, n.start) + openTag + escaped + n.closeTag + xml.substring(n.end)
  }
  return xml
}

function applyTextReplacements(nodes, replacements) {
  const stats = []
  for (const [pattern, replacement, label] of replacements) {
    const flat = getFlatText(nodes)
    const re = pattern instanceof RegExp ? pattern : new RegExp(pattern)
    const m = re.exec(flat)
    if (m) {
      const ok = replaceRange(nodes, m.index, m.index + m[0].length, replacement)
      stats.push({ label, replaced: ok, matched: m[0].substring(0, 40) })
    } else {
      stats.push({ label, replaced: false, matched: null })
    }
  }
  return stats
}

// ─────────────────────────────────────────
// PART 2: XML 레벨 주입 — 빈 단락/셀에 placeholder
// ─────────────────────────────────────────

// 빈 <w:p> 단락에 텍스트 주입 (서식 보존)
function injectIntoEmptyParagraph(xml, fromIndex, placeholder) {
  // 빈 단락 패턴: <w:p [attrs]>(<w:pPr>...</w:pPr>)?</w:p> — <w:r> 없음
  const emptyPRegex = /<w:p\b[^>]*>(?:<w:pPr>[\s\S]*?<\/w:pPr>)?<\/w:p>/g
  emptyPRegex.lastIndex = fromIndex

  const m = emptyPRegex.exec(xml)
  if (!m) return { xml, ok: false, pos: -1 }

  // <w:pPr>...</w:pPr> 추출 (있으면 보존)
  const pprMatch = m[0].match(/<w:pPr>([\s\S]*?)<\/w:pPr>/)
  const ppr = pprMatch ? pprMatch[0] : ''
  const pTagMatch = m[0].match(/<w:p\b[^>]*>/)
  const pOpen = pTagMatch[0]

  const newP = `${pOpen}${ppr}<w:r><w:t xml:space="preserve">${placeholder}</w:t></w:r></w:p>`
  return {
    xml: xml.substring(0, m.index) + newP + xml.substring(m.index + m[0].length),
    ok: true,
    pos: m.index + newP.length,
  }
}

// marker 텍스트 다음의 빈 단락에 주입
function injectAfterMarker(xml, markerText, placeholder, occurrence = 1) {
  const re = new RegExp(`<w:t[^>]*>[^<]*${escapeRegex(markerText)}[^<]*</w:t>`, 'g')
  let m
  let count = 0
  while ((m = re.exec(xml)) !== null) {
    count++
    if (count === occurrence) {
      // marker 가 속한 </w:p> 찾기
      const pEnd = xml.indexOf('</w:p>', m.index)
      if (pEnd === -1) return { xml, ok: false }
      return injectIntoEmptyParagraph(xml, pEnd, placeholder)
    }
  }
  return { xml, ok: false }
}

// marker 가 있는 <w:tc> 셀로부터 N칸 떨어진 빈 셀에 주입
function injectIntoTableCell(xml, markerText, skipCells, placeholder) {
  // marker 가 들어있는 <w:t> 찾기
  const markerRegex = new RegExp(`<w:t[^>]*>${escapeRegex(markerText)}</w:t>`)
  const m = markerRegex.exec(xml)
  if (!m) return { xml, ok: false }

  // marker 가 속한 </w:tc> 찾기
  let pos = xml.indexOf('</w:tc>', m.index)
  if (pos === -1) return { xml, ok: false }
  pos += '</w:tc>'.length

  // skipCells 만큼 셀 건너뛰기
  for (let i = 0; i < skipCells; i++) {
    pos = xml.indexOf('</w:tc>', pos)
    if (pos === -1) return { xml, ok: false }
    pos += '</w:tc>'.length
  }

  // 다음 셀 시작 — <w:tc> 찾기
  const cellStart = xml.indexOf('<w:tc>', pos - 10)
  if (cellStart === -1) return { xml, ok: false }
  const cellEnd = xml.indexOf('</w:tc>', cellStart) + '</w:tc>'.length
  if (cellEnd === '</w:tc>'.length - 1) return { xml, ok: false }

  const cellXml = xml.substring(cellStart, cellEnd)

  // 셀이 비어있는지 확인
  if (/<w:t[^>]*>[\s\S]*?<\/w:t>/.test(cellXml) && !/<w:t[^>]*>\s*<\/w:t>/.test(cellXml)) {
    // <w:t>...</w:t> 가 있고 그게 비어있지도 않으면 → 셀에 내용 있음
    const textOnly = cellXml.match(/<w:t[^>]*>([\s\S]*?)<\/w:t>/)
    if (textOnly && textOnly[1].trim() !== '') {
      return { xml, ok: false, reason: `cell after ${markerText}+${skipCells} not empty` }
    }
  }

  // 빈 셀의 <w:p> 에 텍스트 주입
  const newCellXml = cellXml.replace(
    /<w:p\b([^>]*)>((?:<w:pPr>[\s\S]*?<\/w:pPr>)?)([\s\S]*?)<\/w:p>/,
    (full, pAttrs, pPr, body) => {
      // 기존에 <w:r> 이 있으면 그 안의 텍스트만 교체, 없으면 새 <w:r> 추가
      if (/<w:r\b/.test(body)) {
        // 기존 run 의 <w:t> 만 교체
        const replaced = body.replace(/<w:t[^>]*>[\s\S]*?<\/w:t>/, `<w:t xml:space="preserve">${placeholder}</w:t>`)
        return `<w:p${pAttrs}>${pPr}${replaced}</w:p>`
      }
      return `<w:p${pAttrs}>${pPr}<w:r><w:t xml:space="preserve">${placeholder}</w:t></w:r></w:p>`
    }
  )

  return {
    xml: xml.substring(0, cellStart) + newCellXml + xml.substring(cellEnd),
    ok: true,
  }
}

function escapeRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

// ─────────────────────────────────────────
// 계약서별 규칙
// ─────────────────────────────────────────
const RULES = {
  '기장대리계약서(2025년).docx': {
    output: '기장대리계약서_template.docx',
    type: 'BOOKKEEPING',
    textReplacements: [
      [/주식회사\s*\[\s*\]/, '주식회사 {{회사명}}', '회사명'],
      [/계약일로부터\s*1년간/, '계약일로부터 {{계약기간_년수}}년간', '계약기간'],
      [/그\s*2\s*개월\s*전/, '그 {{해지통보_개월}}개월 전', '해지통보'],
      [/금\s*\[\s*\]원정으로/, '금 {{월정액보수}}원정으로', '월정액보수'],
      [/매월\s+일까지/, '매월 {{월정액_지급일}}일까지', '월정액지급일'],
      [/연간\s*\[\s*\]원정/, '연간 {{사무용비용_연간}}원정', '사무용비용'],
      [/년\s+월\s+일/, '{{계약일_년}}년 {{계약일_월}}월 {{계약일_일}}일', '계약일자'],
      // 서명란 — lookbehind/lookahead 로 첫 occurrence 만 매칭
      [/(?<=상\s+호\s*:)\s+(?=사무실)/, '  {{회사_상호}}    ', '회사_상호'],
      [/(?<=사무실\s*소재지\s*:)\s+(?=대\s)/, '  {{회사_주소}}    ', '회사_주소'],
      [/(?<=이\s+사\s*:)\s+(?=용역수임인)/, '  {{회사_대표이사}}    ', '회사_대표이사'],
    ],
    xmlInjections: [],
  },

  '세무조정계약서(2025년).docx': {
    output: '세무조정계약서_template.docx',
    type: 'TAX_ADJUSTMENT',
    textReplacements: [
      [/주식회사\s*\[\s*\]/, '주식회사 {{회사명}}', '회사명'],
      [
        /제\s+기\s+년\s+월\s+일부터\s+년\s+월\s+일까지/,
        '제 {{기수}}기 {{사업연도_시작}}부터 {{사업연도_종료}}까지',
        '사업연도',
      ],
      [/세무조정계산서\s+부를/, '세무조정계산서 {{세무조정계산서_부수}}부를', '계산서부수'],
      [/부를\s+년\s+월\s+일까지/, '부를 {{제출기한}}까지', '제출기한'],
      [
        /금\s+원\(\\\s+,\s*부가가치세\s*별도\)/,
        '금 {{용역보수_한글}} 원(\\{{용역보수_숫자}}, 부가가치세 별도)',
        '용역보수',
      ],
      [/년\s+월\s+일/, '{{계약일_년}}년 {{계약일_월}}월 {{계약일_일}}일', '계약일자'],
      // 서명란
      [/(?<=상\s+호\s*:)\s+(?=사무실)/, '  {{회사_상호}}    ', '회사_상호'],
      [/(?<=사무실\s*소재지\s*:)\s+(?=대\s)/, '  {{회사_주소}}    ', '회사_주소'],
      [/(?<=이\s+사\s*:)\s+(?=용역수임인)/, '  {{회사_대표이사}}    ', '회사_대표이사'],
    ],
    xmlInjections: [],
  },

  '용역계약서(재무자문, 세무자문용)2025년.docx': {
    output: '용역계약서_template.docx',
    type: 'SERVICE',
    textReplacements: [
      [/주식회사\s*\[\s*\]/, '주식회사 {{회사명}}', '회사명'],
      [/\[\s*\]용역과\s*관련하여/, '{{용역종류}}용역과 관련하여', '용역종류'],
      [/\[\s+용역\]/, '{{용역내용}}', '용역내용'],
      [
        /\[\s*\]년\s*\[\s*\]월\s*\[\s*\]일부터\s*\[\s*\]년\s*\[\s*\]월\s*\[\s*\]일까지/,
        '{{계약시작일}}부터 {{계약종료일}}까지',
        '계약기간',
      ],
      [
        /금\s+원\(\\\s+,\s*부가가치세\s*별도\)/,
        '금 {{용역보수_한글}} 원(\\{{용역보수_숫자}}, 부가가치세 별도)',
        '용역보수',
      ],
      [/년\s+월\s+일/, '{{계약일_년}}년 {{계약일_월}}월 {{계약일_일}}일', '계약일자'],
      // 서명란 — 용역계약서는 표기가 약간 다름 (공백 적음)
      [/(?<=상\s+호\s*:)\s+(?=사무실)/, '  {{회사_상호}}    ', '회사_상호'],
      [/(?<=소재\s*지\s*:)\s+(?=대\s)/, '  {{회사_주소}}    ', '회사_주소'],
      [/(?<=이\s+사\s*:)\s+(?=용역수임인)/, '  {{회사_대표이사}}    ', '회사_대표이사'],
    ],
    xmlInjections: [
      // 빈 단락에 주입 — marker 다음의 첫 빈 단락
      { type: 'paragraph', marker: '용역의 범위는 다음 각 호와 같다', occurrence: 1, placeholder: '{{용역범위_상세}}', label: '용역범위' },
      { type: 'paragraph', marker: '업무 처리 기준 또는 방법은 다음 각 호와 같다', occurrence: 1, placeholder: '{{용역수행방법}}', label: '용역수행방법' },
      // 표 셀 주입 — marker 셀에서 N칸 뒤 빈 셀
      { type: 'cell', marker: '착수금', skipCells: 1, placeholder: '{{착수금_금액}}', label: '착수금_금액' },
      { type: 'cell', marker: '중도금', skipCells: 0, placeholder: '{{중도금_지급일}}', label: '중도금_지급일' },
      { type: 'cell', marker: '중도금', skipCells: 1, placeholder: '{{중도금_금액}}', label: '중도금_금액' },
      { type: 'cell', marker: '잔금', skipCells: 1, placeholder: '{{잔금_금액}}', label: '잔금_금액' },
    ],
  },
}

// ─────────────────────────────────────────
// 변환 실행
// ─────────────────────────────────────────
async function templatize(filename, config) {
  const inputPath = path.join(FORM_DIR, filename)
  const buffer = await readFile(inputPath)

  const zip = await JSZip.loadAsync(buffer)
  let docXml = await zip.file('word/document.xml').async('string')

  // PART 1: 텍스트 레벨 치환
  const nodes = parseTextNodes(docXml)
  const textStats = applyTextReplacements(nodes, config.textReplacements)
  docXml = rebuildXml(docXml, nodes)

  // PART 2: XML 레벨 주입
  const xmlStats = []
  for (const inj of config.xmlInjections) {
    let result
    if (inj.type === 'paragraph') {
      result = injectAfterMarker(docXml, inj.marker, inj.placeholder, inj.occurrence)
    } else if (inj.type === 'cell') {
      result = injectIntoTableCell(docXml, inj.marker, inj.skipCells, inj.placeholder)
    }
    xmlStats.push({ label: inj.label, replaced: result.ok, reason: result.reason })
    if (result.ok) docXml = result.xml
  }

  zip.file('word/document.xml', docXml)
  const outBuffer = await zip.generateAsync({ type: 'nodebuffer' })

  const outputPath = path.join(OUT_DIR, config.output)
  await writeFile(outputPath, outBuffer)

  return { input: filename, output: config.output, type: config.type, textStats, xmlStats }
}

async function main() {
  await mkdir(OUT_DIR, { recursive: true })
  console.log('🔧 계약서 템플릿 변환 v2 (서명란 + 표 셀 포함)\n')

  const allResults = []
  for (const [filename, config] of Object.entries(RULES)) {
    console.log('═'.repeat(70))
    console.log(`📄 ${filename}`)
    console.log(`   → ${config.output} (${config.type})`)
    console.log()

    const result = await templatize(filename, config)
    allResults.push(result)

    console.log('   [텍스트 치환]')
    for (const s of result.textStats) {
      const icon = s.replaced ? '✅' : '❌'
      console.log(`     ${icon} ${s.label}${s.matched ? ` — "${s.matched}"` : ''}`)
    }

    if (result.xmlStats.length > 0) {
      console.log('   [XML 주입]')
      for (const s of result.xmlStats) {
        const icon = s.replaced ? '✅' : '❌'
        console.log(`     ${icon} ${s.label}${s.reason ? ` — ${s.reason}` : ''}`)
      }
    }
    console.log()
  }

  console.log('═'.repeat(70))
  console.log(`✅ 템플릿 저장 완료: ${OUT_DIR}`)

  await writeFile(
    path.join(OUT_DIR, '_template-vars.json'),
    JSON.stringify(allResults, null, 2),
    'utf-8'
  )
}

main().catch((err) => {
  console.error('❌ 변환 실패:', err)
  process.exit(1)
})
