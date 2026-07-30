ALTER TABLE "card_statements" ADD COLUMN "merchantBizNo" TEXT;

UPDATE "card_statements"
SET "merchantBizNo" = substring("memo" from '가맹점사업자번호: ([0-9-]+)')
WHERE "merchantBizNo" IS NULL
  AND "memo" LIKE '%가맹점사업자번호:%';
