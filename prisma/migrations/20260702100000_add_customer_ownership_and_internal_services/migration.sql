CREATE TYPE "CustomerOwnershipType" AS ENUM ('OWN', 'OTHER_ACCOUNTANT');
CREATE TYPE "InternalServiceStatus" AS ENUM ('IN_PROGRESS', 'BILLED', 'SETTLED', 'CANCELLED');

ALTER TABLE "customers"
ADD COLUMN "ownershipType" "CustomerOwnershipType" NOT NULL DEFAULT 'OWN',
ADD COLUMN "externalAccountantName" TEXT;

ALTER TABLE "customers" ALTER COLUMN "bizRegNo" DROP NOT NULL;
ALTER TABLE "customers" ALTER COLUMN "representative" DROP NOT NULL;
ALTER TABLE "customers" ALTER COLUMN "contactName" DROP NOT NULL;
ALTER TABLE "customers" ALTER COLUMN "contactEmail" DROP NOT NULL;
ALTER TABLE "customers" ALTER COLUMN "contactPhone" DROP NOT NULL;

CREATE TABLE "internal_services" (
  "id" TEXT NOT NULL,
  "customerId" TEXT,
  "requestingCompanyName" TEXT NOT NULL,
  "targetCompanyName" TEXT NOT NULL,
  "serviceName" TEXT,
  "externalAccountantName" TEXT,
  "serviceStartDate" TIMESTAMP(3) NOT NULL,
  "serviceEndDate" TIMESTAMP(3) NOT NULL,
  "settlementAmount" DECIMAL(15,2) NOT NULL,
  "status" "InternalServiceStatus" NOT NULL DEFAULT 'IN_PROGRESS',
  "memo" TEXT,
  "createdById" TEXT NOT NULL,
  "departmentId" INTEGER,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "internal_services_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "internal_services_customerId_idx" ON "internal_services"("customerId");
CREATE INDEX "internal_services_serviceStartDate_serviceEndDate_idx" ON "internal_services"("serviceStartDate", "serviceEndDate");
CREATE INDEX "internal_services_status_idx" ON "internal_services"("status");

ALTER TABLE "internal_services"
ADD CONSTRAINT "internal_services_customerId_fkey"
FOREIGN KEY ("customerId") REFERENCES "customers"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "internal_services"
ADD CONSTRAINT "internal_services_createdById_fkey"
FOREIGN KEY ("createdById") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "internal_services"
ADD CONSTRAINT "internal_services_departmentId_fkey"
FOREIGN KEY ("departmentId") REFERENCES "departments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
