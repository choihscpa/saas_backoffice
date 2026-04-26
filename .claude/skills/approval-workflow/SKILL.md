---
name: approval-workflow
description: 결재(승인) 워크플로 구현. 금액 구간별 결재선 자동 설정, 단계별 승인·반려 처리, 이메일·슬랙 알림, 24시간 미응답 자동 리마인더, 반려 시 원래 상태로 복귀까지 표준 패턴으로 구현한다. 계약 승인, 경비 승인, 내부정산 승인 등 결재가 필요한 모든 모듈에 사용.
---

# 결재 워크플로 구현 스킬

이 프로젝트의 모든 결재 흐름은 동일한 패턴을 따른다. 모듈마다 새로 짜지 말고 이 스킬로 통일한다.

## 결재선 데이터 모델

각 결재 대상 엔티티(Contract, ExpenseVoucher 등)는 다음 관계를 갖는다.

```prisma
model <Entity>Approval {
  id          String         @id @default(cuid())
  <entity>Id  String
  <entity>    <Entity>       @relation(fields: [<entity>Id], references: [id], onDelete: Cascade)
  approverId  String
  approver    User           @relation(fields: [approverId], references: [id])
  step        Int            // 1, 2, 3...
  status      ApprovalStatus @default(PENDING)
  comment     String?
  decidedAt   DateTime?
  remindedAt  DateTime?
  createdAt   DateTime       @default(now())
}

enum ApprovalStatus {
  PENDING
  APPROVED
  REJECTED
}
```

## 결재 규칙 (Approval Rules)

금액 구간별 결재선은 시스템 설정으로 관리한다.

```ts
// lib/approval-rules.ts
type ApprovalRule = {
  module: 'contract' | 'expense' | 'settlement'
  minAmount: number
  maxAmount: number | null
  approverRoles: string[]   // ['MANAGER', 'ADMIN'] = 팀장 → 임원
}

const CONTRACT_RULES: ApprovalRule[] = [
  { module: 'contract', minAmount: 0, maxAmount: 10_000_000, approverRoles: ['MANAGER'] },
  { module: 'contract', minAmount: 10_000_000, maxAmount: 50_000_000, approverRoles: ['MANAGER', 'ADMIN'] },
  { module: 'contract', minAmount: 50_000_000, maxAmount: null, approverRoles: ['MANAGER', 'ADMIN', 'CEO'] },
]
```

## 표준 흐름

### 1. 결재 요청 생성 (Submit)

```ts
// 사용자가 "제출" 버튼 클릭
async function submitForApproval(entityId: string, amount: number) {
  return db.$transaction(async (tx) => {
    // 1. 금액 기반 결재선 조회
    const rule = findRule('contract', amount)

    // 2. 각 단계별 결재자 결정 (부서장 → 본부장 → 대표)
    const approvers = await resolveApprovers(rule.approverRoles, departmentId)

    // 3. Approval 레코드 생성
    await tx.contractApproval.createMany({
      data: approvers.map((u, idx) => ({
        contractId: entityId,
        approverId: u.id,
        step: idx + 1,
        status: 'PENDING',
      })),
    })

    // 4. 엔티티 상태 변경
    await tx.contract.update({
      where: { id: entityId },
      data: { status: 'PENDING_APPROVAL' },
    })

    // 5. 첫 결재자에게 알림
    await sendApprovalNotification(approvers[0].id, entityId)
  })
}
```

### 2. 결재 처리 (Approve / Reject)

```ts
async function processApproval(approvalId: string, userId: string, action: 'APPROVE' | 'REJECT', comment?: string) {
  return db.$transaction(async (tx) => {
    // 1. 본인이 결재자인지 확인 (보안 필수)
    const approval = await tx.contractApproval.findFirst({
      where: { id: approvalId, approverId: userId, status: 'PENDING' },
    })
    if (!approval) throw new Error('결재 권한이 없거나 이미 처리된 건입니다')

    // 2. 이전 단계 모두 APPROVED인지 확인
    const earlier = await tx.contractApproval.findMany({
      where: { contractId: approval.contractId, step: { lt: approval.step } },
    })
    if (earlier.some((a) => a.status !== 'APPROVED')) {
      throw new Error('이전 단계 결재가 완료되지 않았습니다')
    }

    // 3. 현재 단계 처리
    await tx.contractApproval.update({
      where: { id: approvalId },
      data: {
        status: action === 'APPROVE' ? 'APPROVED' : 'REJECTED',
        comment,
        decidedAt: new Date(),
      },
    })

    if (action === 'REJECT') {
      // 4-A. 반려: 엔티티를 DRAFT로 복귀 + 신청자 알림
      await tx.contract.update({
        where: { id: approval.contractId },
        data: { status: 'DRAFT' },
      })
      await sendRejectNotification(approval.contractId, comment)
      return
    }

    // 4-B. 승인: 다음 단계 결재자 알림 또는 최종 완료
    const next = await tx.contractApproval.findFirst({
      where: { contractId: approval.contractId, step: approval.step + 1 },
    })

    if (next) {
      await sendApprovalNotification(next.approverId, approval.contractId)
    } else {
      // 마지막 단계 — 엔티티 최종 승인 처리
      await tx.contract.update({
        where: { id: approval.contractId },
        data: { status: 'APPROVED' },
      })
      await onFinalApproved(approval.contractId)   // 다음 단계 트리거 (예: 날인 요청)
    }
  })
}
```

### 3. 자동 리마인더 (24시간 미응답)

크론 잡 또는 Vercel Cron으로 매시간 실행:

```ts
// app/api/cron/approval-reminder/route.ts
export async function GET(req: NextRequest) {
  // 인증 — Vercel Cron Secret 또는 수동 호출 시 ADMIN
  if (!isAuthorizedCron(req)) return new Response('Forbidden', { status: 403 })

  const oneDayAgo = subHours(new Date(), 24)

  const stale = await db.contractApproval.findMany({
    where: {
      status: 'PENDING',
      createdAt: { lt: oneDayAgo },
      OR: [
        { remindedAt: null },
        { remindedAt: { lt: oneDayAgo } },
      ],
    },
  })

  for (const a of stale) {
    await sendReminder(a.approverId, a.contractId)
    await db.contractApproval.update({
      where: { id: a.id },
      data: { remindedAt: new Date() },
    })
  }

  return NextResponse.json({ count: stale.length })
}
```

## 알림 함수 — `lib/notifications/approval.ts`

```ts
export async function sendApprovalNotification(userId: string, entityId: string, type: 'request' | 'reminder' = 'request') {
  const user = await db.user.findUnique({ where: { id: userId } })
  const entity = await db.contract.findUnique({ /* ... */ })

  // 1. 인앱 알림
  await db.notification.create({
    data: {
      userId,
      type: 'CONTRACT_APPROVAL',
      title: type === 'request' ? '결재 요청' : '결재 리마인더 (24시간 경과)',
      message: `${entity.contractNo} - ${formatCurrency(entity.amount)}`,
      channel: 'IN_APP',
    },
  })

  // 2. 이메일
  await sendMail({
    to: user.email,
    subject: '[결재요청] ' + entity.contractNo,
    html: approvalRequestHtml({
      recipientName: user.name,
      requestType: '계약',
      requestNo: entity.contractNo,
      requestorName: '...',
      amount: formatCurrency(entity.amount),
      link: `${process.env.NEXT_PUBLIC_APP_URL}/ctc/contract-approval/${entityId}`,
    }),
  })
}
```

## UI 패턴

### 결재 대기 목록 페이지
- 본인이 결재자로 지정된 PENDING 건만 조회
- 신규 알림 배지

### 결재 처리 화면
- 엔티티 전체 정보 표시
- 결재선 진행 상태 (Stepper UI)
- 승인/반려 버튼 + 코멘트 필수 입력 (반려 시)

## 주의사항

- 결재선 변경은 진행 중인 건에 영향 없게 — 새 건부터 적용
- 결재자가 휴가·퇴사 등으로 부재 시 위임 기능 (Phase 2 이후)
- 동일 단계 다중 결재자 (병렬 결재) 필요하면 추가 설계
- 모든 결재 변경은 `auditLog` 필수 기록
