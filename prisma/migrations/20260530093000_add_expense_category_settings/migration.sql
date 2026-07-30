-- CreateTable
CREATE TABLE "expense_category_settings" (
    "id" TEXT NOT NULL,
    "code" "ExpenseCategory" NOT NULL,
    "label" TEXT NOT NULL,
    "sortOrder" INTEGER NOT NULL DEFAULT 100,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "memo" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "expense_category_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "expense_category_settings_code_key" ON "expense_category_settings"("code");

-- CreateIndex
CREATE INDEX "expense_category_settings_isActive_sortOrder_idx" ON "expense_category_settings"("isActive", "sortOrder");

-- Seed default labels for the existing enum-backed category codes.
INSERT INTO "expense_category_settings" ("id", "code", "label", "sortOrder", "isActive", "createdAt", "updatedAt")
VALUES
    (gen_random_uuid()::text, 'MEAL', '식대', 10, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'TRANSPORT', '교통비', 20, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'ENTERTAINMENT', '접대비', 30, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'SUPPLIES', '소모품비', 40, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'TRAVEL', '출장비', 50, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'WELFARE', '복리후생비', 60, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'COMMUNICATION', '통신비', 70, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'EDUCATION', '교육훈련비', 80, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'VEHICLE_MAINTENANCE', '차량유지비', 90, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'COMMISSION', '지급수수료', 100, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP),
    (gen_random_uuid()::text, 'OTHER', '기타', 999, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
ON CONFLICT ("code") DO NOTHING;
