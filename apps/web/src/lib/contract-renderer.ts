// 계약서 .docx 생성 — docxtemplater 통합
import Docxtemplater from 'docxtemplater'
import PizZip from 'pizzip'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { ContractType } from '@prisma/client'
import { getTemplate, type TemplateField } from './contract-templates'

const TEMPLATE_DIR = path.join(process.cwd(), 'contract-templates')

export type RenderInput = {
  type: ContractType
  data: Record<string, string | number>
}

export type RenderOutput = {
  buffer: Buffer
  fileName: string
}

// 템플릿에 데이터 채워서 .docx 버퍼 생성
export function renderContract({ type, data }: RenderInput): RenderOutput {
  const template = getTemplate(type)
  if (!template.fileName) {
    throw new Error(`템플릿이 준비되지 않은 계약서 유형입니다: ${type}`)
  }

  const templatePath = path.join(TEMPLATE_DIR, template.fileName)
  const content = readFileSync(templatePath, 'binary')
  const zip = new PizZip(content)

  // 누락된 변수는 빈 문자열로 처리 (docxtemplater 가 에러내지 않도록)
  const safeData = buildSafeData(template.fields, data)

  const doc = new Docxtemplater(zip, {
    paragraphLoop: true,
    linebreaks: true,
    delimiters: { start: '{{', end: '}}' },
    nullGetter: () => '',
  })
  doc.render(safeData)

  const buffer = doc.getZip().generate({ type: 'nodebuffer', compression: 'DEFLATE' })

  // 파일명 — 회사명_계약서종류_계약일자.docx
  const companyName = String(data['회사명'] ?? '미지정').replace(/[\/\\:*?"<>|]/g, '_')
  const dateStr = `${data['계약일_년'] ?? ''}-${pad(data['계약일_월'])}-${pad(data['계약일_일'])}`
  const fileName = `${template.name}_${companyName}_${dateStr}.docx`

  return { buffer, fileName }
}

function pad(v: unknown): string {
  const s = String(v ?? '')
  return s.padStart(2, '0')
}

function buildSafeData(fields: TemplateField[], data: Record<string, unknown>): Record<string, string> {
  const safe: Record<string, string> = {}
  for (const f of fields) {
    const v = data[f.name]
    safe[f.name] = v === null || v === undefined ? '' : String(v)
  }
  return safe
}

// 템플릿 변수 검증 — 필수 필드 누락 체크
export function validateTemplateData(
  type: ContractType,
  data: Record<string, unknown>
): { ok: boolean; missing: string[] } {
  const template = getTemplate(type)
  const missing: string[] = []
  for (const f of template.fields) {
    if (f.required) {
      const v = data[f.name]
      if (v === null || v === undefined || String(v).trim() === '') {
        missing.push(f.label)
      }
    }
  }
  return { ok: missing.length === 0, missing }
}
