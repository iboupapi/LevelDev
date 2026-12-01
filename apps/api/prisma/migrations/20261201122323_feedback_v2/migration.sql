-- CreateEnum
CREATE TYPE "feedback_status" AS ENUM ('NEW', 'READ', 'DONE');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "feedback_category" ADD VALUE 'CONTENT';
ALTER TYPE "feedback_category" ADD VALUE 'OTHER';

-- DropForeignKey
ALTER TABLE "feedbacks" DROP CONSTRAINT "feedbacks_user_id_fkey";

-- AlterTable
ALTER TABLE "feedbacks" ADD COLUMN     "rating" INTEGER,
ADD COLUMN     "route" TEXT,
ADD COLUMN     "status" "feedback_status" NOT NULL DEFAULT 'NEW',
ADD COLUMN     "user_agent" TEXT,
ALTER COLUMN "user_id" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "feedbacks_status_idx" ON "feedbacks"("status");

-- AddForeignKey
ALTER TABLE "feedbacks" ADD CONSTRAINT "feedbacks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
