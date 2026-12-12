-- Reconcile the migration history with schema.prisma.
--
-- The live database was built with `prisma db push`, so columns and tables the
-- app already uses never had a migration: the Audit job fields, OtpCode,
-- ProNotification, Issue.learnMoreUrl and the Issue indexes. This migration adds
-- them only where they are missing. Every statement is guarded, so on a database
-- that already has them it changes nothing. No column or row is dropped or
-- rewritten.

ALTER TABLE "Audit" ADD COLUMN IF NOT EXISTS "mobileScreenshotUrl" TEXT;
ALTER TABLE "Audit" ADD COLUMN IF NOT EXISTS "progress" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Audit" ADD COLUMN IF NOT EXISTS "jobStartedAt" TIMESTAMP(3);
ALTER TABLE "Audit" ADD COLUMN IF NOT EXISTS "jobCompletedAt" TIMESTAMP(3);
ALTER TABLE "Audit" ADD COLUMN IF NOT EXISTS "currentStep" TEXT;
ALTER TABLE "Audit" ADD COLUMN IF NOT EXISTS "targetTitle" TEXT;
ALTER TABLE "Audit" ADD COLUMN IF NOT EXISTS "targetDescription" TEXT;
ALTER TABLE "Audit" ADD COLUMN IF NOT EXISTS "techStack" JSONB;

ALTER TABLE "Issue" ADD COLUMN IF NOT EXISTS "learnMoreUrl" TEXT;
CREATE INDEX IF NOT EXISTS "Issue_auditId_idx" ON "Issue"("auditId");
CREATE INDEX IF NOT EXISTS "Issue_category_idx" ON "Issue"("category");
CREATE INDEX IF NOT EXISTS "Issue_severity_idx" ON "Issue"("severity");

CREATE TABLE IF NOT EXISTS "OtpCode" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "used" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "OtpCode_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "OtpCode_email_idx" ON "OtpCode"("email");

CREATE TABLE IF NOT EXISTS "ProNotification" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "userId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ProNotification_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ProNotification_email_key" ON "ProNotification"("email");
