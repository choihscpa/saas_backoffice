/*
  Warnings:

  - You are about to drop the column `content` on the `contract_templates` table. All the data in the column will be lost.
  - Added the required column `filePath` to the `contract_templates` table without a default value. This is not possible if the table is not empty.
  - Added the required column `type` to the `contract_templates` table without a default value. This is not possible if the table is not empty.
  - Added the required column `variables` to the `contract_templates` table without a default value. This is not possible if the table is not empty.

*/
-- CreateEnum
CREATE TYPE "ContractType" AS ENUM ('BOOKKEEPING', 'TAX_ADJUSTMENT', 'SERVICE', 'EXTERNAL_AUDIT');

-- AlterTable
ALTER TABLE "contract_templates" DROP COLUMN "content",
ADD COLUMN     "filePath" TEXT NOT NULL,
ADD COLUMN     "type" "ContractType" NOT NULL,
ADD COLUMN     "variables" JSONB NOT NULL;

-- AlterTable
ALTER TABLE "contracts" ADD COLUMN     "contractType" "ContractType" NOT NULL DEFAULT 'SERVICE',
ADD COLUMN     "templateData" JSONB;
