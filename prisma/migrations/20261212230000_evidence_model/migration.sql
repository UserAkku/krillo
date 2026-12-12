-- Evidence model: check definitions, check results, evidence references, artefacts.
-- Additive only. No existing column or row is touched.

CREATE TABLE "CheckDefinition" (
    "id" TEXT NOT NULL,
    "pillar" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "measures" TEXT NOT NULL,
    "reads" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CheckDefinition_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "CheckResult" (
    "id" TEXT NOT NULL,
    "auditId" TEXT NOT NULL,
    "checkId" TEXT NOT NULL,
    "pillar" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'measured',
    "conclusion" TEXT NOT NULL,
    "summary" TEXT,
    "measuredAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "CheckResult_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "Artefact" (
    "id" TEXT NOT NULL,
    "auditId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "hash" TEXT,
    "bytes" INTEGER,
    "content" TEXT,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Artefact_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "EvidenceRef" (
    "id" TEXT NOT NULL,
    "checkResultId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "status" INTEGER,
    "bytes" INTEGER,
    "excerpt" TEXT,
    "capturedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "artefactId" TEXT,
    CONSTRAINT "EvidenceRef_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "CheckResult_auditId_idx" ON "CheckResult"("auditId");
CREATE INDEX "CheckResult_checkId_idx" ON "CheckResult"("checkId");
CREATE INDEX "CheckResult_pillar_idx" ON "CheckResult"("pillar");
CREATE INDEX "EvidenceRef_checkResultId_idx" ON "EvidenceRef"("checkResultId");
CREATE INDEX "Artefact_auditId_idx" ON "Artefact"("auditId");

ALTER TABLE "CheckResult" ADD CONSTRAINT "CheckResult_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "Audit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CheckResult" ADD CONSTRAINT "CheckResult_checkId_fkey" FOREIGN KEY ("checkId") REFERENCES "CheckDefinition"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "EvidenceRef" ADD CONSTRAINT "EvidenceRef_checkResultId_fkey" FOREIGN KEY ("checkResultId") REFERENCES "CheckResult"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "EvidenceRef" ADD CONSTRAINT "EvidenceRef_artefactId_fkey" FOREIGN KEY ("artefactId") REFERENCES "Artefact"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Artefact" ADD CONSTRAINT "Artefact_auditId_fkey" FOREIGN KEY ("auditId") REFERENCES "Audit"("id") ON DELETE CASCADE ON UPDATE CASCADE;
