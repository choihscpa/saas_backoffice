ALTER TABLE "contracts"
ADD COLUMN "isInternalSettlementTarget" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "settlementCustomerName" TEXT,
ADD COLUMN "settlementAccountantName" TEXT,
ADD COLUMN "settlementCompanyContactName" TEXT,
ADD COLUMN "settlementCompanyContactEmail" TEXT,
ADD COLUMN "settlementServiceName" TEXT,
ADD COLUMN "settlementMemo" TEXT;

CREATE INDEX "contracts_isInternalSettlementTarget_idx" ON "contracts"("isInternalSettlementTarget");
