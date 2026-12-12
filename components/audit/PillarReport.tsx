import Link from "next/link";
import { EmailReportButton } from "@/components/audit/EmailReportButton";

/**
 * Report for a scan from the current engine, which measures four pillars
 * (AI visibility, search, speed, trust). Audits created before that keep the
 * six-category report in AuditReportClient; this component never shows a score
 * that was not measured.
 */
export type StoredPillar = { pillar?: string; label?: string; score?: number; line?: string };

export function readPillars(audit: any): StoredPillar[] | null {
  const stored = audit?.seoData as { pillars?: StoredPillar[] } | null;
  const pillars = stored?.pillars;
  if (!Array.isArray(pillars) || pillars.length === 0) return null;
  return pillars.filter((p) => typeof p.score === "number");
}

const SEVERITY_COLOR: Record<string, string> = {
  critical: "var(--pastel-pink)",
  high: "var(--pastel-yellow)",
  medium: "var(--pastel-blue)",
  low: "var(--pastel-green)",
};

export function PillarReport({ audit, pillars }: { audit: any; pillars: StoredPillar[] }) {
  const grade = (audit.uxData as { grade?: string } | null)?.grade ?? "";
  const headline = (audit.securityData as { headline?: string } | null)?.headline ?? "";
  const verdict = (audit.securityData as { verdict?: string } | null)?.verdict ?? "";
  const issues = (audit.issues ?? []) as Array<{
    id: string;
    severity: string;
    title: string;
    description: string;
    fixSuggestion: string;
    category: string;
  }>;

  return (
    <div className="mx-auto max-w-5xl px-4 py-12 md:px-8">
      <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.2em] text-foreground/60">Leak score</p>
          <h1 className="font-display text-5xl uppercase leading-none sm:text-7xl">{audit.overallScore}<span className="text-2xl">/100</span></h1>
          <p className="mt-2 text-sm font-bold uppercase tracking-widest text-foreground/70">{grade}</p>
        </div>
        <div className="text-right">
          <p className="font-display text-xl uppercase break-all">{audit.hostname}</p>
          <p className="text-sm text-foreground/60">{new Date(audit.createdAt).toLocaleString("en-IN")}</p>
          <p className="text-sm text-foreground/60">{issues.length} findings</p>
          <div className="mt-3 flex justify-end">
            <EmailReportButton auditId={audit.id} />
          </div>
        </div>
      </div>

      {(headline || verdict) && (
        <p className="mb-8 max-w-3xl text-lg">
          {headline && <strong>{headline} </strong>}
          {verdict}
        </p>
      )}

      <div className="mb-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {pillars.map((p, i) => (
          <div
            key={p.pillar ?? i}
            className="rounded-xl border-[3px] border-brutal-black p-5"
            style={{ background: ["var(--pastel-blue)", "var(--pastel-pink)", "var(--pastel-green)", "var(--pastel-yellow)"][i % 4] }}
          >
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brutal-black/70">{p.label ?? p.pillar}</p>
            <p className="mt-1 font-display text-4xl leading-none text-brutal-black">{p.score}<span className="text-base">/100</span></p>
            {p.line && <p className="mt-2 text-sm text-brutal-black/80">{p.line}</p>}
          </div>
        ))}
      </div>

      <h2 className="mb-4 font-display text-2xl uppercase">Findings, in the order we would fix them</h2>
      <div className="space-y-3">
        {issues.length === 0 && <p className="text-foreground/70">Nothing to report.</p>}
        {issues.map((issue) => (
          <div key={issue.id} className="rounded-xl border-[3px] border-brutal-black bg-white p-5">
            <div className="mb-2 flex items-center gap-3">
              <span
                className="rounded-full border-[2px] border-brutal-black px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider"
                style={{ background: SEVERITY_COLOR[issue.severity] ?? "var(--pastel-blue)" }}
              >
                {issue.severity}
              </span>
              <span className="text-[11px] font-bold uppercase tracking-[0.16em] text-foreground/50">{issue.category}</span>
            </div>
            <h3 className="font-display text-lg uppercase leading-snug">{issue.title}</h3>
            <p className="mt-2 whitespace-pre-line text-sm text-foreground/80">{issue.description}</p>
            {issue.fixSuggestion && (
              <p className="mt-3 whitespace-pre-line rounded-lg bg-[var(--bg)] p-3 text-sm">{issue.fixSuggestion}</p>
            )}
          </div>
        ))}
      </div>

      <div className="mt-10 flex flex-wrap gap-3">
        <Link href="/dashboard" className="brutal-button inline-block px-5 py-2 font-bold uppercase">
          Back to dashboard
        </Link>
        <Link href="/" className="inline-block border-[3px] border-brutal-black px-5 py-2 font-bold uppercase">
          Run another audit
        </Link>
      </div>
    </div>
  );
}
