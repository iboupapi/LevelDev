-- AlterTable
ALTER TABLE "llm_calls" ADD COLUMN     "cost_usd" DOUBLE PRECISION,
ADD COLUMN     "prompt_version" TEXT;
