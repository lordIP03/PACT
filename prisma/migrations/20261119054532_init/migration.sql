-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('running');

-- CreateEnum
CREATE TYPE "CommitmentStatus" AS ENUM ('pending', 'locked', 'cancelled', 'failed', 'successful', 'settled');

-- CreateEnum
CREATE TYPE "ActivityStatus" AS ENUM ('scheduled', 'in_progress', 'completed', 'successful', 'failed', 'cancelled', 'interrupted', 'under_review', 'approved', 'rejected');

-- CreateEnum
CREATE TYPE "LedgerEntryType" AS ENUM ('demo_topup', 'commitment_lock', 'commitment_return', 'commitment_forfeiture', 'cancellation_release');

-- CreateEnum
CREATE TYPE "ReviewDecision" AS ENUM ('approved', 'rejected');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "supabase_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "is_admin" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallets" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "wallet_ledger_entries" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "commitment_id" TEXT,
    "entry_type" "LedgerEntryType" NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "description" TEXT NOT NULL,
    "reference_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "wallet_ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "commitments" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "activity_type" "ActivityType" NOT NULL DEFAULT 'running',
    "scheduled_start_at" TIMESTAMP(3) NOT NULL,
    "timezone" TEXT NOT NULL,
    "planned_duration_seconds" INTEGER NOT NULL,
    "stake_amount_paise" INTEGER NOT NULL,
    "cancellation_deadline_at" TIMESTAMP(3) NOT NULL,
    "latest_start_at" TIMESTAMP(3) NOT NULL,
    "status" "CommitmentStatus" NOT NULL DEFAULT 'pending',
    "rules_accepted_at" TIMESTAMP(3),
    "settled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commitments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activity_sessions" (
    "id" TEXT NOT NULL,
    "commitment_id" TEXT NOT NULL,
    "started_at" TIMESTAMP(3),
    "finished_at" TIMESTAMP(3),
    "elapsed_duration_seconds" INTEGER,
    "distance_meters" DOUBLE PRECISION,
    "average_speed_ms" DOUBLE PRECISION,
    "status" "ActivityStatus" NOT NULL DEFAULT 'scheduled',
    "tracking_stopped_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "activity_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "gps_points" (
    "id" TEXT NOT NULL,
    "activity_session_id" TEXT NOT NULL,
    "sequence_number" INTEGER NOT NULL,
    "latitude" DOUBLE PRECISION NOT NULL,
    "longitude" DOUBLE PRECISION NOT NULL,
    "recorded_at" TIMESTAMP(3) NOT NULL,
    "accuracy_meters" DOUBLE PRECISION,
    "speed_ms" DOUBLE PRECISION,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "gps_points_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "charity_allocations" (
    "id" TEXT NOT NULL,
    "commitment_id" TEXT NOT NULL,
    "amount_paise" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'allocated',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settled_at" TIMESTAMP(3),

    CONSTRAINT "charity_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "technical_issue_reports" (
    "id" TEXT NOT NULL,
    "activity_session_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "reported_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reason" TEXT NOT NULL,
    "evidence_json" JSONB,
    "review_status" TEXT NOT NULL DEFAULT 'pending',

    CONSTRAINT "technical_issue_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_reviews" (
    "id" TEXT NOT NULL,
    "technical_issue_report_id" TEXT NOT NULL,
    "admin_id" TEXT NOT NULL,
    "decision" "ReviewDecision" NOT NULL,
    "decision_reason" TEXT NOT NULL,
    "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_supabase_id_key" ON "users"("supabase_id");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "wallets_user_id_key" ON "wallets"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "wallet_ledger_entries_reference_id_key" ON "wallet_ledger_entries"("reference_id");

-- CreateIndex
CREATE INDEX "wallet_ledger_entries_user_id_idx" ON "wallet_ledger_entries"("user_id");

-- CreateIndex
CREATE INDEX "wallet_ledger_entries_commitment_id_idx" ON "wallet_ledger_entries"("commitment_id");

-- CreateIndex
CREATE INDEX "commitments_user_id_idx" ON "commitments"("user_id");

-- CreateIndex
CREATE INDEX "commitments_status_idx" ON "commitments"("status");

-- CreateIndex
CREATE UNIQUE INDEX "activity_sessions_commitment_id_key" ON "activity_sessions"("commitment_id");

-- CreateIndex
CREATE INDEX "gps_points_activity_session_id_idx" ON "gps_points"("activity_session_id");

-- CreateIndex
CREATE UNIQUE INDEX "gps_points_activity_session_id_sequence_number_key" ON "gps_points"("activity_session_id", "sequence_number");

-- CreateIndex
CREATE UNIQUE INDEX "charity_allocations_commitment_id_key" ON "charity_allocations"("commitment_id");

-- CreateIndex
CREATE UNIQUE INDEX "technical_issue_reports_activity_session_id_key" ON "technical_issue_reports"("activity_session_id");

-- CreateIndex
CREATE INDEX "technical_issue_reports_review_status_idx" ON "technical_issue_reports"("review_status");

-- CreateIndex
CREATE UNIQUE INDEX "admin_reviews_technical_issue_report_id_key" ON "admin_reviews"("technical_issue_report_id");

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_ledger_entries" ADD CONSTRAINT "wallet_ledger_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "wallet_ledger_entries" ADD CONSTRAINT "wallet_ledger_entries_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "commitments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commitments" ADD CONSTRAINT "commitments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activity_sessions" ADD CONSTRAINT "activity_sessions_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "commitments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "gps_points" ADD CONSTRAINT "gps_points_activity_session_id_fkey" FOREIGN KEY ("activity_session_id") REFERENCES "activity_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "charity_allocations" ADD CONSTRAINT "charity_allocations_commitment_id_fkey" FOREIGN KEY ("commitment_id") REFERENCES "commitments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technical_issue_reports" ADD CONSTRAINT "technical_issue_reports_activity_session_id_fkey" FOREIGN KEY ("activity_session_id") REFERENCES "activity_sessions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "technical_issue_reports" ADD CONSTRAINT "technical_issue_reports_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_reviews" ADD CONSTRAINT "admin_reviews_technical_issue_report_id_fkey" FOREIGN KEY ("technical_issue_report_id") REFERENCES "technical_issue_reports"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_reviews" ADD CONSTRAINT "admin_reviews_admin_id_fkey" FOREIGN KEY ("admin_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
