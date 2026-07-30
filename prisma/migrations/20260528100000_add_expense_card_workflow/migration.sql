CREATE TYPE "ExpenseMonthlyTaskStatus" AS ENUM ('PENDING', 'COLLECTING', 'CLASSIFYING', 'VOUCHER_DRAFTED', 'ERP_INPUT', 'EVIDENCE_READY', 'REQUESTED', 'COMPLETED');
CREATE TYPE "CardCompany" AS ENUM ('SHINHAN', 'HYUNDAI', 'BC');
CREATE TYPE "CardOwnerType" AS ENUM ('CORPORATE', 'PERSONAL');
CREATE TYPE "ExpenseCategory" AS ENUM ('MEAL', 'TRANSPORT', 'ENTERTAINMENT', 'SUPPLIES', 'TRAVEL', 'WELFARE', 'COMMUNICATION', 'EDUCATION', 'OTHER');
CREATE TYPE "CardStatementStatus" AS ENUM ('UNCLASSIFIED', 'CLASSIFIED', 'PERSONAL_EXCLUDED', 'VOUCHERED');

CREATE TABLE "expense_monthly_tasks" (
    "id" TEXT NOT NULL,
    "period" TEXT NOT NULL,
    "status" "ExpenseMonthlyTaskStatus" NOT NULL DEFAULT 'PENDING',
    "memo" TEXT,
    "requestedTo" TEXT,
    "requestedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "expense_monthly_tasks_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "expense_import_batches" (
    "id" TEXT NOT NULL,
    "monthlyTaskId" TEXT,
    "period" TEXT NOT NULL,
    "cardCompany" "CardCompany" NOT NULL,
    "cardOwnerType" "CardOwnerType" NOT NULL,
    "sourceFileName" TEXT,
    "importedById" TEXT NOT NULL,
    "rowCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "expense_import_batches_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "card_statements" (
    "id" TEXT NOT NULL,
    "importBatchId" TEXT,
    "userId" TEXT NOT NULL,
    "cardCompany" "CardCompany" NOT NULL,
    "cardOwnerType" "CardOwnerType" NOT NULL,
    "cardLast4" TEXT,
    "approvalNo" TEXT,
    "usedAt" TIMESTAMP(3) NOT NULL,
    "merchantName" TEXT NOT NULL,
    "amount" DECIMAL(15,2) NOT NULL,
    "supplyAmount" DECIMAL(15,2),
    "taxAmount" DECIMAL(15,2),
    "isPersonalUse" BOOLEAN NOT NULL DEFAULT false,
    "expenseCategory" "ExpenseCategory",
    "status" "CardStatementStatus" NOT NULL DEFAULT 'UNCLASSIFIED',
    "period" TEXT NOT NULL,
    "expenseItemId" TEXT,
    "memo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "card_statements_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "expense_vouchers" ADD COLUMN "monthlyTaskId" TEXT;
ALTER TABLE "expense_vouchers" ADD COLUMN "title" TEXT NOT NULL DEFAULT '';
ALTER TABLE "expense_vouchers" ADD COLUMN "reason" TEXT;
ALTER TABLE "expense_vouchers" ADD COLUMN "creditAccount" TEXT;
ALTER TABLE "expense_vouchers" ADD COLUMN "debitAccountCode" TEXT;
ALTER TABLE "expense_vouchers" ADD COLUMN "subAccountCode" TEXT;
ALTER TABLE "expense_vouchers" ADD COLUMN "vendorCode" TEXT;

ALTER TABLE "expense_items" ADD COLUMN "groupLabel" TEXT;
ALTER TABLE "expense_items" ADD COLUMN "expenseCategory" "ExpenseCategory";
ALTER TABLE "expense_items" ADD COLUMN "quantity" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "expense_items" ADD COLUMN "unit" TEXT NOT NULL DEFAULT '건';
ALTER TABLE "expense_items" ADD COLUMN "unitPrice" DECIMAL(15,2);
ALTER TABLE "expense_items" ADD COLUMN "supplyAmount" DECIMAL(15,2);
ALTER TABLE "expense_items" ADD COLUMN "taxAmount" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "expense_items" ADD COLUMN "adjustAmount" DECIMAL(15,2) NOT NULL DEFAULT 0;
ALTER TABLE "expense_items" ADD COLUMN "vehicleExpenseType" TEXT;
ALTER TABLE "expense_items" ADD COLUMN "isPersonalUse" BOOLEAN NOT NULL DEFAULT false;

CREATE UNIQUE INDEX "expense_monthly_tasks_period_key" ON "expense_monthly_tasks"("period");
CREATE INDEX "expense_import_batches_period_cardCompany_cardOwnerType_idx" ON "expense_import_batches"("period", "cardCompany", "cardOwnerType");
CREATE INDEX "card_statements_period_status_idx" ON "card_statements"("period", "status");
CREATE INDEX "card_statements_cardCompany_cardOwnerType_idx" ON "card_statements"("cardCompany", "cardOwnerType");
CREATE INDEX "card_statements_approvalNo_idx" ON "card_statements"("approvalNo");
CREATE INDEX "expense_vouchers_period_status_idx" ON "expense_vouchers"("period", "status");

ALTER TABLE "expense_import_batches" ADD CONSTRAINT "expense_import_batches_monthlyTaskId_fkey" FOREIGN KEY ("monthlyTaskId") REFERENCES "expense_monthly_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "expense_import_batches" ADD CONSTRAINT "expense_import_batches_importedById_fkey" FOREIGN KEY ("importedById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "card_statements" ADD CONSTRAINT "card_statements_importBatchId_fkey" FOREIGN KEY ("importBatchId") REFERENCES "expense_import_batches"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "card_statements" ADD CONSTRAINT "card_statements_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "card_statements" ADD CONSTRAINT "card_statements_expenseItemId_fkey" FOREIGN KEY ("expenseItemId") REFERENCES "expense_items"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "expense_vouchers" ADD CONSTRAINT "expense_vouchers_monthlyTaskId_fkey" FOREIGN KEY ("monthlyTaskId") REFERENCES "expense_monthly_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;
