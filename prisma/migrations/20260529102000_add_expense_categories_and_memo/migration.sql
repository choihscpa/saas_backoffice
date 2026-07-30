-- AlterEnum
ALTER TYPE "ExpenseCategory" ADD VALUE 'VEHICLE_MAINTENANCE';
ALTER TYPE "ExpenseCategory" ADD VALUE 'COMMISSION';

-- AlterTable
ALTER TABLE "card_statements" ADD COLUMN "expenseMemo" TEXT;

-- AlterTable
ALTER TABLE "expense_items" ADD COLUMN "expenseMemo" TEXT;
