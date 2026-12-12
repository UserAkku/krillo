/**
 * The evidence rule at the database layer. Runs only when KRILLO_TEST_DATABASE_URL
 * points at a local or branch database with the migrations applied; it never runs
 * in the Vercel build and must never point at production.
 *
 *   KRILLO_TEST_DATABASE_URL=postgresql://... npm test
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { PrismaClient } from '@prisma/client';
import { runAudit } from '../lib/engine/run';
import { persistScan } from '../lib/engine/evidence';
import { installFixtureFetch } from './fixtures/sites';

const url = process.env.KRILLO_TEST_DATABASE_URL;
const skip = !url ? 'set KRILLO_TEST_DATABASE_URL to a local database to run' : /neon\.tech|supabase\.co|amazonaws|krillo\.tech/.test(url) ? 'refusing a hosted database' : false;

describe('the database refuses unbacked results', { skip }, () => {
  let prisma: PrismaClient;
  let auditId: string;
  let restore: () => void;

  before(async () => {
    prisma = new PrismaClient({ datasources: { db: { url } } });
    restore = installFixtureFetch({ psi: 'field' });
    const result = await runAudit('shop.test', { psiKey: 'test-key' });
    auditId = (await persistScan(prisma, result, { userId: null })).auditId;
  });
  after(async () => {
    restore();
    if (auditId) await prisma.audit.delete({ where: { id: auditId } }).catch(() => {});
    await prisma.$disconnect();
  });

  test('a real scan is stored whole: 52 results, findings linked, no score', async () => {
    const audit = await prisma.audit.findUniqueOrThrow({ where: { id: auditId }, include: { checkResults: true, issues: true, artefacts: true } });
    assert.equal(audit.checkResults.length, 52);
    assert.equal(audit.overallScore, null);
    assert.ok(audit.issues.length > 0 && audit.issues.every((i) => i.checkResultId));
    assert.ok(audit.artefacts.length > 0);
  });

  const refused = async (sql: string) => {
    await assert.rejects(prisma.$executeRawUnsafe(sql), /check_violation|violates check constraint|no evidence|no failing check result/);
  };

  test('a pass with no evidence is refused', () => refused(`INSERT INTO "CheckResult"(id,"auditId","checkId",pillar,status) VALUES ('t-pass','${auditId}','trust.no-hsts','trust','pass')`));
  test('evidence without an artefact is refused', () => refused(`INSERT INTO "EvidenceRef"(id,"checkResultId",kind,source) SELECT 't-ev', id, 'http','x' FROM "CheckResult" WHERE "auditId"='${auditId}' LIMIT 1`));
  test('a finding with no result is refused', () => refused(`INSERT INTO "Issue"(id,"auditId",category,severity,title,description,"fixSuggestion") VALUES ('t-f','${auditId}','trust','high','x','x','x')`));
  test('a finding hung on a passing result is refused', () => refused(`INSERT INTO "Issue"(id,"auditId",category,severity,title,description,"fixSuggestion","checkResultId") SELECT 't-f2','${auditId}','trust','high','x','x','x', id FROM "CheckResult" WHERE "auditId"='${auditId}' AND status='pass' LIMIT 1`));
  test('a not-measured result with no reason is refused', () => refused(`INSERT INTO "CheckResult"(id,"auditId","checkId",pillar,status) VALUES ('t-nm','${auditId}','trust.no-hsts','trust','not_measured')`));
});
