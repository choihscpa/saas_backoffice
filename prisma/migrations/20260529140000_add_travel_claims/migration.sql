-- CreateEnum
CREATE TYPE "TravelClaimStatus" AS ENUM ('DRAFT', 'PDF_GENERATED', 'REQUESTED', 'APPROVED', 'REJECTED', 'ERP_SENT');

-- CreateEnum
CREATE TYPE "TravelClaimItemType" AS ENUM ('TRANSPORT', 'LODGING', 'MEAL', 'DAILY_ALLOWANCE', 'TOLL', 'TAXI', 'OTHER');

-- CreateEnum
CREATE TYPE "TravelEvidenceType" AS ENUM ('RAIL_RECEIPT', 'FLIGHT_RECEIPT', 'HIPASS_STATEMENT', 'TAXI_RECEIPT', 'OTHER');

-- CreateEnum
CREATE TYPE "TravelAreaType" AS ENUM ('GAPJI', 'EULJI');

-- CreateEnum
CREATE TYPE "TravelTripScope" AS ENUM ('DOMESTIC', 'INTERNATIONAL');

-- AlterTable
ALTER TABLE "card_statements" ADD COLUMN "travelClaimItemId" TEXT;

-- CreateTable
CREATE TABLE "travel_claims" (
    "id" TEXT NOT NULL,
    "claimNo" TEXT NOT NULL,
    "applicantId" TEXT NOT NULL,
    "departmentId" INTEGER,
    "contractId" TEXT,
    "period" TEXT NOT NULL,
    "customerName" TEXT NOT NULL,
    "workDescription" TEXT NOT NULL,
    "detailDescription" TEXT,
    "evidenceSummary" TEXT,
    "accountantName" TEXT NOT NULL DEFAULT '최형섭',
    "applicantLabel" TEXT NOT NULL DEFAULT '감사 90부 최형섭 (인)',
    "contractAmount" DECIMAL(15,2),
    "contractDate" TIMESTAMP(3),
    "workStartDate" TIMESTAMP(3) NOT NULL,
    "workEndDate" TIMESTAMP(3) NOT NULL,
    "claimDate" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "destination" TEXT NOT NULL,
    "travelerNames" TEXT NOT NULL,
    "departmentLabel" TEXT NOT NULL DEFAULT '90부',
    "extraNotes" TEXT,
    "positionTitle" TEXT NOT NULL DEFAULT '담당회계사',
    "areaType" "TravelAreaType" NOT NULL DEFAULT 'GAPJI',
    "status" "TravelClaimStatus" NOT NULL DEFAULT 'DRAFT',
    "totalAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "generatedPdfKey" TEXT,
    "generatedPdfAt" TIMESTAMP(3),
    "mailSentTo" TEXT,
    "mailSentAt" TIMESTAMP(3),
    "mailMessageId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "travel_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "travel_claim_items" (
    "id" TEXT NOT NULL,
    "travelClaimId" TEXT NOT NULL,
    "itemType" "TravelClaimItemType" NOT NULL,
    "usedAt" TIMESTAMP(3),
    "description" TEXT NOT NULL,
    "actualAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "allowanceAmount" DECIMAL(15,2) NOT NULL DEFAULT 0,
    "claimAmount" DECIMAL(15,2) NOT NULL,
    "quantity" INTEGER NOT NULL DEFAULT 1,
    "memo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "travel_claim_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "travel_evidences" (
    "id" TEXT NOT NULL,
    "travelClaimId" TEXT NOT NULL,
    "travelClaimItemId" TEXT,
    "uploadedById" TEXT NOT NULL,
    "evidenceType" "TravelEvidenceType" NOT NULL,
    "fileName" TEXT NOT NULL,
    "fileKey" TEXT NOT NULL,
    "contentType" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "travel_evidences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "travel_allowance_rates" (
    "id" TEXT NOT NULL,
    "tripScope" "TravelTripScope" NOT NULL DEFAULT 'DOMESTIC',
    "rankGroup" TEXT,
    "positionTitle" TEXT NOT NULL,
    "transportLabel" TEXT NOT NULL DEFAULT '실비',
    "lodgingGapji" DECIMAL(15,2),
    "lodgingEulji" DECIMAL(15,2),
    "mealGapji" DECIMAL(15,2),
    "mealEulji" DECIMAL(15,2),
    "dailyAllowance" DECIMAL(15,2),
    "currency" TEXT NOT NULL DEFAULT 'KRW',
    "sourceRow" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "travel_allowance_rates_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "travel_claims_claimNo_key" ON "travel_claims"("claimNo");

-- CreateIndex
CREATE INDEX "travel_claims_period_status_idx" ON "travel_claims"("period", "status");

-- CreateIndex
CREATE INDEX "travel_claims_contractId_idx" ON "travel_claims"("contractId");

-- CreateIndex
CREATE INDEX "travel_claim_items_travelClaimId_idx" ON "travel_claim_items"("travelClaimId");

-- CreateIndex
CREATE INDEX "travel_evidences_travelClaimId_idx" ON "travel_evidences"("travelClaimId");

-- CreateIndex
CREATE UNIQUE INDEX "travel_allowance_rates_tripScope_positionTitle_currency_key" ON "travel_allowance_rates"("tripScope", "positionTitle", "currency");

-- CreateIndex
CREATE INDEX "card_statements_travelClaimItemId_idx" ON "card_statements"("travelClaimItemId");

-- AddForeignKey
ALTER TABLE "card_statements" ADD CONSTRAINT "card_statements_travelClaimItemId_fkey" FOREIGN KEY ("travelClaimItemId") REFERENCES "travel_claim_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "travel_claims" ADD CONSTRAINT "travel_claims_applicantId_fkey" FOREIGN KEY ("applicantId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "travel_claims" ADD CONSTRAINT "travel_claims_departmentId_fkey" FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "travel_claims" ADD CONSTRAINT "travel_claims_contractId_fkey" FOREIGN KEY ("contractId") REFERENCES "contracts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "travel_claim_items" ADD CONSTRAINT "travel_claim_items_travelClaimId_fkey" FOREIGN KEY ("travelClaimId") REFERENCES "travel_claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "travel_evidences" ADD CONSTRAINT "travel_evidences_travelClaimId_fkey" FOREIGN KEY ("travelClaimId") REFERENCES "travel_claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "travel_evidences" ADD CONSTRAINT "travel_evidences_travelClaimItemId_fkey" FOREIGN KEY ("travelClaimItemId") REFERENCES "travel_claim_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "travel_evidences" ADD CONSTRAINT "travel_evidences_uploadedById_fkey" FOREIGN KEY ("uploadedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
