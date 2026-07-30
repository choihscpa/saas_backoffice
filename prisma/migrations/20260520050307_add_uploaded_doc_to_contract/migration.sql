-- AlterTable
ALTER TABLE "contracts" ADD COLUMN     "uploadedDocAt" TIMESTAMP(3),
ADD COLUMN     "uploadedDocName" TEXT,
ADD COLUMN     "uploadedDocUrl" TEXT;
