-- 제안서 게시판 제거
ALTER TABLE "contracts" DROP CONSTRAINT IF EXISTS "contracts_proposalId_fkey";
ALTER TABLE "proposal_items" DROP CONSTRAINT IF EXISTS "proposal_items_proposalId_fkey";
ALTER TABLE "proposal_items" DROP CONSTRAINT IF EXISTS "proposal_items_productId_fkey";
ALTER TABLE "proposals" DROP CONSTRAINT IF EXISTS "proposals_customerId_fkey";
ALTER TABLE "proposals" DROP CONSTRAINT IF EXISTS "proposals_createdById_fkey";

DROP TABLE IF EXISTS "proposal_items";
DROP TABLE IF EXISTS "proposals";

ALTER TABLE "contracts" DROP COLUMN IF EXISTS "proposalId";

DROP TYPE IF EXISTS "ProposalStatus";
DROP TYPE IF EXISTS "ConfirmMethod";

-- 회계기간 기준정보
CREATE TYPE "FiscalPeriodStatus" AS ENUM ('OPEN', 'CLOSED');

CREATE TABLE "fiscal_periods" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "endDate" TIMESTAMP(3) NOT NULL,
    "status" "FiscalPeriodStatus" NOT NULL DEFAULT 'OPEN',
    "isDefault" BOOLEAN NOT NULL DEFAULT false,
    "memo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "fiscal_periods_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "fiscal_periods_code_key" ON "fiscal_periods"("code");
CREATE INDEX "fiscal_periods_startDate_endDate_idx" ON "fiscal_periods"("startDate", "endDate");

ALTER TABLE "contracts" ADD COLUMN "fiscalPeriodId" TEXT;
ALTER TABLE "billing_schedules" ADD COLUMN "fiscalPeriodId" TEXT;

CREATE INDEX "contracts_fiscalPeriodId_idx" ON "contracts"("fiscalPeriodId");
CREATE INDEX "contracts_startDate_endDate_idx" ON "contracts"("startDate", "endDate");
CREATE INDEX "billing_schedules_fiscalPeriodId_idx" ON "billing_schedules"("fiscalPeriodId");
CREATE INDEX "billing_schedules_billingDate_idx" ON "billing_schedules"("billingDate");

ALTER TABLE "contracts" ADD CONSTRAINT "contracts_fiscalPeriodId_fkey" FOREIGN KEY ("fiscalPeriodId") REFERENCES "fiscal_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "billing_schedules" ADD CONSTRAINT "billing_schedules_fiscalPeriodId_fkey" FOREIGN KEY ("fiscalPeriodId") REFERENCES "fiscal_periods"("id") ON DELETE SET NULL ON UPDATE CASCADE;
