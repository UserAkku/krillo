import { randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient } from '@prisma/client';
import { CATALOG } from './catalog';
import type { AuditResult } from './types';

/**
 * Stores a finished scan: the audit, every artefact it read, the catalogue, one
 * result per check, the evidence refs, and the findings.
 *
 * It is one transaction. The database checks the evidence rule at commit (a
 * pass, warn or fail needs artefact-backed evidence; a finding needs such a
 * result), so a scan is stored whole or not at all.
 */

const asJson = (v: unknown) => (v === null || v === undefined ? undefined : (v as Prisma.InputJsonValue));

export interface PersistedScan {
  auditId: string;
  artefacts: number;
  checks: number;
  evidence: number;
  findings: number;
  ms: number;
}

/** Brings the stored catalogue in line with schema/check-catalog.json. */
async function syncCatalog(tx: Prisma.TransactionClient): Promise<void> {
  const stored = await tx.checkDefinition.findMany({ select: { id: true, version: true, label: true, measures: true, reads: true, doesNotProve: true, pillar: true, deterministic: true } });
  const byId = new Map(stored.map((s) => [s.id, s]));
  const missing = CATALOG.filter((c) => !byId.has(c.id));
  if (missing.length) {
    await tx.checkDefinition.createMany({
      data: missing.map((c) => ({ id: c.id, version: c.version, pillar: c.pillar, label: c.title, measures: c.proves, reads: c.reads, doesNotProve: c.doesNotProve, deterministic: c.deterministic })),
      skipDuplicates: true,
    });
  }
  for (const c of CATALOG) {
    const s = byId.get(c.id);
    if (!s) continue;
    if (s.version === c.version && s.label === c.title && s.measures === c.proves && s.reads === c.reads && s.doesNotProve === c.doesNotProve && s.pillar === c.pillar && s.deterministic === c.deterministic) continue;
    await tx.checkDefinition.update({
      where: { id: c.id },
      data: { version: c.version, pillar: c.pillar, label: c.title, measures: c.proves, reads: c.reads, doesNotProve: c.doesNotProve, deterministic: c.deterministic },
    });
  }
}

export async function persistScan(
  prisma: PrismaClient,
  result: AuditResult & { timing?: unknown },
  opts: { userId: string | null; isGuest?: boolean },
): Promise<PersistedScan> {
  const started = Date.now();
  const auditId = randomUUID().replace(/-/g, '').slice(0, 25);
  const artefactId = new Map(result.artefacts.map((a) => [a.ref, randomUUID()]));
  const resultId = new Map(result.checks.map((c) => [c.checkId, randomUUID()]));

  const evidenceRows: Prisma.EvidenceRefCreateManyInput[] = [];
  for (const c of result.checks) {
    for (const e of c.evidence) {
      const art = result.artefacts.find((a) => a.ref === e.artefact);
      const id = artefactId.get(e.artefact);
      if (!art || !id) continue; // the recorder already refused refs to unknown artefacts
      evidenceRows.push({
        id: randomUUID(),
        checkResultId: resultId.get(c.checkId)!,
        artefactId: id,
        kind: art.kind,
        source: art.url,
        status: art.statusCode,
        bytes: art.byteSize,
        excerpt: e.excerpt,
        locator: e.locator as Prisma.InputJsonValue,
        capturedAt: new Date(art.fetchedAt),
      });
    }
  }

  const findings = result.checks.filter((c) => c.finding);

  await prisma.$transaction(
    async (tx) => {
      await syncCatalog(tx);
      await tx.audit.create({
        data: {
          id: auditId,
          userId: opts.userId,
          url: result.finalUrl,
          hostname: result.host,
          faviconUrl: `${result.finalUrl.replace(/\/$/, '')}/favicon.ico`,
          isGuest: opts.isGuest ?? false,
          status: 'complete',
          progress: 100,
          jobStartedAt: new Date(result.createdAt),
          jobCompletedAt: new Date(),
          currentStep: 'Done',
          targetTitle: result.facts.title,
          targetDescription: result.facts.description,
          techStack: asJson(result.facts.tech),
          engineVersion: result.engineVersion,
          summary: asJson({
            headline: result.headline,
            verdict: result.verdict,
            fetchRegion: result.fetchRegion,
            durationMs: result.durationMs,
            timing: result.timing ?? null,
            facts: result.facts,
            business: result.business,
          }),
          // No 0-100 score is stored for an evidence-engine scan: every score column stays null.
        },
      });
      await tx.artefact.createMany({
        data: result.artefacts.map((a) => ({
          id: artefactId.get(a.ref)!,
          auditId,
          kind: a.kind,
          source: a.url,
          finalUrl: a.finalUrl,
          requestMethod: a.request.method,
          userAgent: a.request.userAgent,
          statusCode: a.statusCode,
          responseHeaders: a.responseHeaders as Prisma.InputJsonValue,
          hash: a.bodySha256,
          bytes: a.byteSize,
          content: a.body,
          truncated: a.truncated,
          fetchRegion: a.fetchRegion,
          fetchMs: a.timing.totalMs,
          redirects: a.redirects as Prisma.InputJsonValue,
          error: a.error ?? null,
          note: a.note ?? null,
          capturedAt: new Date(a.fetchedAt),
        })),
      });
      await tx.checkResult.createMany({
        data: result.checks.map((c) => ({
          id: resultId.get(c.checkId)!,
          auditId,
          checkId: c.checkId,
          checkVersion: c.checkVersion,
          pillar: c.pillar,
          status: c.status,
          value: asJson(c.value),
          notMeasuredReason: c.reason,
          severity: c.severity,
          confidence: c.confidence,
          summary: c.finding?.evidence ?? null,
          measuredAt: new Date(c.measuredAt),
        })),
      });
      if (evidenceRows.length) await tx.evidenceRef.createMany({ data: evidenceRows });
      if (findings.length) {
        await tx.issue.createMany({
          data: findings.map((c) => {
            const f = c.finding!;
            return {
              auditId,
              checkId: c.checkId,
              checkResultId: resultId.get(c.checkId)!,
              category: f.pillar,
              severity: f.severity,
              title: f.title,
              description: f.why,
              fixSuggestion: f.fix.join('\n'),
              impact: f.impact >= 3 ? 'high' : f.impact === 2 ? 'medium' : 'low',
              effort: `${f.effortMinutes} min`,
              learnMoreUrl: f.docs ?? null,
              detail: asJson({
                evidence: f.evidence,
                why: f.why,
                fix: f.fix,
                code: f.code ?? null,
                docs: f.docs ?? null,
                effortMinutes: f.effortMinutes,
                impact: f.impact,
                confidence: f.confidence,
                pages: f.pages ?? [],
              }),
            };
          }),
        });
      }
    },
    { timeout: 20_000, maxWait: 10_000 },
  );

  return {
    auditId,
    artefacts: result.artefacts.length,
    checks: result.checks.length,
    evidence: evidenceRows.length,
    findings: findings.length,
    ms: Date.now() - started,
  };
}
