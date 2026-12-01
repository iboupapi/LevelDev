-- AlterTable
ALTER TABLE "attempts" ADD COLUMN     "xp_detail" JSONB;

-- AlterTable
ALTER TABLE "tests" ADD COLUMN     "trial_rank" INTEGER;

-- CreateTable
CREATE TABLE "rank_trial_passes" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "rank" INTEGER NOT NULL,
    "attempt_id" UUID NOT NULL,
    "passed_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "rank_trial_passes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "rank_trial_passes_attempt_id_key" ON "rank_trial_passes"("attempt_id");

-- CreateIndex
CREATE UNIQUE INDEX "rank_trial_passes_user_id_rank_key" ON "rank_trial_passes"("user_id", "rank");

-- AddForeignKey
ALTER TABLE "rank_trial_passes" ADD CONSTRAINT "rank_trial_passes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "rank_trial_passes" ADD CONSTRAINT "rank_trial_passes_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
