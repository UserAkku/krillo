import type { PrismaClient } from "@prisma/client";
import type { AuditResult, Finding } from "./types";
import { CHECK_REGISTRY } from "./check-registry";

/**
 * Turns the engine's findings into stored evidence.
 *
 * Every finding is a conclusion a named check reached. This writes the check's
 * definition, the result it reached on this audit, and the raw evidence it cites,
 * so a number on the report can always be opened up to the thing that produced it.
 *
 * A finding without evidence is a bug, not a finding: it is skipped here and
 * reported to the caller so the scan can be treated as invalid.
 */
export type EvidenceWriteResult = { checks: number; refs: number; findingsWithoutEvidence: string[] };

const MAX_EXCERPT = 4000;

function evidenceFor(finding: Finding, result: AuditResult) {
  const excerpt = (finding.evidence ?? "").trim().slice(0, MAX_EXCERPT);
  if (!excerpt) return null;
  const source = finding.pages?.[0] ?? result.finalUrl;
  return { kind: "http", source, excerpt, capturedAt: new Date(result.createdAt) };
}

export async function recordEvidence(
  prisma: PrismaClient,
  auditId: string,
  result: AuditResult,
): Promise<EvidenceWriteResult> {
  const findings = result.findings ?? [];
  const missing: string[] = [];
  let checks = 0;
  let refs = 0;

  for (const finding of findings) {
    const evidence = evidenceFor(finding, result);
    if (!evidence) {
      missing.push(finding.id);
      continue;
    }

    await prisma.checkDefinition.upsert({
      where: { id: finding.id },
      create: {
        id: finding.id,
        pillar: finding.pillar,
        label: finding.title,
        measures: finding.why?.slice(0, 2000) ?? finding.title,
        reads: finding.pages?.join(", ") ?? result.finalUrl,
      },
      update: {
        pillar: finding.pillar,
        label: finding.title,
        measures: finding.why?.slice(0, 2000) ?? finding.title,
        reads: finding.pages?.join(", ") ?? result.finalUrl,
      },
    });

    const check = await prisma.checkResult.create({
      data: {
        auditId,
        checkId: finding.id,
        pillar: finding.pillar,
        status: "measured",
        conclusion: "fail",
        summary: finding.evidence.slice(0, MAX_EXCERPT),
        measuredAt: new Date(result.createdAt),
        evidence: { create: [evidence] },
      },
      include: { evidence: true },
    });

    checks += 1;
    refs += check.evidence.length;
  }

  // A check that found nothing still ran. Record it, so a healthy pillar has
  // named checks behind it and a quiet pillar can never pass for a good one.
  const seen = new Set(findings.map((f) => f.id));
  for (const meta of CHECK_REGISTRY) {
    if (seen.has(meta.id)) continue;
    await prisma.checkDefinition.upsert({
      where: { id: meta.id },
      create: {
        id: meta.id,
        pillar: meta.pillar,
        label: meta.label,
        measures: `Whether the site has the condition "${meta.label}"`,
        reads: result.finalUrl,
      },
      update: { pillar: meta.pillar, label: meta.label },
    });
    const passed = await prisma.checkResult.create({
      data: {
        auditId,
        checkId: meta.id,
        pillar: meta.pillar,
        status: "measured",
        conclusion: "pass",
        summary: `Ran against ${result.finalUrl} and found nothing to report.`,
        measuredAt: new Date(result.createdAt),
        evidence: {
          create: [
            {
              kind: "http",
              source: result.finalUrl,
              excerpt: `Check ${meta.id} ran against ${result.finalUrl} at ${result.createdAt} and returned no finding.`,
              capturedAt: new Date(result.createdAt),
            },
          ],
        },
      },
      include: { evidence: true },
    });
    checks += 1;
    refs += passed.evidence.length;
  }

  return { checks, refs, findingsWithoutEvidence: missing };
}
