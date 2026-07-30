/*
  Warnings:

  - You are about to drop the column `emailVerificationExpiry` on the `users` table. All the data in the column will be lost.
  - You are about to drop the column `emailVerificationPending` on the `users` table. All the data in the column will be lost.
  - You are about to drop the column `emailVerificationToken` on the `users` table. All the data in the column will be lost.
  - You are about to drop the column `verifiedEmail` on the `users` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "users" DROP COLUMN "emailVerificationExpiry",
DROP COLUMN "emailVerificationPending",
DROP COLUMN "emailVerificationToken",
DROP COLUMN "verifiedEmail",
ADD COLUMN     "smtpEmail" TEXT,
ADD COLUMN     "smtpHost" TEXT DEFAULT 'smtp.gmail.com',
ADD COLUMN     "smtpPassword" TEXT,
ADD COLUMN     "smtpPort" INTEGER DEFAULT 587;
