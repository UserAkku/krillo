import { prisma } from '@/lib/prisma';
import { CATALOG_BY_ID, type CatalogEntry } from '@/lib/engine/catalog';
import { summarisePillars, type PillarSummary } from '@/lib/engine/pillar';
import type { CodeFix, Severity, SiteFacts } from '@/lib/engine/types';

/**
 * Everything the report renders, read from the evidence tables. Nothing here is
 * computed from a stored score: pillar counts come from the check results, and
 * every finding carries the evidence rows of the result it was concluded from.
 * Artefact bodies are not loaded here; the report fetches one on demand.
 */

export interface ReportEvidence {
  id: string;
  artefactId: string | null;
  kind: string;
  source: string;
  status: number | null;
  excerpt: string;
  locator: Record<string, unknown> | null;
  capturedAt: string;
}

export interface ReportCheck {
  id: string;
  checkId: string;
  pillar: string;
  status: string;
  reason: string | null;
  value: unknown;
  measuredAt: string;
  catalog: CatalogEntry | null;
  evidence: ReportEvidence[];
}

export interface ReportFinding {
  id: string;
  checkId: string;
  severity: Severity;
  title: string;
  measured: string;
  why: string;
  fix: string[];
  code: CodeFix | null;
  docs: string | null;
  effortMinutes: number | null;
  pages: string[];
  check: ReportCheck;
}

export interface EvidenceReport {
  kind: 'evidence';
  audit: { id: string; host: string; url: string; createdAt: string; isPublic: boolean; userId: string | null };
  facts?: Pick<SiteFacts, 'pagesCrawled' | 'pagesUnread' | 'unreadPaths'>;
  business?: import('../engine/business').BusinessLayer;
  engineVersion: string;
  headline: string;
  verdict: string;
  fetchRegion: string;
  durationMs: number | null;
  pillars: PillarSummary[];
  checks: ReportCheck[];
  findings: ReportFinding[];
}

const SEVERITY_ORDER: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };

function asSeverity(s: string | null | undefined): Severity {
  return s === 'critical' || s === 'high' || s === 'medium' || s === 'low' ? s : 'medium';
}

export async function loadEvidenceReport(auditId: string): Promise<EvidenceReport | null> {
  const audit = await prisma.audit.findUnique({
    where: { id: auditId },
    select: {
      id: true,
      hostname: true,
      url: true,
      createdAt: true,
      isPublic: true,
      userId: true,
      engineVersion: true,
      summary: true,
      checkResults: {
        orderBy: { checkId: 'asc' },
        include: { evidence: { orderBy: { capturedAt: 'asc' } } },
      },
      issues: true,
    },
  });
  if (!audit || !audit.engineVersion) return null;

  const checks: ReportCheck[] = audit.checkResults.map((c) => ({
    id: c.id,
    checkId: c.checkId,
    pillar: c.pillar,
    status: c.status,
    reason: c.notMeasuredReason,
    value: c.value,
    measuredAt: c.measuredAt.toISOString(),
    catalog: CATALOG_BY_ID.get(c.checkId) ?? null,
    evidence: c.evidence.map((e) => ({
      id: e.id,
      artefactId: e.artefactId,
      kind: e.kind,
      source: e.source,
      status: e.status,
      excerpt: e.excerpt ?? '',
      locator: (e.locator as Record<string, unknown> | null) ?? null,
      capturedAt: e.capturedAt.toISOString(),
    })),
  }));
  const byResult = new Map(checks.map((c) => [c.id, c]));

  const findings: ReportFinding[] = [];
  for (const issue of audit.issues) {
    const check = issue.checkResultId ? byResult.get(issue.checkResultId) : undefined;
    // The database refuses a finding without an evidenced result; this guards old or hand-edited rows.
    if (!check || check.evidence.length === 0) continue;
    const d = (issue.detail ?? {}) as { evidence?: string; why?: string; fix?: string[]; code?: CodeFix | null; docs?: string | null; effortMinutes?: number; pages?: string[] };
    findings.push({
      id: issue.id,
      checkId: check.checkId,
      severity: asSeverity(issue.severity),
      title: issue.title,
      measured: d.evidence ?? '',
      why: d.why ?? issue.description,
      fix: d.fix ?? issue.fixSuggestion.split('\n').filter(Boolean),
      code: d.code ?? null,
      docs: d.docs ?? issue.learnMoreUrl ?? null,
      effortMinutes: typeof d.effortMinutes === 'number' ? d.effortMinutes : null,
      pages: d.pages ?? [],
      check,
    });
  }
  // The engine's own order is not stored, so sort by a rule that never changes: severity, then check id.
  findings.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] || a.checkId.localeCompare(b.checkId));

  const summary = (audit.summary ?? {}) as { facts?: EvidenceReport['facts']; business?: EvidenceReport['business']; headline?: string; verdict?: string; fetchRegion?: string; durationMs?: number };
  return {
    kind: 'evidence',
    facts: summary.facts,
    business: summary.business,
    audit: { id: audit.id, host: audit.hostname, url: audit.url, createdAt: audit.createdAt.toISOString(), isPublic: audit.isPublic, userId: audit.userId },
    engineVersion: audit.engineVersion,
    headline: summary.headline ?? '',
    verdict: summary.verdict ?? '',
    fetchRegion: summary.fetchRegion ?? 'unknown',
    durationMs: typeof summary.durationMs === 'number' ? summary.durationMs : null,
    pillars: summarisePillars(checks.map((c) => ({ checkId: c.checkId, pillar: c.pillar, status: c.status, reason: c.reason }))),
    checks,
    findings,
  };
}

/** The one date format every report uses: fixed to India time, so it renders the same everywhere. */
export function reportDate(iso: string): string {
  const d = new Date(iso);
  return (
    new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Kolkata' }).format(d) + ' IST'
  );
}
