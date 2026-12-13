import { CATALOG_BY_ID } from '@/lib/engine/catalog';
import type { AuditResult } from '@/lib/engine/types';
import type { EvidenceReport, ReportCheck } from './load';

/**
 * Turns an engine result into the exact shape the report renders, without a
 * database. Used for the published sample report and for the render tests, so
 * both go through the same component as a live report. Stored response bodies
 * are not included (artefactId is null), only the excerpts the report shows.
 */
export function toReportSnapshot(result: AuditResult, id = 'sample'): EvidenceReport {
  const art = new Map(result.artefacts.map((a) => [a.ref, a]));
  const checks: ReportCheck[] = result.checks.map((c, i) => ({
    id: `${id}-c${i}`,
    checkId: c.checkId,
    pillar: c.pillar,
    status: c.status,
    reason: c.reason,
    value: c.value,
    measuredAt: c.measuredAt,
    catalog: CATALOG_BY_ID.get(c.checkId) ?? null,
    evidence: c.evidence.map((e, j) => {
      const a = art.get(e.artefact);
      return {
        id: `${id}-c${i}-e${j}`,
        artefactId: null,
        kind: a?.kind ?? 'http_response',
        source: a?.url ?? result.finalUrl,
        status: a?.statusCode ?? null,
        excerpt: e.excerpt,
        locator: e.locator as Record<string, unknown>,
        capturedAt: a?.fetchedAt ?? result.createdAt,
      };
    }),
  }));
  const byCheck = new Map(checks.map((c) => [c.checkId, c]));
  const order: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  const findings = result.findings
    .map((f, i) => ({
      id: `${id}-f${i}`,
      checkId: f.id,
      severity: f.severity,
      title: f.title,
      measured: f.evidence,
      why: f.why,
      fix: f.fix,
      code: f.code ?? null,
      docs: f.docs ?? null,
      effortMinutes: f.effortMinutes,
      pages: f.pages ?? [],
      check: byCheck.get(f.id)!,
    }))
    .filter((f) => f.check && f.check.evidence.length > 0)
    .sort((a, b) => order[a.severity] - order[b.severity] || a.checkId.localeCompare(b.checkId));
  return {
    kind: 'evidence',
    facts: result.facts,
    business: result.business,
    audit: { id, host: result.host, url: result.finalUrl, createdAt: result.createdAt, isPublic: true, userId: null },
    engineVersion: result.engineVersion,
    headline: result.headline,
    verdict: result.verdict,
    fetchRegion: result.fetchRegion,
    durationMs: result.durationMs,
    pillars: result.pillars,
    checks,
    findings,
  };
}
