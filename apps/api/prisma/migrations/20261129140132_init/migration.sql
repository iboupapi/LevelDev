-- CreateEnum
CREATE TYPE "role" AS ENUM ('CANDIDATE', 'RECRUITER', 'ADMIN');

-- CreateEnum
CREATE TYPE "test_kind" AS ENUM ('PRACTICE', 'COMPANY');

-- CreateEnum
CREATE TYPE "test_status" AS ENUM ('GENERATING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "question_type" AS ENUM ('MCQ_SINGLE', 'MCQ_MULTI', 'OPEN');

-- CreateEnum
CREATE TYPE "test_level" AS ENUM ('BEGINNER', 'JUNIOR', 'MID', 'SENIOR', 'LEAD');

-- CreateEnum
CREATE TYPE "language" AS ENUM ('fr', 'en');

-- CreateEnum
CREATE TYPE "attempt_status" AS ENUM ('IN_PROGRESS', 'SUBMITTED', 'GRADING', 'GRADED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "graded_by" AS ENUM ('RULE', 'LLM');

-- CreateEnum
CREATE TYPE "llm_purpose" AS ENUM ('GENERATE', 'GRADE', 'SUMMARY');

-- CreateEnum
CREATE TYPE "technology_category" AS ENUM ('language', 'framework', 'database', 'devops', 'concept');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "role" "role" NOT NULL DEFAULT 'CANDIDATE',
    "email_verified_at" TIMESTAMPTZ,
    "locale" TEXT NOT NULL DEFAULT 'fr',
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" UUID NOT NULL,
    "owner_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "technologies" (
    "slug" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "category" "technology_category" NOT NULL,

    CONSTRAINT "technologies_pkey" PRIMARY KEY ("slug")
);

-- CreateTable
CREATE TABLE "tests" (
    "id" UUID NOT NULL,
    "kind" "test_kind" NOT NULL,
    "owner_id" UUID NOT NULL,
    "organization_id" UUID,
    "title" TEXT,
    "language" "language" NOT NULL DEFAULT 'fr',
    "level" "test_level" NOT NULL,
    "technologies" JSONB NOT NULL,
    "extra_instructions" TEXT,
    "question_count" INTEGER NOT NULL,
    "duration_minutes" INTEGER NOT NULL,
    "question_types" JSONB NOT NULL,
    "status" "test_status" NOT NULL DEFAULT 'GENERATING',
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "public_token" TEXT,
    "expires_at" TIMESTAMPTZ,
    "max_attempts_per_email" INTEGER NOT NULL DEFAULT 1,
    "shuffle_questions" BOOLEAN NOT NULL DEFAULT true,
    "show_result_to_candidate" BOOLEAN NOT NULL DEFAULT false,
    "generation_meta" JSONB,
    "source_attempt_id" UUID,
    "archived_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "tests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "test_questions" (
    "id" UUID NOT NULL,
    "test_id" UUID NOT NULL,
    "position" INTEGER NOT NULL,
    "type" "question_type" NOT NULL,
    "techno_slug" TEXT NOT NULL,
    "difficulty" INTEGER NOT NULL,
    "prompt" TEXT NOT NULL,
    "code_snippet" TEXT,
    "code_language" TEXT,
    "options" JSONB,
    "correct_option_ids" JSONB,
    "rubric" JSONB,
    "reference_answer" TEXT,
    "explanation" TEXT,
    "points" INTEGER NOT NULL DEFAULT 10,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "test_questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attempts" (
    "id" UUID NOT NULL,
    "test_id" UUID NOT NULL,
    "user_id" UUID,
    "candidate_name" TEXT NOT NULL,
    "candidate_email" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "status" "attempt_status" NOT NULL DEFAULT 'IN_PROGRESS',
    "order_seed" INTEGER NOT NULL,
    "started_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deadline_at" TIMESTAMPTZ NOT NULL,
    "submitted_at" TIMESTAMPTZ,
    "score_percent" DOUBLE PRECISION,
    "score_breakdown" JSONB,
    "ai_summary" TEXT,
    "study_plan" JSONB,
    "weak_topics" JSONB,
    "focus_loss_count" INTEGER NOT NULL DEFAULT 0,
    "ip_hash" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answers" (
    "id" UUID NOT NULL,
    "attempt_id" UUID NOT NULL,
    "question_id" UUID NOT NULL,
    "selected_option_ids" JSONB,
    "text_answer" TEXT,
    "score_ratio" DOUBLE PRECISION,
    "feedback" TEXT,
    "graded_by" "graded_by",
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ NOT NULL,

    CONSTRAINT "answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "llm_calls" (
    "id" UUID NOT NULL,
    "purpose" "llm_purpose" NOT NULL,
    "model" TEXT NOT NULL,
    "input_tokens" INTEGER NOT NULL,
    "output_tokens" INTEGER NOT NULL,
    "latency_ms" INTEGER NOT NULL,
    "status" TEXT NOT NULL,
    "test_id" UUID,
    "attempt_id" UUID,
    "error_message" TEXT,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "llm_calls_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ NOT NULL,
    "revoked_at" TIMESTAMPTZ,
    "created_at" TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_owner_id_key" ON "organizations"("owner_id");

-- CreateIndex
CREATE UNIQUE INDEX "tests_public_token_key" ON "tests"("public_token");

-- CreateIndex
CREATE INDEX "tests_owner_id_created_at_idx" ON "tests"("owner_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "test_questions_test_id_position_idx" ON "test_questions"("test_id", "position");

-- CreateIndex
CREATE UNIQUE INDEX "attempts_token_hash_key" ON "attempts"("token_hash");

-- CreateIndex
CREATE INDEX "attempts_test_id_status_idx" ON "attempts"("test_id", "status");

-- CreateIndex
CREATE INDEX "attempts_candidate_email_test_id_idx" ON "attempts"("candidate_email", "test_id");

-- CreateIndex
CREATE UNIQUE INDEX "answers_attempt_id_question_id_key" ON "answers"("attempt_id", "question_id");

-- CreateIndex
CREATE INDEX "llm_calls_test_id_idx" ON "llm_calls"("test_id");

-- CreateIndex
CREATE INDEX "llm_calls_attempt_id_idx" ON "llm_calls"("attempt_id");

-- CreateIndex
CREATE INDEX "llm_calls_created_at_idx" ON "llm_calls"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_user_id_idx" ON "refresh_tokens"("user_id");

-- AddForeignKey
ALTER TABLE "organizations" ADD CONSTRAINT "organizations_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tests" ADD CONSTRAINT "tests_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tests" ADD CONSTRAINT "tests_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "test_questions" ADD CONSTRAINT "test_questions_test_id_fkey" FOREIGN KEY ("test_id") REFERENCES "tests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_test_id_fkey" FOREIGN KEY ("test_id") REFERENCES "tests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attempts" ADD CONSTRAINT "attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "test_questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
