'use client'

import type { CSSProperties, ReactNode } from 'react'
import { useEffect } from 'react'
import type { IndependenceReviewData } from './IndependenceReviewPanel'
import { WSJ_TYPES, NONWSJ_TYPES } from './IndependenceReviewPanel'

// ── Sev1200-3 특수관계자 범위 그림 ─────────────────────────────────────────
function SpecialRelatedPartyDiagram() {
  return (
    <div
      style={{
        display: 'flex',
        gap: '5mm',
        margin: '4mm 0',
        fontSize: '7.5pt',
        border: '0.5px solid #888',
        padding: '3mm',
      }}
    >
      {/* 공인회계사법(상장, 비상장) */}
      <div style={{ flex: 1, textAlign: 'center' }}>
        <div
          style={{
            fontWeight: 'bold',
            textDecoration: 'underline',
            marginBottom: '3mm',
            fontSize: '8pt',
          }}
        >
          공인회계사법(상장, 비상장)
        </div>
        <svg
          viewBox="0 0 170 140"
          style={{ width: '100%', maxHeight: '150px' }}
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <marker id="arrCpaL" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
              <polygon points="0 0,8 3,0 6" fill="#555" />
            </marker>
          </defs>
          <ellipse cx="85" cy="38" rx="72" ry="30" fill="#c0c0c0" stroke="#555" strokeWidth="1" />
          <text x="85" y="33" textAnchor="middle" fontSize="9" fontFamily="serif" fontWeight="bold">
            （1）
          </text>
          <text x="85" y="48" textAnchor="middle" fontSize="9" fontFamily="serif" fontWeight="bold">
            피감사회사
          </text>
          <line x1="85" y1="68" x2="85" y2="100" stroke="#555" strokeWidth="1" markerEnd="url(#arrCpaL)" />
          <text x="98" y="88" fontSize="7.5" fontFamily="serif" fill="#555">
            지배력
          </text>
          <ellipse cx="85" cy="120" rx="65" ry="22" fill="white" stroke="#555" strokeWidth="1" />
          <text x="85" y="116" textAnchor="middle" fontSize="9" fontFamily="serif">
            （2）
          </text>
          <text x="85" y="128" textAnchor="middle" fontSize="9" fontFamily="serif">
            자회사
          </text>
        </svg>
      </div>

      {/* 공인회계사윤리기준(상장) */}
      <div style={{ flex: 2.2, textAlign: 'center' }}>
        <div
          style={{
            fontWeight: 'bold',
            textDecoration: 'underline',
            marginBottom: '3mm',
            fontSize: '8pt',
          }}
        >
          공인회계사윤리기준(상장)
        </div>
        <svg
          viewBox="0 0 360 200"
          style={{ width: '100%', maxHeight: '210px' }}
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <marker id="arrEthR" markerWidth="8" markerHeight="6" refX="8" refY="3" orient="auto">
              <polygon points="0 0,8 3,0 6" fill="#555" />
            </marker>
          </defs>

          {/* (3) 모회사 */}
          <ellipse cx="85" cy="28" rx="62" ry="23" fill="white" stroke="#555" strokeWidth="1" />
          <text x="85" y="23" textAnchor="middle" fontSize="8.5" fontFamily="serif">（3）</text>
          <text x="85" y="36" textAnchor="middle" fontSize="8.5" fontFamily="serif">모회사</text>

          {/* (4) 투자회사 */}
          <ellipse cx="275" cy="28" rx="67" ry="23" fill="white" stroke="#555" strokeWidth="1" />
          <text x="275" y="23" textAnchor="middle" fontSize="8.5" fontFamily="serif">（4）</text>
          <text x="275" y="36" textAnchor="middle" fontSize="8.5" fontFamily="serif">투자회사</text>

          {/* (1) 피감사회사 – 중앙, 음영 */}
          <ellipse cx="180" cy="105" rx="72" ry="32" fill="#c0c0c0" stroke="#555" strokeWidth="1" />
          <text x="180" y="99" textAnchor="middle" fontSize="9" fontFamily="serif" fontWeight="bold">（1）</text>
          <text x="180" y="113" textAnchor="middle" fontSize="9" fontFamily="serif" fontWeight="bold">피감사회사</text>

          {/* (6) 자매회사 */}
          <ellipse cx="42" cy="148" rx="40" ry="22" fill="white" stroke="#555" strokeWidth="1" />
          <text x="42" y="143" textAnchor="middle" fontSize="8" fontFamily="serif">（6）</text>
          <text x="42" y="156" textAnchor="middle" fontSize="8" fontFamily="serif">자매회사</text>

          {/* (2) 자회사 */}
          <ellipse cx="148" cy="188" rx="52" ry="20" fill="white" stroke="#555" strokeWidth="1" />
          <text x="148" y="184" textAnchor="middle" fontSize="8.5" fontFamily="serif">（2）</text>
          <text x="148" y="196" textAnchor="middle" fontSize="8.5" fontFamily="serif">자회사</text>

          {/* (5) 피투자회사 */}
          <ellipse cx="308" cy="162" rx="50" ry="22" fill="white" stroke="#555" strokeWidth="1" />
          <text x="308" y="157" textAnchor="middle" fontSize="8" fontFamily="serif">（5）</text>
          <text x="308" y="169" textAnchor="middle" fontSize="8" fontFamily="serif">피투자회사</text>

          {/* 화살표: (3) → (1) */}
          <line x1="120" y1="44" x2="158" y2="86" stroke="#555" strokeWidth="1" markerEnd="url(#arrEthR)" />
          <text x="115" y="62" fontSize="7" fontFamily="serif" fill="#555">지배력</text>
          <text x="112" y="72" fontSize="7" fontFamily="serif" fill="#555">(중요성)</text>

          {/* 화살표: (4) → (1) */}
          <line x1="240" y1="44" x2="214" y2="86" stroke="#555" strokeWidth="1" markerEnd="url(#arrEthR)" />
          <text x="215" y="60" fontSize="7" fontFamily="serif" fill="#555">유의적인</text>
          <text x="210" y="70" fontSize="7" fontFamily="serif" fill="#555">영향력(중요성)</text>

          {/* 화살표: (3) → (6) */}
          <line x1="65" y1="48" x2="52" y2="127" stroke="#555" strokeWidth="1" markerEnd="url(#arrEthR)" />
          <text x="22" y="85" fontSize="6.5" fontFamily="serif" fill="#555">지배력</text>
          <text x="18" y="95" fontSize="6.5" fontFamily="serif" fill="#555">(중요성)</text>

          {/* 화살표: (1) → (2) */}
          <line x1="162" y1="135" x2="152" y2="168" stroke="#555" strokeWidth="1" markerEnd="url(#arrEthR)" />
          <text x="158" y="155" fontSize="7" fontFamily="serif" fill="#555">지배력</text>

          {/* 화살표: (1) → (5) */}
          <line x1="245" y1="120" x2="272" y2="143" stroke="#555" strokeWidth="1" markerEnd="url(#arrEthR)" />
          <text x="254" y="132" fontSize="6.5" fontFamily="serif" fill="#555">유의적인</text>
          <text x="250" y="142" fontSize="6.5" fontFamily="serif" fill="#555">영향력(중요성)</text>
        </svg>
      </div>
    </div>
  )
}

type Props = {
  data: IndependenceReviewData
  computedSections: ('A' | 'B' | 'C')[]
  requesterCompany?: string
  onClose: () => void
}

const PRINT_ID = 'independence-review-print'

// ── PDF 원문 레이블 ────────────────────────────────────────────────────
const WSJ_PDF_LABELS: Record<string, string> = {
  WSJ_희생조사보고서: '회생, 조사보고서',
  WSJ_미래가치평가: '미래가치평가',
  WSJ_상증평가: '상증법평가(이익추정이 포함된 경우)',
  WSJ_자산부채실사: '자산부채실사 (기업의 가치를 확인해주는 경우)',
  WSJ_가치평가:
    '가치평가 (무형자산, 비상장주식, 사업부, 영업권, 전환사채, 주식매수선택권, 사용료적정성검토, 부동산, PPA, NPL)',
  WSJ_합병비율평가: '합병비율평가',
  WSJ_사업타당성평가: '사업타당성평가(사업타당성분석을 포함)',
  WSJ_영업양수도검토: '영업양수도에 대한 적정성검토',
  WSJ_현물출자조사보고서: '현물출자 조사보고서',
  WSJ_기타: '기타 주관적인 판단이 반영된 업무',
}

const NONWSJ_PDF_LABELS: Record<string, string> = {
  NWSJ_상증평가: '상증법평가(이익추정이 없는 경우)',
  NWSJ_자산부채실사: '자산부채실사(단순한 확인작업, 재고나 유형자산의 개수만을 확인한 경우)',
  NWSJ_투자자금실사:
    '투자자금실사 (투자한 자금에 대하여 일정한 절차에 의하여 확인만 해주는 경우)',
  NWSJ_합의된절차보고서:
    '합의된절차보고서 (업무를 수행하는 아무 세세한 부분까지 기재한 경우로서 단순히 평가방법만을 합의한 경우에는 합의된절차보고서로 볼 수 없음. 예를 들어, DCF로 기업가치를 평가하기로 합의한 경우에는 평가보고서로서 WSJ업무에 해당함)',
  NWSJ_기업가치계산보고서:
    '기업가치계산보고서(대상기업의 매출액, Cash Flow, WACC를 주어진 채로 계산만 하는 업무)',
  NWSJ_세무조정계산서: '세무조정계산서',
  NWSJ_세무기타:
    '세무기타(세무조사와 세무자문, 세무고문을 의미하며 보고서발행이 없는 경우)',
  NWSJ_회계기타:
    '회계기타(회계자문과 회계고문을 의미하며 보고서발행이 없는 경우)',
  NWSJ_원가배분: '원가배분',
  NWSJ_재무제표작성지원: '재무제표작성지원',
  NWSJ_MA인수자문: 'M&A등 인수자문',
  NWSJ_기타: '기타 업무',
}

// ── Section A 전문 ─────────────────────────────────────────────────────
const A_Q01 = `1. 당 법인은 감사하는 회사에 대하여 감사계약체결 기간 중에 다음 각호의 비감사업무를 제공하려고 하는가? (공인회계사법 및 시행령)
가. 회계기록과 재무제표의 작성
나. 내부감사업무의 대행
다. 재무정보체제의 구축 또는 운영
라. 자산·자본, 그 밖의 권리 등(이하 "자산등"이라 한다)을 매도 또는 매수하기 위한 다음 각 목의 업무(부실채권의 회수를 목적으로 대통령령으로 정하는 사항은 제외한다)
   ㉠ 자산등에 대한 실사·재무보고·가치평가
   ㉡ 자산등의 매도∙매수거래 또는 계약의 타당성에 대한 의견제시
라-1. 라 호 각 목 외의 부분에 따라 부실채권의 회수를 목적으로 하는 채권자협의체가 구성된 경우에, 그 채권자협의체의 구성원(이하 "구성원"이라 한다)이 출자전환 또는 대주주의 담보제공 등을 원인으로 하여 취득한 자산·자본·그 밖의 권리 등(이하 "자산등"이라 한다)을 공동으로 매도하기 위하여 하는 라 호 각 목의 업무(이하 "실사 등의 업무"라 한다)를 할 수 있음
라-2. 라-1 호에 불구하고 다음 각 목의 어느 하나에 해당하는 회계법인 또는 감사반 구성원은 라-1 호에 따른 실사 등의 업무를 할 수 없음
   ㉠ 자산 등을 공동으로 매도하는 업무를 주관하는 구성원을 감사하거나 증명하는 업무를 수행하는 경우
   ㉡ 공동으로 매도하고자 하는 자산 등의 100분의 50 이상을 소유한 구성원을 감사하거나 증명하는 업무를 수행하는 경우
   ㉢ 감사하거나 증명하는 업무를 수행 중인 구성원들이 보유하고 있는 자산 등의 합계가 공동으로 매도하고자 하는 자산 등의 100분의 50 이상에 해당하는 경우
마. 인사 및 조직 등에 관한 지원업무
바. 재무제표에 계상되는 보험충당부채 금액 산출과 관련되는 보험계리업무
사. 민·형사 소송에 대한 자문업무
아. 자금조달ㆍ투자 관련 알선 및 중개업무
자. 중요한 자산의 처분 및 양도, 지배인의 선임 또는 해임 등 경영에 관한 의사결정으로서 임원이나 이에 준하는 직위의 역할에 해당하는 업무
차. 그 밖에 재무제표의 감사 또는 증명업무와 이해상충의 소지가 있는 것으로서 대통령령으로 정하는 업무
카. 주권상장법인과 관련된 다음의 업무(자본시장과금융투자업에관한법률, 자본시장과금융투자업에관한법률시행령, 증권의발행및공시등에관한규정)
   ㉠ 합병시 합병비율 평가업무
   ㉡ 중요한 영업이나 자산의 양수도시 양수도가액의 평가업무
   ㉢ 주식의 포괄적교환,포괄적이전시 교환비율 및 이전비율의 산정업무
   ㉣ 분할합병시 분할합병비율의 평가업무`

const A_Q02 = `2. 당 법인은 감사하는 회사에 대하여 상기 1.에 해당하는 업무 이외의 업무를 수행하기 전에 그 회사의 감사(「상법」제415조의2의 규정에 의한 감사위원회를 포함한다. 이하 "감사등"이라 한다)와 그 업무에 대하여 협의하지 못하였거나 이해상충의 소지가 높은 업무에 대하여 감사등의 동의를 얻지 못하였는가?`

const A_Q03 = `3. 당 법인은 상기 2.의 규정에 의한 절차에 따라 그 업무를 수행한 경우에 감사등과의 협의사항 및 감사등의 동의와 관련한 사항을 문서화하지 못하였는가?(보존기간 8년)`

const A_Q04 = `4. 당 법인은 감사하는 회사에 대하여 감사업무수임 기간(회계법인이 보고하는 재무제표의 회계기간 포함) 중에 다음 각호의 1에 해당되는 비감사업무용역을 제공하려고 하는가? (윤리기준 290.31-32, 290.159-161, 290.192-195, 290.203-204)
가. 거래를 승인, 실행, 완결하는 행위 또는 감사의뢰인을 대신하여 권한을 행사하거나 이와 같은 권한을 갖는 경우
나. 당 법인의 권고사항 중 특정 사항을 이행해야 한다고 결정해주는 경우
다. 감사위원회 등 내부감시기구에 경영자의 역할로 보고하는 경우
라. 감사의뢰인의 자산을 보관하는 경우
마. 감사의뢰인 소속 직원의 경상적인 활동성과를 감독하는 경우
바. 거래의 발생을 입증할 수 있는 전자문서 또는 다른 형태의 증빙서류나 원시자료(예를 들어, 구매주문서, 급여지급을 위한 업무시간 기록카드, 판매지시서)를 작성하는 경우
사. 감사의뢰인의 회계 또는 재무제표 작성에 영향을 미치는 직위에 당 법인 등(당 법인의 네트웍회계법인인 NEXIA를 포함한다. 이하 동일하다)의 직원을 파견하는 경우
아. 감사의뢰인에게 소송지원서비스를 제공함에 있어서 소송지원서비스의 일환으로 제공된 추정치가 재무제표에 반영되는 금액이나 공시에 영향을 주거나 당 법인 등이 감사의뢰인을 대신하여 경영의사결정을 하는 역할을 하는 경우
자. 감사의뢰인을 위하여 회사의 재무제표 등에 영향을 주는 직위의 고위경영자를 모집해 주는 경우
차. 감사의뢰인의 주식을 알선, 중개 및 인수(underwriting)하는 경우`

const SECTION_A_FULL = [
  { key: 'A_Q01', text: A_Q01 },
  { key: 'A_Q02', text: A_Q02 },
  { key: 'A_Q03', text: A_Q03 },
  { key: 'A_Q04', text: A_Q04 },
] as const

// ── Section B 전문 ─────────────────────────────────────────────────────
const SECTION_B_I_FULL = [
  {
    key: 'B_Q1_1',
    text: `1. 외부평가기관(이하 "평가자"라 함)은 평가업무를 수행함에 있어 공정성, 객관성 및 정당한 주의의무를 유지하지 아니하고 업무를 수행하였는가?`,
  },
  {
    key: 'B_Q1_2',
    text: `2. 평가업무 수행과정에서 획득한 정보와 평가결과를 정당한 사유 없이 누설하거나 의뢰 받은 목적 이외에 사용하였는가?`,
  },
  {
    key: 'B_Q1_3',
    text: `3. 성공보수조건으로 외부평가계약을 체결하였는가?`,
  },
  {
    key: 'B_Q1_4',
    text: `4. 수행하려는 비감사업무가 다음에 열거된 위험이 높은 용역의 예시에 해당하는가?
가. 사업타당성검토
나. 가치평가된 순자산가치가 장부상 순자산가치에 비하여 고평가된 경우
다. 지하자원의 평가
라. 인력서비스에 대한 평가
마. 무형자산을 고평가 등`,
  },
] as const

const SECTION_B_II_FULL = [
  {
    key: 'B_Q2_1',
    text: `1. 업무 수행 이전에 내부 승인이 이루어진 계약서에 따라 계약체결을 완료하였는가?`,
  },
  {
    key: 'B_Q2_2',
    text: `2. 평가자는 평가업무 수행 시 실지조사 등에 의해 평가 대상자산을 확인하였으며 특히, 해외에 소재한 회사에 대한 가치평가시 해당 회사에 대한 해외 현지 실지조사가 이루어졌는가?`,
  },
  {
    key: 'B_Q2_3',
    text: `3. 평가자의 평가 결과 산출되는 가치가 공정시장가치(Fair Market Value)를 원칙으로 하고 있으며, 다음과 같은 부적절한 평가사례를 회피하고 있는가?
가. 기계장치가 설치되어 있지 않은 공장부지와 공장건물을 평가함에 있어 외국 유수의 기업으로부터 정밀한 설비라인을 설치한 경우를 가정하여 평가
나. 건설중인 건물에 대하여 완성건물을 가정하여 이익접근법으로 평가하면서 미분양위험을 고려하지 않고 평가
다. 이익접근법을 적용하여 평가하면서 평가대상 자산을 현재 상태와 다르게 가정(예: 토지가 현재 농지임에도 산업용지로 가정)하여 평가
라. 현재 염전인 토지를 휴양시설 건설부지로 쓰기 위해 매입하는 거래와 관련하여 관련 인허가등이 결정되지 않았음에도 불구하고 휴양시설건설에 따른 개발이익을 반영하여 평가`,
  },
  {
    key: 'B_Q2_4',
    text: `4. 타전문가의 업무를 활용할 때에는 타전문가가 적용한 가정과 방법을 이해하고, 그 적정성과 합리성을 고려하여 활용여부를 검토하였는가?`,
  },
  {
    key: 'B_Q2_5',
    text: `5. 타전문가의 적격성과 객관성을 평가할 때 다음 사항이 고려되었는가?
가. 국가 및 전문가단체 등이 발행한 자격증·면허증·회원증
나. 평가분야의 경험이나 명성
다. 재무적으로 회사(의뢰인)에의 종속여부, 회사에의 투자여부
라. 평가 관련 회사와 성공보수조건의 보수지급계약체결여부`,
  },
  {
    key: 'B_Q2_6',
    text: `6. 타전문가가 수행한 업무를 평가의견서에 인용하는 경우 타전문가의 동의를 받고 동의를 받았음을 함께 기재하였는가?`,
  },
  {
    key: 'B_Q2_7',
    text: `7. 평가자는 회사 등이 제시한 평가를 위한 기초자료(예측자료, 전문가의 평가자료 포함)에 대하여 객관성·적정성 여부를 확인하기 위하여 상당한 주의를 기울였는가?`,
  },
  {
    key: 'B_Q2_8',
    text: `8. 평가시 설정한 가정이나 기초변수가 합리적 근거를 토대로 하였으며 다음과 같은 부적절한 평가사례를 회피하고 있는가?
가. 평가시 투입되는 변수에 대한 합리적 근거 없이 가정하거나 평가치를 시나리오별로 제시하면서 각 시나리오 설정기준(예: 시장점유율, 예상 판매량 등)에 대한 합리적인 근거 부재
나. 특허에 대한 전용실시권을 평가하면서 특허권의 법적 존속기간을 초과하여 영구 사용가능한 것으로 가정하여 평가`,
  },
  {
    key: 'B_Q2_9',
    text: `9. 대상자산의 특성을 고려하여 평가에 사용되는 평가접근법 및 평가방법을 정하였으며 다음과 같은 부적절한 평가사례를 회피하고 있는가?
가. 신생 벤처기업이나 적자기업 등의 가치평가에 자산접근법 또는 시장접근법의 적용을 고려하지 않고 이익접근법만을 적용하여 평가
나. 영업활동을 수행하지 않고 부동산이나 타 회사의 지분을 보유함으로써 이익을 얻는 지주회사 평가시 자산접근법 또는 시장접근법을 고려하지 않고 이익접근법만을 적용하여 평가
다. 야산에 장뇌삼 종자 파종 및 1년생 이식을 한지 2년이 안된 장뇌삼밭을 자산접근법 또는 시장접근법을 고려하지 않고 이익접근법만을 적용하여 평가
라. 건물(공장)건설부지를 매입함에 있어 자산접근법 또는 시장접근법이 아닌 건물(공장)을 완공했을 경우를 가정한 이익접근법으로 평가
마. 설립된지 5년 미만인 기업가치를 평가하면서 자산접근법 또는 시장접근법의 적용을 고려하지 않고 실현가능성이 낮은 미래추정치를 근거로 이익접근법만을 적용하여 평가
바. 이익접근법을 적용할 때 기업의 위험보다 개별 특허기술의 사업위험이 일반적으로 높음에도 불구하고 할인율 산정시 기업의 위험을 산정하는 일반적인 방법인 WACC 방법을 적용하고 별도의 위험 미조정(평가대상자산 자체의 위험 미반영)
사. 미래 효익 추정시 예측기간을 5년 이상으로 확보하여야 함에도 불구하고 5년 미만으로 추정하여 평가
아. 영구가치산출시 적용하는 영구성장률을 과거 5년치 평균성장률보다 높게 추정하여 평가`,
  },
  {
    key: 'B_Q2_10',
    text: `10. 각 평가접근법 및 평가방법을 사용하여 산정된 가치추정치를 근거로 가치의 결론을 도출함에 있어서 다음과 같은 가치의 조정이 필요한지 여부가 고려되었는가?
가. 평가대상 유가증권의 유동성이 결여된 경우의 할인 필요성
나. 평가대상지분에 대한 관련 사업의 영업, 매각이나 청산을 결정할 수 있는 지배력을 갖는 경우 이에 대한 할증
다. 전환가능증권(CB, BW 등)이 있는 경우, 해당 증권의 전환여부를 고려하여 주식수를 산출하고 최종 주당가치를 산출`,
  },
  {
    key: 'B_Q2_11',
    text: `11. 평가자는 대상자산의 최근 2년간 거래가격, 과거 평가실적 등이 존재하고 입수가능한 경우 이를 고려하여 최종가치산출에 반영여부를 검토하였으며, 시장에서 충분한 기간 거래된 후 그 대상물건의 내용에 정통한 거래당사자간에 성립한다고 인정되는 적정가격과 평가방법으로 구한 가치가 차이가 나는 경우 반드시 가치 조정 여부를 고려하여야 하며, 가치 조정을 하지 않는 경우 가치조정을 하지 않은 사유를 문서화하고 평가의견서에 기재하였는가?`,
  },
] as const

const SECTION_B_III_FULL = [
  {
    key: 'B_Q3_1',
    text: `1. 평가의견서의 이용자가 가치평가의 기초가 된 자료, 분석, 추론 등 평가내용을 이해할 수 있도록 외부평가의견서에 충분한 정보를 제공하였는가?`,
  },
  {
    key: 'B_Q3_2',
    text: `2. 수행한 절차 등에 대한 문서화는 이루어졌으며 문서화된 산출물 및 보고서는 담당이사의 검토가 이루어졌는가?`,
  },
] as const

const SECTION_B_IV_FULL = [
  {
    key: 'B_Q4_1',
    text: `1. 평가자는 부동산에 대한 평가를 할 때 실지조사에 의하여 대상자산을 확인하였으며 다음과 같은 부적절한 평가사례를 회피하고 있는가? (다만, 신뢰할 수 있는 자료가 있는 경우에는 실지조사를 생략할 수 있음)
가. 미분양아파트를 평가함에 있어 미분양된 사실을 고려하지 아니하고 실제시가보다 높게 평가
나. 평가대상토지에 대해 공법상 제한사항이 있음에도 불구하고 공법상 제한이 없는 상태를 가정한 용도지역기준으로 비교표준지가를 그대로 적용하여 평가
다. 평가대상토지와 용도지역·이용상황 등이 유사한 표준지공시지가가 인근 지역에 소재하고 있음에도 불구하고 뚜렷한 이유없이 토지특성(용도지역, 이용상황, 주변환경 등)이 크게 차이나는 표준지를 비교표준지로 선정하여 평가
라. 평가대상토지가 북동향의 하단부 완경사, 상단부 급경사임에도 불구하고 남향으로 평가하고, 맹지임에도 현황 임도를 통하여 출입이 가능한 것으로 평가
마. 평가대상토지가 주변토지에 비하여 급경사 임야지대로 개발이행이나 용도전환 가능성이 다소 불리하여 공시지가가 낮음에도 불구하고 주변토지의 공시지가 수준으로 하루만에 평가`,
  },
  {
    key: 'B_Q4_2',
    text: `2. 부동산에 대한 평가시 선순위 채권자유무, 완성된 건물인지 여부 등 대상자산의 가치에 영향을 줄 수 있는 사유가 있는지를 확인하여 평가에 반영하였는가?`,
  },
  {
    key: 'B_Q4_3',
    text: `3. 토지의 평가는 평가대상토지와 용도지역·이용상황·지목·주변환경 등이 동일 또는 유사한 「부동산 가격공시 및 감정평가에 관한 법률」에 의하여 공시된 인근지역 또는 동일수급권안 유사지역내 표준지의 공시지가를 이용하여 공시기준일부터 평가기준일까지의 지가변동률·생산자물가상승률 및 기타사항을 종합적으로 참고하여 평가하였는가?`,
  },
  {
    key: 'B_Q4_4',
    text: `4. 건물의 평가는 가치평가접근법 중 자산접근법 또는 시장접근법의 적용을 우선 고려하였는가? 만일 자산접근법 또는 시장접근법에 의한 평가가 적정하지 않아 이익접근법에 의해 평가하는 경우 자산접근법 또는 시장접근법을 사용하였을 경우와 비교하여 이익접근법이 타당한 근거를 문서화하고 평가의견서에 기재하였는가? (다만, 임대목적의 상업용건물의 경우 이익접근법을 우선적으로 적용할 수 있음)`,
  },
  {
    key: 'B_Q4_5',
    text: `5. 건설중인 건물, 설치중인 기계장치 등을 대상으로 가치평가를 하는 경우 가치평가접근법 중 자산접근법의 적용을 우선 고려하였는가? 만일 다른 방법을 사용하는 경우 자산접근법을 사용하였을 경우와 비교하여 그 다른 가치평가접근법이 타당한 근거를 문서화하고 평가의견서에 기재하였는가?`,
  },
  {
    key: 'B_Q4_6',
    text: `6. 산림의 평가는 임지와 입목을 구분하여 평가하였는가? (다만, 임지와 입목을 일체로 한 가격의 산정이 가능한 경우에는 이를 일괄하여 평가할 수 있음)`,
  },
  {
    key: 'B_Q4_7',
    text: `7. 임지의 평가는 토지의 평가방법에 따르고 입목의 평가는 자산접근법 또는 시장접근법을 적용하여야 하며, 특히 치수림과 소경목림의 경우에는 자산접근법의 적용을 우선 고려하였는가? 만일 다른 방법을 사용하는 경우 자산접근법을 사용하였을 경우와 비교하여 그 다른 가치평가접근법이 타당한 근거를 문서화하고 평가의견서에 기재하였는가?`,
  },
  {
    key: 'B_Q4_8',
    text: `8. 평가자가 광산이나 유전광구 등 자원관련 자산을 평가하는 경우 관련 업계에서 일반적으로 통용되는 평가 및 보고기준에 따라 업무를 수행하였는가?(「유전(가스)개발사업 모범공시기준」의 '제5편 유전개발사업의 평가' 참고)`,
  },
  {
    key: 'B_Q4_9',
    text: `9. 평가자가 채무증권을 포함한 채권에 대한 평가를 할 때에는 연체발생여부, 채권 발행인(채무자)의 재무상태 등을 고려한 원리금 상환가능성에 대한 부분을 고려하였는가?`,
  },
  {
    key: 'B_Q4_10',
    text: `10. 평가자가 특허를 포함한 지적재산권에 대한 평가를 할 때에는 관련법 상 인정되는 지적재산권의 존속기간 등을 고려하였는가?(특허 및 전용실시권 등을 이익접근법으로 평가하는 경우 평가대상으로부터 미래 효익의 기대기간이 관련 법상 인정되는 특허의 존속기간을 초과하는 것은 적정하지 않음)`,
  },
] as const

// ── 공통 스타일 ──────────────────────────────────────────────────────────
const bdr: CSSProperties = { border: '1px solid #444' }
const cell: CSSProperties = { ...bdr, padding: '1.5mm 2.5mm', fontSize: '8.5pt', verticalAlign: 'top' }
const cellMid: CSSProperties = { ...cell, verticalAlign: 'middle' }
const head: CSSProperties = { ...cellMid, fontWeight: 'bold', backgroundColor: '#efefef', textAlign: 'center' }
const sigCell: CSSProperties = {
  ...cellMid,
  height: '14mm',
  textAlign: 'center',
  verticalAlign: 'bottom',
  color: '#aaa',
  fontSize: '7.5pt',
  paddingBottom: '1.5mm',
}
const pre: CSSProperties = { whiteSpace: 'pre-wrap', lineHeight: '1.6', margin: 0 }

function Chk({ checked }: { checked: boolean }) {
  return <span style={{ fontSize: '10.5pt' }}>{checked ? '☑' : '☐'}</span>
}

function Ans({ v }: { v: string }) {
  if (!v) return <span style={{ color: '#aaa' }}>—</span>
  const color = v === 'Y' ? '#dc2626' : v === 'N' ? '#059669' : '#6b7280'
  return (
    <span style={{ fontWeight: 'bold', color }}>
      {v === 'NA' ? 'N/A' : v}
    </span>
  )
}

function SevNo({ no }: { no: string }) {
  return (
    <div style={{ textAlign: 'right', fontSize: '7.5pt', color: '#555', marginBottom: '2.5mm' }}>
      조서번호 : {no}
    </div>
  )
}

function BulletRow({
  label,
  value,
}: {
  label: ReactNode
  value: ReactNode
}) {
  return (
    <div style={{ display: 'flex', gap: '4mm', marginBottom: '2mm', alignItems: 'flex-start', fontSize: '9pt' }}>
      <span style={{ fontWeight: 'bold', whiteSpace: 'nowrap', minWidth: '52mm', letterSpacing: '0.05em' }}>
        {label}
      </span>
      <span style={{ flex: 1 }}>{value}</span>
    </div>
  )
}

function SignTable({
  participants,
  manager,
  signDate,
}: {
  participants: string
  manager: string
  signDate: string
}) {
  // 참여자가 여러 명인 경우 쉼표로 구분하여 배열로 변환
  const participantList = participants
    ? participants.split(',').map(p => p.trim()).filter(p => p.length > 0)
    : []

  return (
    <table style={{ width: '100%', borderCollapse: 'collapse' }}>
      <thead>
        <tr>
          <th style={{ ...head, width: '35%' }}>성 명</th>
          <th style={{ ...head, width: '25%' }}>&nbsp;</th>
          <th style={{ ...head, width: '20%' }}>서 명</th>
          <th style={{ ...head }}>일 자</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td colSpan={4} style={{ ...head, fontSize: '8.5pt', textAlign: 'center' }}>
            1. 계약시점의 독립성 확인
          </td>
        </tr>
        {participantList.length > 0 ? (
          participantList.map((participant, idx) => (
            <tr key={`contract-start-${idx}`}>
              <td style={cellMid}>용역참여공인회계사{participantList.length > 1 ? ` (${idx + 1})` : ''}</td>
              <td style={{ ...cellMid, textAlign: 'center' }}>{participant}</td>
              <td style={sigCell}>(서명)</td>
              <td style={{ ...cellMid, textAlign: 'center' }}>{signDate || ''}</td>
            </tr>
          ))
        ) : (
          <tr>
            <td style={cellMid}>용역참여공인회계사</td>
            <td style={{ ...cellMid, textAlign: 'center' }}>&nbsp;</td>
            <td style={sigCell}>(서명)</td>
            <td style={{ ...cellMid, textAlign: 'center' }}>{signDate || ''}</td>
          </tr>
        )}
        <tr>
          <td style={cellMid}>담&nbsp;&nbsp;당&nbsp;&nbsp;이&nbsp;&nbsp;사</td>
          <td style={{ ...cellMid, textAlign: 'center' }}>{manager || ''}</td>
          <td style={sigCell}>(서명)</td>
          <td style={{ ...cellMid, textAlign: 'center' }}>{signDate || ''}</td>
        </tr>
        <tr>
          <td colSpan={4} style={{ ...head, fontSize: '8.5pt', textAlign: 'center' }}>
            2. 종료시점의 독립성 확인
          </td>
        </tr>
        {participantList.length > 0 ? (
          participantList.map((participant, idx) => (
            <tr key={`contract-end-${idx}`}>
              <td style={cellMid}>용역참여공인회계사{participantList.length > 1 ? ` (${idx + 1})` : ''}</td>
              <td style={{ ...cellMid, textAlign: 'center' }}>{participant}</td>
              <td style={sigCell}>(서명)</td>
              <td style={{ ...cellMid, textAlign: 'center' }}>&nbsp;</td>
            </tr>
          ))
        ) : (
          <tr>
            <td style={cellMid}>용역참여공인회계사</td>
            <td style={{ ...cellMid, textAlign: 'center' }}>&nbsp;</td>
            <td style={sigCell}>(서명)</td>
            <td style={{ ...cellMid, textAlign: 'center' }}>&nbsp;</td>
          </tr>
        )}
        <tr>
          <td style={cellMid}>담&nbsp;&nbsp;당&nbsp;&nbsp;이&nbsp;&nbsp;사</td>
          <td style={{ ...cellMid, textAlign: 'center' }}>{manager || ''}</td>
          <td style={sigCell}>(서명)</td>
          <td style={{ ...cellMid, textAlign: 'center' }}>&nbsp;</td>
        </tr>
      </tbody>
    </table>
  )
}

function QTable({
  questions,
  answers,
  riskOn,
}: {
  questions: readonly { key: string; text: string }[]
  answers: Record<string, string>
  riskOn: 'Y' | 'N'
}) {
  return (
    <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '2mm' }}>
      <thead>
        <tr>
          <th style={{ ...head, width: '11%' }}>구 분</th>
          <th style={{ ...head, textAlign: 'left' }}>사 례</th>
          <th style={{ ...head, width: '13%' }}>해당여부</th>
        </tr>
      </thead>
      <tbody>
        {questions.map((q) => {
          const ans = (answers[q.key] ?? '') as string
          const isRisk = ans === riskOn
          return (
            <tr key={q.key} style={{ backgroundColor: isRisk ? '#fef2f2' : undefined }}>
              <td style={{ ...cellMid, textAlign: 'center', fontSize: '8pt' }}>{q.key.replace('_', '.').replace('_', '.')}</td>
              <td style={cell}>
                <pre style={pre}>{q.text}</pre>
              </td>
              <td style={{ ...cellMid, textAlign: 'center' }}>
                <Ans v={ans} />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

const pageDivStyle: CSSProperties = {
  background: 'white',
  padding: '10mm 13mm',
  marginBottom: '6px',
  boxShadow: '0 0 6px rgba(0,0,0,0.12)',
}
const pb: CSSProperties = { pageBreakBefore: 'always' }

// ── 메인 컴포넌트 ────────────────────────────────────────────────────────
export function IndependenceReviewPreview({
  data,
  computedSections,
  requesterCompany = '',
  onClose,
}: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    document.body.style.overflow = 'hidden'
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.style.overflow = ''
    }
  }, [onClose])

  const typeList = data.serviceIsWSJ ? WSJ_TYPES : NONWSJ_TYPES

  return (
    <>
      <style>{`
        @media print {
          @page { size: A4 portrait; margin: 8mm 10mm; }
          body * { visibility: hidden !important; }
          #${PRINT_ID}, #${PRINT_ID} * { visibility: visible !important; }
          #${PRINT_ID} {
            position: static !important;
            width: 190mm !important;
            margin: 0 !important;
            padding: 0 !important;
            background: white !important;
            zoom: 0.92 !important;
          }
          #${PRINT_ID} > div {
            box-shadow: none !important;
            padding: 4mm 0 !important;
          }
        }
      `}</style>

      <div
        className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/60 p-8"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose()
        }}
      >
        <div className="w-full max-w-4xl">
          <div className="mb-3 flex items-center justify-between">
            <span className="text-lg font-semibold text-white">독립성준수검토표 미리보기</span>
            <div className="flex gap-2">
              <button
                onClick={() => window.print()}
                className="rounded bg-white px-4 py-2 text-sm font-medium text-gray-800 shadow hover:bg-gray-100"
              >
                인쇄
              </button>
              <button
                onClick={onClose}
                className="rounded bg-gray-600 px-4 py-2 text-sm font-medium text-white hover:bg-gray-500"
              >
                닫기
              </button>
            </div>
          </div>

          <div
            id={PRINT_ID}
            style={{
              fontFamily: "'Malgun Gothic', 'Noto Sans KR', Arial, sans-serif",
              fontSize: '9pt',
              lineHeight: '1.5',
              width: '210mm',
              margin: '0 auto',
            }}
          >

            {/* ════════════════════════════════════════════
                Sev1200-1  일반사항
            ════════════════════════════════════════════ */}
            <div style={pageDivStyle}>
              <SevNo no="Sev1200-1" />

              <div style={{ textAlign: 'center', marginBottom: '5mm' }}>
                <div style={{ fontSize: '12.5pt', fontWeight: 'bold', letterSpacing: '1px' }}>
                  용역업무 독립성준수검토표 및 위험평가검토표
                </div>
              </div>

              <div style={{ fontWeight: 'bold', fontSize: '10pt', marginBottom: '4mm' }}>Ⅰ. 일반사항</div>

              <BulletRow
                label="• 용 역 대 상 회 사 :"
                value={data.targetCompany || ''}
              />
              <BulletRow
                label="• 용 역 대 상 기 간 :"
                value={data.targetPeriod || ''}
              />
              <BulletRow
                label="• 용 역 의 뢰 회 사 :"
                value={requesterCompany || ''}
              />
              <div style={{ display: 'flex', gap: '4mm', marginBottom: '2mm', alignItems: 'flex-start', fontSize: '9pt' }}>
                <span style={{ fontWeight: 'bold', whiteSpace: 'nowrap', minWidth: '52mm', letterSpacing: '0.05em' }}>
                  • 용 역 의 종 류 :
                </span>
                <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                  <tbody>
                    <tr>
                      <td style={{ ...bdr, width: '14mm', textAlign: 'center', padding: '2mm', verticalAlign: 'middle' }}>
                        <Chk checked={data.serviceIsWSJ === true} />
                      </td>
                      <td style={{ ...bdr, padding: '2mm', fontSize: '8.5pt' }}>
                        구성회계사의 주관적인 판단이 반영된 업무로서 구성회계사의 판단에 따라 다른 결과물이 산출이 되는 업무(Works based on Subjective Judgement of CPAs, 이하 "WSJ"업무로 함){' '}
                        <span style={{ fontWeight: 'bold' }}>(#1)</span>
                      </td>
                    </tr>
                    <tr>
                      <td style={{ ...bdr, textAlign: 'center', padding: '2mm', verticalAlign: 'middle' }}>
                        <Chk checked={data.serviceIsWSJ === false} />
                      </td>
                      <td style={{ ...bdr, padding: '2mm', fontSize: '8.5pt' }}>
                        구성회계사의 주관적인 판단이 없고 누가 해도 동일한 결과가 산출이 되는 업무(이하 "Non-WSJ"업무로 함){' '}
                        <span style={{ fontWeight: 'bold' }}>(#2)</span>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
              <BulletRow
                label={<>• 용역의뢰회사 감사여부<br />{'  '}및 감사하는회사의 종류 :</>}
                value={
                  <span>
                    <span style={{ display: 'block' }}>
                      감사하는회사와의 관계(*1, *2)({data.requesterRelation || '　'}){' '}
                      {data.requesterIsAuditCompany === true ? data.requesterAuditType || '' : ''}
                    </span>
                    <span style={{ display: 'block' }}>
                      비감사회사{'　'}{data.requesterIsAuditCompany === false ? data.requesterAuditType || '' : ''}
                    </span>
                  </span>
                }
              />
              <BulletRow
                label={<>• 용역대상회사 감사여부<br />{'  '}및 감사하는회사의 종류 :</>}
                value={
                  <span>
                    <span style={{ display: 'block' }}>
                      감사하는회사와의 관계(*1, *2)({data.targetRelation || '　'}){' '}
                      {data.targetIsAuditCompany === true ? data.targetAuditType || '' : ''}
                    </span>
                    <span style={{ display: 'block' }}>
                      비감사회사{'　'}{data.targetIsAuditCompany === false ? data.targetAuditType || '' : ''}
                    </span>
                  </span>
                }
              />
              <BulletRow label="• 용 역 보 고 서 일 자 :" value={data.reportDate || ''} />
              <BulletRow label="• 용 역 담 당 이 사 :" value={data.manager || ''} />
              <BulletRow label="• 용역참여공인회계사 :" value={data.participants || ''} />
              <BulletRow
                label="• 이해상충(Conflict) 여부(*3) :"
                value={data.conflictOfInterest || ''}
              />
              <BulletRow label="• 공 시 여 부 :" value={data.disclosure || ''} />

              {/* *1 *2 주석 */}
              <div style={{ marginTop: '5mm', fontSize: '7.8pt', color: '#333', lineHeight: '1.6', borderTop: '1px solid #ccc', paddingTop: '3mm' }}>
                <p style={{ margin: '0 0 2mm 0' }}>
                  용역의뢰회사 및 용역대상회사를 직접 감사하는 경우 뿐만 아니라 용역의뢰회사 및 용역대상회사가 피감사회사의 특수관계자 범위에 해당하는 경우에도 독립성 기준을 충족하는 지 여부를 판단하여야 하며, 이를 위해 다음의 설명을 참조하시기 바랍니다.
                </p>
                <p style={{ margin: '0 0 1.5mm 0' }}>
                  (*1) 용역의뢰회사 및 용역대상회사가 피감사회사(감사하는 회사)인 경우 뿐만 아니라 용역의뢰회사 및 용역대상회사가 피감사회사의 특수관계자 범위에 해당하는 경우에 아래 [그림] 특수관계자 범위(공인회계사법, 공인회계사윤리기준)의 번호를 괄호에 기재함. 예를 들어 용역의뢰회사 및 용역대상회사가 피감사회사인 경우 (1)번, 피감사회사의 자회사(종속회사)인 경우 (2)번, 피감사회사의 피투자회사인 경우 (5)번으로 기재함.
                </p>
                <p style={{ margin: '0 0 1.5mm 0' }}>
                  (*2) 특수관계자의 범위는 아래와 같음[그림 참조]
                  <br />
                  1) 공인회계사법(피감사회사가 상장회사 및 비상장회사인 경우) : 피감사회사가 직/간접적으로 지배하는 회사
                  <br />
                  2) 공인회계사윤리기준(피감사회사가 상장회사인 경우) : 피감사회사의 모든 특수관계자
                </p>
                <p style={{ margin: 0 }}>
                  (*3) 공인회계사가 직접적으로 의뢰인과 경쟁하거나 또는 의뢰인의 주요 경쟁자와 동업 관계 또는 유사한 협약을 맺고 있는 경우 공정 강령 준수에 대한 위협이 발생할 수 있으며, 공인회계사가 이해가 서로 상충하는 의뢰인들 또는 어떤 문제나 거래와 관련하여 서로 다른 입장에서 분쟁 중에 있는 의뢰인들에게 동시에 업무를 제공하는 경우에는 공정 또는 비밀유지 강령의 준수에 대한 위협이 발생할 수 있음.(윤리기준 220.1)
                </p>
              </div>
            </div>

            {/* ════════════════════════════════════════════
                Sev1200-2  특수관계자 범위 설명 (상세)
            ════════════════════════════════════════════ */}
            <div style={{ ...pageDivStyle, ...pb }}>
              <SevNo no="Sev1200-2" />
              <div style={{ fontSize: '8.5pt', lineHeight: '1.7', color: '#222' }}>
                <p style={{ margin: '0 0 2mm 0', fontWeight: 'bold' }}>(*2) 특수관계자의 범위는 아래와 같음[그림 참조]</p>
                <p style={{ margin: '0 0 2mm 0' }}>
                  <span style={{ fontWeight: 'bold' }}>1) 공인회계사법(피감사회사가 상장회사 및 비상장회사인 경우)</span> : 피감사회사가 직/간접적으로 지배하는 회사[그림의 (2)번]
                </p>
                <p style={{ margin: '0 0 2mm 0' }}>
                  공인회계사법 제21조 제2항 : 공인회계사는 특정 회사(해당 회사가 다른 회사와 주식회사 등의 외부감사에 관한 법률 제2조 제3호에 따른 지배·종속 관계에 있어 연결재무제표를 작성하는 경우 그 다른 회사를 포함한다)의 재무제표를 감사하거나 증명하는 업무를 수행하는 계약을 체결하고 있는 기간 중에는 해당 회사에 대하여 다음 각 호의 어느 하나에 해당하는 업무를 할 수 없다. 이하 생략
                </p>
                <p style={{ margin: '0 0 3mm 0' }}>
                  <span style={{ fontWeight: 'bold' }}>2) 공인회계사윤리기준(피감사회사가 상장회사인 경우)</span> : 피감사회사의 모든 특수관계자, 특수관계자는 아래와 같음
                </p>
                <p style={{ margin: '0 0 1.5mm 0' }}>
                  ① 피감사회사에 대한 직·간접적인 지배력을 가지는 회사로서 피감사회사가 당해 회사에게{' '}
                  <span style={{ textDecoration: 'underline' }}>중요한 경우(주1)</span>[그림의 (3)번]
                </p>
                <p style={{ margin: '0 0 1.5mm 0' }}>
                  ② 피감사회사와 직접적인 재무적 이해관계를 가지는 회사로서, 당해 회사가 피감사회사에게 중요한 영향력(20~50%)을 행사할 수 있으며, 피감사회사에 대한 이해관계가 당해 회사에게{' '}
                  <span style={{ textDecoration: 'underline' }}>중요한 경우(주1)</span>[그림의 (4)번]
                </p>
                <p style={{ margin: '0 0 1.5mm 0' }}>
                  ③ 피감사회사가 직·간접적인 지배력을 가지는 회사[그림의 (2)번]
                </p>
                <p style={{ margin: '0 0 1.5mm 0' }}>
                  ④ 피감사회사 또는 위의 ③의 회사가 중요한 영향력을 행사하는 직접적인 재무적 이해관계를 가지는 회사로서, 이러한 이해관계가 피감사회사와 위의 ③의 회사에게{' '}
                  <span style={{ textDecoration: 'underline' }}>중요한 경우(주1)</span>[그림의 (5)번]
                </p>
                <p style={{ margin: '0 0 3mm 0' }}>
                  ⑤ 피감사회사와 공동의 통제하에 있는 회사(이하 "자매회사(Sister Company)")로서, 동 자매회사와 피감사회사가 이들을 지배하는 회사에게 각각 모두{' '}
                  <span style={{ textDecoration: 'underline' }}>중요한 경우(주1)</span>[그림의 (6)번]
                </p>
                <p style={{ margin: '0 0 2mm 0' }}>
                  (주1) 중요성 기준은 자산 기준과 손익 기준이 있으며, 다음 중 하나에 해당하는 자회사 또는 피투자회사는 해당 모회사 또는 투자회사에게 중요하다고 본다.
                </p>
                <p style={{ margin: '0 0 1.5mm 0' }}>
                  (1) 모회사 또는 투자회사의 연결기준 총자산금액 대비 해당 자회사 또는 피투자회사에 대한 투자금액 비율이 15%(미국 증권거래소 상장회사에 대해서는 5% 기준 적용)를 초과하는 경우
                </p>
                <p style={{ margin: '0 0 2mm 0' }}>
                  (2) 모회사 또는 투자회사의 연결기준 손익금액 대비 해당 자회사 또는 피투자회사의 손익금액 중 모회사 또는 투자회사의 지분에 상당하는 금액 비율이 15%(미국 증권거래소 상장회사에 대해서는 5% 기준 적용)를 초과하는 경우
                </p>
                <p style={{ margin: '0 0 1.5mm 0', fontWeight: 'bold' }}>1) 자산금액 산정</p>
                <p style={{ margin: '0 0 2mm 0' }}>
                  자회사에 대한 투자금액은 자회사의 총자산가액에 모회사의 지분율을 곱하여 산정하며, 피투자회사에 대한 투자금액은 투자회사의 재무제표에 계상되거나 주식에 포함되어 있는 지분법 평가액을 적용한다.
                </p>
              </div>
            </div>

            {/* ════════════════════════════════════════════
                Sev1200-3  특수관계자 그림 + WSJ 설명 도입부
            ════════════════════════════════════════════ */}
            <div style={{ ...pageDivStyle, ...pb }}>
              <SevNo no="Sev1200-3" />
              <div style={{ fontSize: '8.5pt', lineHeight: '1.7', color: '#222' }}>
                <p style={{ margin: '0 0 2mm 0' }}>
                  지분법 평가액을 알 수 없는 경우에는 해당 피투자회사의 총자산가액에 투자회사의 지분율을 곱하여 산정한다.
                </p>
                <p style={{ margin: '0 0 1.5mm 0', fontWeight: 'bold' }}>2) 손익금액 산정</p>
                <p style={{ margin: '0 0 2mm 0' }}>
                  당해 회계연도의 법인세 차감전 계속사업손익을 적용하되 비경상적인 손익이 발생하여 회사의 정상적인 영업성과를 나타내는 지표로서 적합하지 않은 경우에는 3개년 손익의 단순평균치를 적용한다.
                </p>
                <p style={{ margin: '0 0 3mm 0' }}>
                  모회사 또는 투자회사는 이익이 발생하고 자회사 또는 피투자회사는 손실이 발생하거나 또는 그 반대인 경우로서 손익부호가 서로 반대인 경우에는 해당 손익의 절대값을 적용한다.
                </p>
                <p style={{ margin: '0 0 2mm 0' }}>
                  (*3)공인회계사가 직접적으로 의뢰인과 경쟁하거나 또는 의뢰인의 주요 경쟁자와 동업 관계 또는 유사한 협약을 맺고 있는 경우 공정 강령 준수에 대한 위협이 발생할 수 있으며, 공인회계사가 이해가 서로 상충하는 의뢰인들 또는 어떤 문제나 거래와 관련하여 서로 다른 입장에서 분쟁 중에 있는 의뢰인들에게 동시에 업무를 제공하는 경우에는 공정 또는 비밀유지 강령의 준수에 대한 위협이 발생할 수 있음.(윤리기준 220.1)
                </p>
              </div>

              <div style={{ fontWeight: 'bold', textAlign: 'center', fontSize: '9pt', margin: '4mm 0 2mm' }}>
                [그림] 특수관계자 범위(공인회계사법, 공인회계사윤리기준)
              </div>
              <SpecialRelatedPartyDiagram />

              <div style={{ fontSize: '8.5pt', lineHeight: '1.7', color: '#222', marginTop: '4mm' }}>
                <p style={{ margin: 0 }}>
                  (#1) 구성회계사의 주관적인 판단이 반영된 업무로서 구성회계사의 판단에 따라 다른 결과물이 산출이 되는 업무 ( Works based on Subjective Judgement of CPAs , 이하 "WSJ"업무로 함) 다음은 그 업무의 예시입니다.
                </p>
              </div>
            </div>

            {/* ════════════════════════════════════════════
                Sev1200-4/5  업무 유형 체크표
            ════════════════════════════════════════════ */}
            {data.serviceIsWSJ !== null && (
              <div style={{ ...pageDivStyle, ...pb }}>
                <SevNo no={data.serviceIsWSJ ? 'Sev1200-4' : 'Sev1200-5'} />
                {!data.serviceIsWSJ && (
                  <div style={{ fontSize: '8.5pt', marginBottom: '3mm' }}>
                    (#2) 구성회계사의 주관적인 판단이 없고, 누가 해도 동일한 결과가 산출이 되는 업무(이하 "Non-WSJ"업무로 함) 다음은 그 업무의 예시입니다.
                  </div>
                )}
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr>
                      <th style={{ ...head, width: '18mm' }}>해당표시</th>
                      <th style={{ ...head, textAlign: 'left' }}>수행업무의 종류</th>
                    </tr>
                  </thead>
                  <tbody>
                    {typeList.map(({ key }) => {
                      const checked = data.serviceIsWSJ
                        ? data.wsjTypes.includes(key)
                        : data.nonWsjTypes.includes(key)
                      const fullLabel = data.serviceIsWSJ
                        ? WSJ_PDF_LABELS[key] ?? key
                        : NONWSJ_PDF_LABELS[key] ?? key
                      const note =
                        key === 'WSJ_기타' && data.wsjOtherNote
                          ? `(내용 : ${data.wsjOtherNote})`
                          : key === 'NWSJ_기타' && data.nonWsjOtherNote
                            ? `(내용 : ${data.nonWsjOtherNote})`
                            : ''
                      return (
                        <tr key={key} style={{ backgroundColor: checked ? '#dbeafe' : undefined }}>
                          <td style={{ ...cellMid, textAlign: 'center' }}>
                            <Chk checked={checked} />
                          </td>
                          <td style={{ ...cell, fontWeight: checked ? 'bold' : undefined }}>
                            {fullLabel}{note ? ' ' + note : ''}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {/* ════════════════════════════════════════════
                Sev1200-6  분류표
            ════════════════════════════════════════════ */}
            <div style={{ ...pageDivStyle, ...pb }}>
              <SevNo no="Sev1200-6" />
              <div style={{ fontWeight: 'bold', fontSize: '9.5pt', marginBottom: '3mm' }}>
                II. 해당하는 검토표의 분류
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '4mm' }}>
                <thead>
                  <tr>
                    <th style={{ ...head, width: '20%' }}>감사계약여부</th>
                    <th style={{ ...head, width: '18%' }}>비감사업무 종류(*1)</th>
                    <th style={{ ...head, width: '16%' }}>A – 독립성준수검토표</th>
                    <th style={{ ...head, width: '16%' }}>B – 위험평가검토표</th>
                    <th style={{ ...head, width: '15%' }}>해당표시(*2)<br /><span style={{ fontWeight: 'normal', fontSize: '7.5pt' }}>용역의뢰회사</span></th>
                    <th style={{ ...head, width: '15%' }}>해당표시(*2)<br /><span style={{ fontWeight: 'normal', fontSize: '7.5pt' }}>용역대상회사</span></th>
                  </tr>
                </thead>
                <tbody>
                  {([
                    { rel: '감사하는회사(*)', type: 'WSJ 업무',     a: true,  b: true  },
                    { rel: '감사하는회사(*)', type: 'Non-WSJ 업무', a: true,  b: false },
                    { rel: '비감사회사',      type: 'WSJ 업무',     a: false, b: true  },
                    { rel: '비감사회사',      type: 'Non-WSJ 업무', a: false, b: false },
                  ] as const).map((row) => {
                    const rowIsAudit = row.rel.startsWith('감사')
                    const rowIsWSJ = row.type === 'WSJ 업무'
                    const reqMatch =
                      (rowIsAudit ? data.requesterIsAuditCompany === true : data.requesterIsAuditCompany === false) &&
                      (rowIsWSJ ? data.serviceIsWSJ === true : data.serviceIsWSJ === false)
                    const tgtMatch =
                      (rowIsAudit ? data.targetIsAuditCompany === true : data.targetIsAuditCompany === false) &&
                      (rowIsWSJ ? data.serviceIsWSJ === true : data.serviceIsWSJ === false)
                    const anyMatch = reqMatch || tgtMatch
                    return (
                      <tr key={row.rel + row.type} style={{ backgroundColor: anyMatch ? '#dbeafe' : undefined }}>
                        <td style={cellMid}>{row.rel}</td>
                        <td style={{ ...cellMid, textAlign: 'center' }}>{row.type}</td>
                        <td style={{ ...cellMid, textAlign: 'center' }}>{row.a ? 'A – 독립성준수검토표' : 'N/A'}</td>
                        <td style={{ ...cellMid, textAlign: 'center' }}>{row.b ? 'B – 위험평가검토표' : 'N/A(*3)'}</td>
                        <td style={{ ...cellMid, textAlign: 'center', fontWeight: 'bold' }}>{reqMatch ? '○' : ''}</td>
                        <td style={{ ...cellMid, textAlign: 'center', fontWeight: 'bold' }}>{tgtMatch ? '○' : ''}</td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
              <div style={{ fontSize: '7.8pt', color: '#444', lineHeight: '1.7' }}>
                <div>(*) I. 일반사항의 감사하는회사의 범위 참조할 것</div>
                <div>*1 비감사업무 종류는 상기 Ⅰ.의 (#1) 및 (#2) 참조</div>
                <div>*2 해당표시란에 O표 하십시요.</div>
                <div>*3 Sev1200-1~5 / Sev1200-17 (용역참여자확인표, C) 만 제출</div>
                <div style={{ marginTop: '2mm' }}>
                  ☞ 용역의뢰회사와 용역대상회사가 서로 다른 경우, 회사별로 'A(독립성준수검토표), B(위험평가표) 및 C(용역참여자확인표)'를 각각 작성하여 제출하여야 함.
                </div>
              </div>

              <div style={{ marginTop: '4mm', fontWeight: 'bold', fontSize: '9.5pt', marginBottom: '2mm' }}>
                III. 독립성준수검토표 및 위험평가검토표의 작성
              </div>
              <div style={{ fontSize: '8.5pt', lineHeight: '1.7' }}>
                <div>1.　독립성준수검토표의 해당여부 란에 'Y'표시를 하는 경우가 발생하면 독립성에 문제가 있는 것이므로 적절한 조치(담당자교체, 계약해지 등)를 취하여 독립성문제를 해결하십시오.</div>
                <div>2.　해당하는 독립성준수검토표의 해당여부 란이 모두 'N' 또는 'N/A'인 경우에만 독립성에 문제가 없는 것으로 판정됩니다.</div>
                <div>3.　위험평가검토표 I.의 해당여부 란에 'Y'표시를 하는 경우 및 Ⅱ.~ Ⅳ.의 해당여부 란에 'N'표시를 하는 경우가 발생하면 위험이 있는 것이므로 적절한 조치(계약 여부 고려, 수행 절차 보완 등)를 취하여 해당 용역으로 발생할 수 있는 위험을 해소 또는 경감 하여 주시기 바랍니다.</div>
              </div>
            </div>

            {/* ════════════════════════════════════════════
                Sev1200-7~10  Section A
            ════════════════════════════════════════════ */}
            {computedSections.includes('A') && (
              <div style={{ ...pageDivStyle, ...pb }}>
                <SevNo no="Sev1200-7" />
                <div style={{ fontWeight: 'bold', fontSize: '9.5pt', marginBottom: '2mm' }}>
                  A – 독립성준수검토표(감사하는 회사에 대하여 비감사업무제공시)　(회사명 : {data.targetCompany || '　'})
                </div>
                <div style={{ fontSize: '8pt', marginBottom: '3mm', lineHeight: '1.6' }}>
                  감사하는 회사에 대하여 비감사업무(WSJ업무 및 Non-WSJ업무 모두 포함)를 제공하고자 하는 경우 아래의 독립성준수검토표를 작성합니다.<br />
                  * 근거규정 : 공인회계사법(제21조 및 제33조, 시행령 제14조 및 제15조의2), 자본시장과금융투자업에관한법률 제165조의4, 자본시장과금융투자업에관한법률시행령 제176조의5 및 제176조의6, 증권의발행및공시등에관한규정 제5-14조, 윤리기준(290)
                </div>

                <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '5mm' }}>
                  <thead>
                    <tr>
                      <th style={{ ...head, width: '12%' }}>구 분</th>
                      <th style={{ ...head, textAlign: 'left' }}>사 례</th>
                      <th style={{ ...head, width: '12%' }}>해당여부</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td style={{ ...cellMid, textAlign: 'center', fontWeight: 'bold' }} rowSpan={4}>I. 비감사업무</td>
                      <td style={cell}>
                        <pre style={pre}>{A_Q01}</pre>
                      </td>
                      <td style={{ ...cellMid, textAlign: 'center' }}>
                        <Ans v={(data.sectionA['A_Q01'] ?? '') as string} />
                      </td>
                    </tr>
                    <tr>
                      <td style={cell}><pre style={pre}>{A_Q02}</pre></td>
                      <td style={{ ...cellMid, textAlign: 'center' }}>
                        <Ans v={(data.sectionA['A_Q02'] ?? '') as string} />
                      </td>
                    </tr>
                    <tr>
                      <td style={cell}><pre style={pre}>{A_Q03}</pre></td>
                      <td style={{ ...cellMid, textAlign: 'center' }}>
                        <Ans v={(data.sectionA['A_Q03'] ?? '') as string} />
                      </td>
                    </tr>
                    <tr>
                      <td style={cell}><pre style={pre}>{A_Q04}</pre></td>
                      <td style={{ ...cellMid, textAlign: 'center' }}>
                        <Ans v={(data.sectionA['A_Q04'] ?? '') as string} />
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div style={{ fontWeight: 'bold', fontSize: '9.5pt', marginBottom: '2mm' }}>
                  Ⅱ. 용역참여자의 독립성 확인
                </div>
                <div style={{ fontSize: '8pt', color: '#444', marginBottom: '3mm', lineHeight: '1.6' }}>
                  아래 서명한 공인회계사는 상기 용역대상회사의 용역에 참여함에 있어서 공인회계사법 제21조 및 동법 시행령 제14조, 자본시장과금융투자업에관한법률 제165조의4 및 공인회계사윤리기준(290)의 규정에 의한 독립성이 유지되고 있음을 확인합니다.
                </div>
                <SignTable
                  participants={data.participants}
                  manager={data.manager}
                  signDate={data.sectionASignDate}
                />
              </div>
            )}

            {/* ════════════════════════════════════════════
                Sev1200-11~17  Section B
            ════════════════════════════════════════════ */}
            {computedSections.includes('B') && (
              <div style={{ ...pageDivStyle, ...pb }}>
                <SevNo no="Sev1200-11" />
                <div style={{ fontWeight: 'bold', fontSize: '9.5pt', marginBottom: '2mm' }}>
                  B – 위험평가검토표(감사 및 비감사회사에 대하여 WSJ 업무 제공시)　(회사명 : {data.targetCompany || '　'})
                </div>
                <div style={{ fontSize: '8pt', marginBottom: '3mm', lineHeight: '1.6' }}>
                  감사 및 비감사회사에 WSJ 업무를 제공하고자 하는 경우 아래의 위험평가검토표를 작성합니다.<br />
                  * 근거 : 금융감독원 외부평가업무 가이드라인 등
                </div>

                {/* B-I */}
                <div style={{ fontWeight: 'bold', fontSize: '9pt', marginBottom: '2mm' }}>Ⅰ. 적격성 등</div>
                <QTable questions={SECTION_B_I_FULL} answers={data.sectionB} riskOn="Y" />

                {/* B-II */}
                <div style={{ fontWeight: 'bold', fontSize: '9pt', marginTop: '4mm', marginBottom: '2mm' }}>Ⅱ. 업무수행</div>
                <QTable questions={SECTION_B_II_FULL} answers={data.sectionB} riskOn="N" />

                {/* B-III */}
                <div style={{ fontWeight: 'bold', fontSize: '9pt', marginTop: '4mm', marginBottom: '2mm' }}>Ⅲ. 보고</div>
                <QTable questions={SECTION_B_III_FULL} answers={data.sectionB} riskOn="N" />

                {/* B-IV */}
                <div style={{ fontWeight: 'bold', fontSize: '9pt', marginTop: '4mm', marginBottom: '2mm' }}>
                  Ⅳ. 기타(*) &nbsp;
                  <span style={{ fontWeight: 'normal', fontSize: '8pt' }}>(*) 평가대상자산이 기타자산인 경우 외부평가업무 가이드 라인</span>
                </div>
                <QTable questions={SECTION_B_IV_FULL} answers={data.sectionB} riskOn="N" />

                {/* B-V 서명 */}
                <div style={{ fontWeight: 'bold', fontSize: '9pt', marginTop: '6mm', marginBottom: '2mm' }}>
                  Ⅴ. 아래 서명한 공인회계사는 상기 I 내지 Ⅳ의 위험평가내용이 적절히 검토되었음을 확인합니다.
                </div>
                <SignTable
                  participants={data.participants}
                  manager={data.manager}
                  signDate={data.sectionBSignDate}
                />
              </div>
            )}

            {/* ════════════════════════════════════════════
                Sev1200-18  Section C — 비감사회사 + Non-WSJ 업무 시만 작성
            ════════════════════════════════════════════ */}
            {computedSections.includes('C') && <div style={{ ...pageDivStyle, ...pb }}>
              <SevNo no="Sev1200-18" />
              <div style={{ fontWeight: 'bold', fontSize: '9.5pt', marginBottom: '3mm' }}>
                C 용역참여자확인표 (비감사회사에 대하여 Non-WSJ 업무제공시)　(회사명 : {data.targetCompany || '　'})
              </div>
              {(() => {
                const participantList = data.participants
                  ? data.participants.split(',').map(p => p.trim()).filter(p => p.length > 0)
                  : []
                return (
                  <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                    <thead>
                      <tr>
                        <th style={{ ...head, width: '35%' }}>성 명</th>
                        <th style={{ ...head, width: '25%' }}>&nbsp;</th>
                        <th style={{ ...head, width: '20%' }}>서 명</th>
                        <th style={{ ...head }}>일 자</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td colSpan={4} style={{ ...head, textAlign: 'center', fontSize: '8.5pt' }}>
                          1. 계약시점의 참여자 확인
                        </td>
                      </tr>
                      {participantList.length > 0 ? (
                        participantList.map((participant, idx) => (
                          <tr key={`c-start-${idx}`}>
                            <td style={cellMid}>용역참여공인회계사{participantList.length > 1 ? ` (${idx + 1})` : ''}</td>
                            <td style={{ ...cellMid, textAlign: 'center' }}>{participant}</td>
                            <td style={sigCell}>(서명)</td>
                            <td style={cellMid}>&nbsp;</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td style={cellMid}>용역참여공인회계사</td>
                          <td style={{ ...cellMid, textAlign: 'center' }}>&nbsp;</td>
                          <td style={sigCell}>(서명)</td>
                          <td style={cellMid}>&nbsp;</td>
                        </tr>
                      )}
                      <tr>
                        <td style={cellMid}>담&nbsp;&nbsp;당&nbsp;&nbsp;이&nbsp;&nbsp;사</td>
                        <td style={{ ...cellMid, textAlign: 'center' }}>{data.manager || ''}</td>
                        <td style={sigCell}>(서명)</td>
                        <td style={cellMid}>&nbsp;</td>
                      </tr>
                      <tr>
                        <td colSpan={4} style={{ ...head, textAlign: 'center', fontSize: '8.5pt' }}>
                          2. 종료시점의 참여자 확인
                        </td>
                      </tr>
                      {participantList.length > 0 ? (
                        participantList.map((participant, idx) => (
                          <tr key={`c-end-${idx}`}>
                            <td style={cellMid}>용역참여공인회계사{participantList.length > 1 ? ` (${idx + 1})` : ''}</td>
                            <td style={{ ...cellMid, textAlign: 'center' }}>{participant}</td>
                            <td style={sigCell}>(서명)</td>
                            <td style={cellMid}>&nbsp;</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td style={cellMid}>용역참여공인회계사</td>
                          <td style={{ ...cellMid, textAlign: 'center' }}>&nbsp;</td>
                          <td style={sigCell}>(서명)</td>
                          <td style={cellMid}>&nbsp;</td>
                        </tr>
                      )}
                      <tr>
                        <td style={cellMid}>담&nbsp;&nbsp;당&nbsp;&nbsp;이&nbsp;&nbsp;사</td>
                        <td style={{ ...cellMid, textAlign: 'center' }}>{data.manager || ''}</td>
                        <td style={sigCell}>(서명)</td>
                        <td style={cellMid}>&nbsp;</td>
                      </tr>
                    </tbody>
                  </table>
                )
              })()}
            </div>}

          </div>
        </div>
      </div>
    </>
  )
}
