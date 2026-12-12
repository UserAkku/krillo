-- Evidence engine: the rest of the evidence model (Part 4.3 + Part 9).
--
-- Additive. Existing rows are left as they are; the new rules apply to rows
-- written from now on. Every statement is guarded so the migration can run on a
-- database built with `prisma db push` as well as one built from migrations.
--
-- The rule this migration enforces in the database itself:
--   a finding cannot exist without a check result that has evidence,
--   and evidence cannot exist without a stored artefact.

-- Create the enum types before any table statement refers to them. Check in
-- the target schema, not globally: a same-named type in another schema must
-- not suppress creation here. duplicate_object handles a concurrent/repeated
-- application safely.
DO $$ BEGIN
  CREATE TYPE public.job_kind AS ENUM ('scan', 'recheck', 'monitor', 'ai_sample');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  CREATE TYPE public.job_status AS ENUM ('queued', 'running', 'done', 'failed', 'dead');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- ---------------------------------------------------------------- artefacts
ALTER TABLE "Artefact" ADD COLUMN IF NOT EXISTS "finalUrl" TEXT;
ALTER TABLE "Artefact" ADD COLUMN IF NOT EXISTS "requestMethod" TEXT;
ALTER TABLE "Artefact" ADD COLUMN IF NOT EXISTS "userAgent" TEXT;
ALTER TABLE "Artefact" ADD COLUMN IF NOT EXISTS "statusCode" INTEGER;
ALTER TABLE "Artefact" ADD COLUMN IF NOT EXISTS "responseHeaders" JSONB;
ALTER TABLE "Artefact" ADD COLUMN IF NOT EXISTS "truncated" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Artefact" ADD COLUMN IF NOT EXISTS "storageKey" TEXT;
ALTER TABLE "Artefact" ADD COLUMN IF NOT EXISTS "fetchRegion" TEXT;
ALTER TABLE "Artefact" ADD COLUMN IF NOT EXISTS "fetchMs" INTEGER;
ALTER TABLE "Artefact" ADD COLUMN IF NOT EXISTS "redirects" JSONB;
ALTER TABLE "Artefact" ADD COLUMN IF NOT EXISTS "error" TEXT;
ALTER TABLE "Artefact" ADD COLUMN IF NOT EXISTS "note" TEXT;

-- ------------------------------------------------------------ check catalogue
ALTER TABLE "CheckDefinition" ADD COLUMN IF NOT EXISTS "version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "CheckDefinition" ADD COLUMN IF NOT EXISTS "doesNotProve" TEXT;
ALTER TABLE "CheckDefinition" ADD COLUMN IF NOT EXISTS "deterministic" BOOLEAN NOT NULL DEFAULT true;

-- -------------------------------------------------------------- check results
ALTER TABLE "CheckResult" ADD COLUMN IF NOT EXISTS "checkVersion" INTEGER;
ALTER TABLE "CheckResult" ADD COLUMN IF NOT EXISTS "value" JSONB;
ALTER TABLE "CheckResult" ADD COLUMN IF NOT EXISTS "notMeasuredReason" TEXT;
ALTER TABLE "CheckResult" ADD COLUMN IF NOT EXISTS "severity" TEXT;
ALTER TABLE "CheckResult" ADD COLUMN IF NOT EXISTS "confidence" DOUBLE PRECISION;
ALTER TABLE "CheckResult" ALTER COLUMN "status" SET DEFAULT 'not_measured';
ALTER TABLE "CheckResult" ALTER COLUMN "conclusion" DROP NOT NULL;

-- Rows from before this migration say status 'measured'; NOT VALID leaves them alone.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CheckResult_status_check') THEN
    ALTER TABLE "CheckResult" ADD CONSTRAINT "CheckResult_status_check"
      CHECK ("status" IN ('pass','fail','warn','info','not_applicable','not_measured','error')) NOT VALID;
  END IF;
END $$;

-- A result that is not measured must say why.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'CheckResult_reason_check') THEN
    ALTER TABLE "CheckResult" ADD CONSTRAINT "CheckResult_reason_check"
      CHECK ("status" NOT IN ('not_measured','not_applicable','error') OR coalesce(length("notMeasuredReason"), 0) > 0) NOT VALID;
  END IF;
END $$;

-- -------------------------------------------------------------- evidence refs
ALTER TABLE "EvidenceRef" ADD COLUMN IF NOT EXISTS "locator" JSONB;

-- Evidence cannot exist without a stored artefact. Older rows predate artefacts.
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'EvidenceRef_artefact_required') THEN
    ALTER TABLE "EvidenceRef" ADD CONSTRAINT "EvidenceRef_artefact_required" CHECK ("artefactId" IS NOT NULL) NOT VALID;
  END IF;
END $$;

-- Update the delete action only if needed. Keep an already-correct FK intact;
-- recover safely if a prior run stopped between dropping and adding it.
DO $$ BEGIN
  IF EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'EvidenceRef_artefactId_fkey'
      AND conrelid = 'public."EvidenceRef"'::regclass
      AND confdeltype <> 'c'
  ) THEN
    ALTER TABLE "EvidenceRef" DROP CONSTRAINT "EvidenceRef_artefactId_fkey";
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'EvidenceRef_artefactId_fkey'
      AND conrelid = 'public."EvidenceRef"'::regclass
  ) THEN
    ALTER TABLE "EvidenceRef" ADD CONSTRAINT "EvidenceRef_artefactId_fkey"
      FOREIGN KEY ("artefactId") REFERENCES "Artefact"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;

-- ------------------------------------------------------------------- findings
ALTER TABLE "Issue" ADD COLUMN IF NOT EXISTS "checkId" TEXT;
ALTER TABLE "Issue" ADD COLUMN IF NOT EXISTS "checkResultId" TEXT;
-- The finding as the engine wrote it: evidence sentence, why, fix steps, code, docs.
ALTER TABLE "Issue" ADD COLUMN IF NOT EXISTS "detail" JSONB;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'Issue_checkResultId_fkey') THEN
    ALTER TABLE "Issue" ADD CONSTRAINT "Issue_checkResultId_fkey"
      FOREIGN KEY ("checkResultId") REFERENCES "CheckResult"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "Issue_checkResultId_idx" ON "Issue"("checkResultId");

-- --------------------------------------------------------------------- audits
ALTER TABLE "Audit" ADD COLUMN IF NOT EXISTS "engineVersion" TEXT;
ALTER TABLE "Audit" ADD COLUMN IF NOT EXISTS "summary" JSONB;
-- A score no check produced must be absent, not 0. Existing values are kept.
ALTER TABLE "Audit" ALTER COLUMN "overallScore" DROP NOT NULL, ALTER COLUMN "overallScore" DROP DEFAULT;
ALTER TABLE "Audit" ALTER COLUMN "performanceScore" DROP NOT NULL, ALTER COLUMN "performanceScore" DROP DEFAULT;
ALTER TABLE "Audit" ALTER COLUMN "seoScore" DROP NOT NULL, ALTER COLUMN "seoScore" DROP DEFAULT;
ALTER TABLE "Audit" ALTER COLUMN "securityScore" DROP NOT NULL, ALTER COLUMN "securityScore" DROP DEFAULT;
ALTER TABLE "Audit" ALTER COLUMN "uxScore" DROP NOT NULL, ALTER COLUMN "uxScore" DROP DEFAULT;
ALTER TABLE "Audit" ALTER COLUMN "accessibilityScore" DROP NOT NULL, ALTER COLUMN "accessibilityScore" DROP DEFAULT;
ALTER TABLE "Audit" ALTER COLUMN "technicalScore" DROP NOT NULL, ALTER COLUMN "technicalScore" DROP DEFAULT;

-- ------------------------------------------------- the evidence rule, enforced
-- Checked at commit, so a result and its evidence can be written in one transaction.

CREATE OR REPLACE FUNCTION krillo_result_has_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."status" IN ('pass','fail','warn') AND NOT EXISTS (
    SELECT 1 FROM "EvidenceRef" e WHERE e."checkResultId" = NEW."id" AND e."artefactId" IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'check result % (%) is %, but no evidence backed by a stored artefact points at it', NEW."id", NEW."checkId", NEW."status"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS "CheckResult_has_evidence" ON "CheckResult";
CREATE CONSTRAINT TRIGGER "CheckResult_has_evidence"
  AFTER INSERT OR UPDATE OF "status" ON "CheckResult"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION krillo_result_has_evidence();

CREATE OR REPLACE FUNCTION krillo_finding_has_evidence() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW."checkResultId" IS NULL OR NOT EXISTS (
    SELECT 1 FROM "CheckResult" c JOIN "EvidenceRef" e ON e."checkResultId" = c."id"
    WHERE c."id" = NEW."checkResultId" AND c."status" IN ('fail','warn') AND e."artefactId" IS NOT NULL
  ) THEN
    RAISE EXCEPTION 'finding "%" has no failing check result with artefact evidence behind it', NEW."title"
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NULL;
END $$;

DROP TRIGGER IF EXISTS "Issue_has_evidence" ON "Issue";
CREATE CONSTRAINT TRIGGER "Issue_has_evidence"
  AFTER INSERT OR UPDATE OF "checkResultId" ON "Issue"
  DEFERRABLE INITIALLY DEFERRED
  FOR EACH ROW EXECUTE FUNCTION krillo_finding_has_evidence();

-- --------------------------------------------------------- scan_jobs (Part 9)
CREATE TABLE IF NOT EXISTS "scan_jobs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "scan_id" TEXT NOT NULL,
    "kind" "job_kind" NOT NULL,
    "payload" JSONB NOT NULL,
    "priority" INTEGER NOT NULL DEFAULT 0,
    "status" "job_status" NOT NULL DEFAULT 'queued',
    "run_after" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 3,
    "locked_by" TEXT,
    "locked_until" TIMESTAMPTZ(6),
    "last_error" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "scan_jobs_pkey" PRIMARY KEY ("id")
);
-- Fill in any columns if an earlier interrupted/manual attempt left only a
-- partial table. CREATE TABLE IF NOT EXISTS alone does not repair that case.
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "id" UUID NOT NULL DEFAULT gen_random_uuid();
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "scan_id" TEXT;
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "kind" public.job_kind;
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "payload" JSONB;
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "priority" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "status" public.job_status NOT NULL DEFAULT 'queued';
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "run_after" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "attempts" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "max_attempts" INTEGER NOT NULL DEFAULT 3;
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "locked_by" TEXT;
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "locked_until" TIMESTAMPTZ(6);
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "last_error" TEXT;
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;
ALTER TABLE "scan_jobs" ADD COLUMN IF NOT EXISTS "updated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP;
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'scan_jobs_pkey' AND conrelid = 'public.scan_jobs'::regclass) THEN
    ALTER TABLE "scan_jobs" ADD CONSTRAINT "scan_jobs_pkey" PRIMARY KEY ("id");
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS "scan_jobs_claim" ON "scan_jobs" ("priority" DESC, "created_at") WHERE "status" = 'queued';
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'scan_jobs_scan_id_fkey' AND conrelid = 'public.scan_jobs'::regclass) THEN
    ALTER TABLE "scan_jobs" ADD CONSTRAINT "scan_jobs_scan_id_fkey"
      FOREIGN KEY ("scan_id") REFERENCES "Audit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
