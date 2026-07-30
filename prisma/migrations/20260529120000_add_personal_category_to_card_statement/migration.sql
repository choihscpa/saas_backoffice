-- CreateEnum
CREATE TYPE "HouseholdCategory" AS ENUM (
  'GROCERY',
  'DINING',
  'CAFE_SNACK',
  'TRANSPORT',
  'FUEL_CAR',
  'SHOPPING',
  'MEDICAL',
  'EDUCATION',
  'COMMUNICATION_SUBSCRIPTION',
  'CULTURE_LEISURE',
  'HOUSING',
  'INSURANCE_FINANCE',
  'FAMILY_EVENT_GIFT',
  'CHILDCARE',
  'OTHER'
);

-- AlterTable
ALTER TABLE "card_statements" ADD COLUMN "personalCategory" "HouseholdCategory";

-- Backfill
UPDATE "card_statements"
SET "personalCategory" = 'OTHER'
WHERE "isPersonalUse" = true
  AND "personalCategory" IS NULL;
