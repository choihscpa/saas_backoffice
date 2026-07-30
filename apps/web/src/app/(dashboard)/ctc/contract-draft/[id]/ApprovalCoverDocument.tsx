// 결재표지 문서 렌더링 — 서버/클라이언트 공용 (no 'use client', hooks 없음)
import type { CSSProperties } from 'react'
import type { ApprovalCoverData } from './ApprovalCoverPanel'

const CONTRACT_TYPE_GROUPS = [
  {
    reportType: '보고서발행' as const,
    groups: [
      { group: '실사용역', rows: [{ items: [{ key: '자산/부채실사', hasNote: false }, { key: '기타재무실사', hasNote: false }] }] },
      { group: '평가용역', rows: [
        { items: [{ key: '상증법가치평가', hasNote: false }, { key: '미래가치평가', hasNote: false }, { key: '합병비율평가', hasNote: false }] },
        { items: [{ key: '기타자산평가', hasNote: false }, { key: '자본시장법상 외부평가', hasNote: false }] },
      ]},
      { group: '기타용역', rows: [
        { items: [{ key: '기업진단', hasNote: false }] },
        { items: [{ key: '임의용역[보고서발행]', hasNote: true }] },
      ]},
      { group: '세무용역', rows: [{ items: [{ key: '세무조정', hasNote: false }] }] },
    ],
  },
  {
    reportType: '보고서미발행' as const,
    groups: [
      { group: '기타용역', rows: [{ items: [{ key: '임의용역[보고서미발행]', hasNote: true }] }] },
      { group: '세무용역', rows: [
        { items: [{ key: '심사청구', hasNote: false }, { key: '기장', hasNote: false }] },
        { items: [{ key: '기타세무', hasNote: true }] },
      ]},
      { group: '기타', rows: [{ items: [{ key: '고문', hasNote: false }, { key: '자문', hasNote: true }] }] },
    ],
  },
] as const

export type ApprovalCoverDocProps = {
  data: ApprovalCoverData
  customerName: string
  period: string
  contractDate: string
}

const b: CSSProperties = { border: '1px solid #333' }
const cell: CSSProperties = { ...b, padding: '1.2mm 2.5mm', fontSize: '8.5pt', verticalAlign: 'middle' }
const head: CSSProperties = { ...cell, fontWeight: 'bold', backgroundColor: '#e8e8e8', textAlign: 'center' }

function Chk({ checked }: { checked: boolean }) {
  return <span style={{ fontSize: '11pt' }}>{checked ? '☑' : '☐'}</span>
}

export function ApprovalCoverDocument({ data, customerName, period, contractDate }: ApprovalCoverDocProps) {
  return (
    <div
      style={{
        background: 'white',
        padding: '8mm 12mm',
        fontFamily: "'Malgun Gothic', 'Noto Sans KR', Arial, sans-serif",
        fontSize: '8.5pt',
        lineHeight: '1.3',
        width: '210mm',
        maxHeight: '297mm',
        margin: '0 auto',
        boxSizing: 'border-box',
      }}
    >
      {/* 개정일 + 감사부직원 */}
      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '7pt', color: '#555', marginBottom: '0.8mm' }}>
        <span>(개정 2025.01.01.)</span>
        <span>
          감사부직원: {data.auditStaff || '___________'}&nbsp;&nbsp;
          (내선: {data.auditStaffExt || '\u00a0\u00a0\u00a0'})
        </span>
      </div>

      {/* 헤더: 삼덕회계법인 */}
      <div style={{ borderBottom: '2px solid #333', paddingBottom: '1.5mm', marginBottom: '1.5mm' }}>
        <div style={{ fontSize: '7pt', color: '#555' }}>
          <span style={{ color: '#c00', fontWeight: 'bold' }}>회계</span>가 바로서야{' '}
          <span style={{ color: '#c00', fontWeight: 'bold' }}>경제</span>가 바로 섭니다
        </div>
        <div style={{ fontSize: '14pt', fontWeight: 'bold', letterSpacing: '4px' }}>삼 덕 회 계 법 인</div>
      </div>

      {/* 제목 */}
      <div style={{ textAlign: 'center', marginBottom: '2.5mm' }}>
        <div style={{ fontSize: '13pt', fontWeight: 'bold', letterSpacing: '6px', textDecoration: 'underline' }}>
          용 역 계 약 서
        </div>
      </div>

      {/* 회사명 테이블 */}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1.5mm' }}>
        <tbody>
          <tr>
            <td style={{ ...head, width: '22mm' }} rowSpan={2}>회&nbsp;사&nbsp;명</td>
            <td style={{ ...head, width: '38mm' }}>용역의뢰인<br />(용역계약자)</td>
            <td style={{ ...cell, fontWeight: 'bold' }}>{data.companyName}</td>
            <td style={{ ...head, width: '22mm' }}>당법인<br />감사대상</td>
            <td style={{ ...cell, width: '12mm', textAlign: 'center' }}><Chk checked={data.isRequesterAuditClient} /> 여</td>
            <td style={{ ...cell, width: '12mm', textAlign: 'center' }}><Chk checked={!data.isRequesterAuditClient} /> 부</td>
          </tr>
          <tr>
            <td style={head}>용역대상자</td>
            <td style={{ ...cell, fontWeight: 'bold' }}>{customerName}</td>
            <td style={head}>당법인<br />감사대상</td>
            <td style={{ ...cell, textAlign: 'center' }}><Chk checked={data.isTargetAuditClient} /> 여</td>
            <td style={{ ...cell, textAlign: 'center' }}><Chk checked={!data.isTargetAuditClient} /> 부</td>
          </tr>
        </tbody>
      </table>

      {/* 계약구분 */}
      <ContractTypeTable checkedTypes={data.checkedTypes} typeNotes={data.typeNotes} />

      {/* 용역수행기간 / 계약체결일 */}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1.5mm' }}>
        <tbody>
          <tr>
            <td style={{ ...head, width: '26mm' }}>용역수행기간</td>
            <td style={cell}>{period}</td>
            <td style={{ ...head, width: '22mm' }}>계약체결일</td>
            <td style={{ ...cell, width: '28mm' }}>{contractDate}</td>
          </tr>
        </tbody>
      </table>

      {/* 감사부 / 감사부이사 / 용역수임자 */}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1.5mm' }}>
        <tbody>
          <tr>
            <td style={{ ...head, width: '22mm' }}>감&nbsp;사&nbsp;부</td>
            <td style={{ ...cell, width: '20mm' }}>{data.auditDept}</td>
            <td style={{ ...head, width: '22mm' }}>감사부이사</td>
            <td style={{ ...cell, width: '28mm' }}>{data.auditDirector}</td>
            <td style={{ ...head, width: '22mm' }}>용역수임자</td>
            <td style={cell}>{data.servicePerformer}</td>
          </tr>
        </tbody>
      </table>

      {/* 계약금액 / ERP */}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1.5mm' }}>
        <tbody>
          <tr>
            <td style={{ ...head, width: '26mm' }}>계 약 금 액<br />(VAT별도)</td>
            <td style={cell}>
              <span style={{ fontWeight: 'bold', fontSize: '10.5pt' }}>
                {data.contractAmount ? `${data.contractAmount}원` : ''}
              </span>
            </td>
            <td style={{ ...head, width: '28mm' }}>ERP 입력여부</td>
            <td style={{ ...cell, width: '14mm', textAlign: 'center' }}><Chk checked={data.erpEntered} /> 여</td>
            <td style={{ ...cell, width: '14mm', textAlign: 'center' }}><Chk checked={!data.erpEntered} /> 부</td>
          </tr>
        </tbody>
      </table>

      {/* 별첨 + 준법감시인 */}
      <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1.5mm' }}>
        <tbody>
          <tr>
            <td colSpan={3} style={{ ...cell, textAlign: 'center', fontWeight: 'bold', fontSize: '10pt' }}>
              별첨과 같이 계약체결 하고자 하오니{' '}
              <span style={{ color: '#1e40af' }}>검토</span>를 요청합니다.
            </td>
          </tr>
          <tr>
            <td style={{ ...head, width: '16mm', verticalAlign: 'top' }} rowSpan={2}>별&nbsp;&nbsp;첨</td>
            <td style={{ ...cell, lineHeight: '2' }} rowSpan={2}>
              <div><Chk checked={data.includeContract !== false} /> 용역계약서 (계약체결일 전에 검토요청 하여야함)</div>
              <div><Chk checked={data.includeIndependenceReview !== false} /> 용역업무 독립성준수검토표 및 위험평가검토표 (Sev 1200)</div>
              <div>
                <Chk checked={data.includeConsentForm} /> 용역수행동의서 또는, 용역수행협의서 (Sev 2000)
                <span style={{ fontSize: '8pt', color: '#555', marginLeft: '2mm' }}>(거래처가 감사업체인 경우, 둘 중 하나는 반드시 제출해야 함.)</span>
              </div>
              <div>
                <Chk checked={data.includeCapitalMarketEval} /> 자본시장법에 따른 외부평가 업무 수임평가서
                <span style={{ fontSize: '8pt', color: '#555', marginLeft: '2mm' }}>(자본시장법 외부평가업무 계약시 제출)</span>
              </div>
              <div>
                <Chk checked={data.includeOther} /> 기 타({data.otherAttachments || '                    '})
              </div>
            </td>
            <td style={{ ...head, width: '28mm', textAlign: 'center', fontSize: '8.5pt' }}>
              준법감시인 검토일
            </td>
          </tr>
          <tr>
            <td style={{ ...cell, height: '10mm', textAlign: 'center', fontSize: '8.5pt' }}>
              {data.complianceMonitorDate || ''}
            </td>
          </tr>
        </tbody>
      </table>

      {/* 결재란 */}
      <ApprovalTable />

      {/* 안내문 */}
      <div style={{ marginTop: '1.5mm', fontSize: '6.5pt', color: '#444', lineHeight: '1.5' }}>
        *담당이사의 검토일은 제일 앞선 일자로 기재되어야 합니다.<br />
        이후 사무국의 접수일이 기재된 후에 품질관리실장/ 감사부 본부장→ 대표이사 순으로 검토를 합니다.<br />
        따라서 계약서의 최종 계약일자는 품질관리실장, 감사부 본부장, 경영본부장의 계약서 검토일 이후로 기재되어야 합니다.<br />
        (담당이사의 검토일 → 최종 승인권자 계약서 검토일 → 최종계약서일 순임.)
      </div>

      {/* 비고 */}
      {data.memo && (
        <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: '2mm' }}>
          <tbody>
            <tr>
              <td style={{ ...head, width: '16mm', verticalAlign: 'top' }}>비&nbsp;&nbsp;고</td>
              <td style={{ ...cell, whiteSpace: 'pre-wrap', minHeight: '10mm' }}>{data.memo}</td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  )
}

function ContractTypeTable({
  checkedTypes,
  typeNotes,
}: {
  checkedTypes: string[]
  typeNotes: Record<string, string>
}) {
  const b2: CSSProperties = { border: '1px solid #333' }
  const cell2: CSSProperties = { ...b2, padding: '1mm 2.5mm', fontSize: '7.5pt', verticalAlign: 'middle' }
  const head2: CSSProperties = { ...cell2, fontWeight: 'bold', backgroundColor: '#e8e8e8', textAlign: 'center' }

  type FlatRow = {
    id: string
    items: readonly { key: string; hasNote: boolean }[]
    showReportType: boolean; reportType: string; reportTypeRowSpan: number
    showGroup: boolean; group: string; groupRowSpan: number
  }
  const flatRows: FlatRow[] = []
  for (const { reportType, groups } of CONTRACT_TYPE_GROUPS) {
    const reportRowCount = groups.reduce((s, g) => s + g.rows.length, 0)
    let firstReport = true
    for (const { group, rows } of groups) {
      let firstGroup = true
      for (const row of rows) {
        flatRows.push({
          id: `${reportType}-${group}-${flatRows.length}`,
          items: row.items,
          showReportType: firstReport, reportType, reportTypeRowSpan: reportRowCount,
          showGroup: firstGroup, group, groupRowSpan: rows.length,
        })
        firstReport = false
        firstGroup = false
      }
    }
  }

  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1.5mm', fontSize: '7.5pt' }}>
      <tbody>
        {flatRows.map((row, idx) => (
          <tr key={row.id}>
            {idx === 0 && (
              <td style={{ ...head2, width: '13mm', verticalAlign: 'middle' }} rowSpan={flatRows.length}>
                계<br />약<br />구<br />분
              </td>
            )}
            {row.showReportType && (
              <td style={{ ...head2, width: '18mm', verticalAlign: 'middle', fontSize: '8pt' }} rowSpan={row.reportTypeRowSpan}>
                {row.reportType}
              </td>
            )}
            {row.showGroup && (
              <td style={{ ...head2, width: '16mm', verticalAlign: 'middle', fontSize: '8pt' }} rowSpan={row.groupRowSpan}>
                {row.group}
              </td>
            )}
            <td style={{ ...cell2, lineHeight: '1.9' }}>
              {row.items.map(({ key, hasNote }, ii) => (
                <span key={key}>
                  {ii > 0 && '   '}
                  <Chk checked={checkedTypes.includes(key)} />
                  {' '}
                  <span style={{ fontWeight: checkedTypes.includes(key) ? 'bold' : undefined }}>
                    {key}
                    {hasNote && (checkedTypes.includes(key) && typeNotes[key]
                      ? ` (내용: ${typeNotes[key]})`
                      : ' (내용:           )'
                    )}
                  </span>
                </span>
              ))}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function ApprovalTable() {
  const b2: CSSProperties = { border: '1px solid #333' }
  const cell2: CSSProperties = { ...b2, padding: '1mm 1.5mm', fontSize: '7pt', textAlign: 'center', verticalAlign: 'middle' }
  const head2: CSSProperties = { ...cell2, fontWeight: 'bold', backgroundColor: '#e8e8e8' }
  const sigCell: CSSProperties = { ...cell2, height: '14mm', verticalAlign: 'bottom', color: '#bbb', fontSize: '6pt', paddingBottom: '1mm' }
  const labelCell: CSSProperties = { ...cell2, fontSize: '6.5pt', color: '#555' }
  const writeCell: CSSProperties = { ...cell2, height: '7mm' }

  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '1.5mm' }}>
      <tbody>
        <tr>
          <td style={{ ...head2, width: '14mm' }} rowSpan={2}>구&nbsp;&nbsp;&nbsp;분</td>
          <td style={head2}>감사부<br />승인</td>
          <td style={head2}>사무국<br />검토</td>
          <td style={head2} colSpan={2}>품질관리실<br />검토</td>
          <td style={head2} rowSpan={2}>감사부<br />본부장</td>
          <td style={head2} colSpan={2}>집행부<br />검토</td>
        </tr>
        <tr>
          <td style={{ ...cell2, fontSize: '7.5pt' }}>담당 이사</td>
          <td style={{ ...cell2, fontSize: '7.5pt' }}>접수담당</td>
          <td style={{ ...cell2, fontSize: '7.5pt' }}>품질관리요원</td>
          <td style={{ ...cell2, fontSize: '7.5pt' }}>품질관리실장</td>
          <td style={{ ...cell2, fontSize: '7.5pt' }}>경영본부장</td>
          <td style={{ ...cell2, fontSize: '7.5pt' }}>대표이사</td>
        </tr>
        <tr>
          <td style={head2} rowSpan={2}>일&nbsp;&nbsp;&nbsp;자</td>
          <td style={labelCell}>검토일</td>
          <td style={labelCell}>접수일</td>
          <td style={labelCell}>검토일</td>
          <td style={labelCell}>검토일</td>
          <td style={labelCell}>검토일</td>
          <td style={labelCell}>검토일</td>
          <td style={labelCell}>검토일</td>
        </tr>
        <tr>
          <td style={writeCell}></td>
          <td style={writeCell}></td>
          <td style={writeCell}></td>
          <td style={writeCell}></td>
          <td style={writeCell}></td>
          <td style={writeCell}></td>
          <td style={writeCell}></td>
        </tr>
        <tr>
          <td style={{ ...head2, lineHeight: '1.8' }}>서&nbsp;명<br />또는<br />날&nbsp;인</td>
          {Array.from({ length: 7 }).map((_, i) => (
            <td key={i} style={sigCell}>(서명/날인)</td>
          ))}
        </tr>
      </tbody>
    </table>
  )
}
