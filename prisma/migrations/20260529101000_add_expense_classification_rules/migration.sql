-- CreateEnum
CREATE TYPE "RuleMatchTarget" AS ENUM ('ALL', 'MERCHANT_NAME', 'MERCHANT_CATEGORY');

-- CreateTable
CREATE TABLE "expense_classification_rules" (
    "id" TEXT NOT NULL,
    "keyword" TEXT NOT NULL,
    "target" "RuleMatchTarget" NOT NULL DEFAULT 'ALL',
    "expenseCategory" "ExpenseCategory" NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 100,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "memo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expense_classification_rules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "expense_classification_rules_isActive_priority_idx" ON "expense_classification_rules"("isActive", "priority");
