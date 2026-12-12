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

type StoredCheck = {
  id: string;
  checkId: string;
  pillar: string;
  status: string;
  conclusion: string;
  measuredAt: string;
  summary?: string | null;
  check?: { label?: string; measures?: string; reads?: string } | null;
  evidence?: Array<{ id: string; kind: string; source: string; excerpt?: string | null; capturedAt: string; status?: number | null; bytes?: number | null }>;
};

export function PillarReport({
  audit,
  pillars,
  checks = [],
}: {
  audit: any;
  pillars: StoredPillar[];
  checks?: StoredCheck[];
}) {
  // Issue rows and check results are matched by the check's label, which is the
  // finding title: the Issue table predates check ids and stores no id of its own.
  const byLabel = new Map(checks.map((c) => [(c.check?.label ?? "").trim(), c]));
  const measuredByPillar = new Map<string, number>();
  for (const c of checks) {
    if (c.status !== "measured") continue;
    measuredByPillar.set(c.pillar, (measuredByPillar.get(c.pillar) ?? 0) + 1);
  }
  const MIN_CHECKS = 3;
  const unscored = pillars.filter((p) => (measuredByPillar.get(p.pillar ?? "") ?? 0) < MIN_CHECKS);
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
    <div className="report">
      <section className="report-head">
        <div className="wrap">
          <div className="rep-top">
            <div>
              <p className="lbl">Leak score</p>
              <div className="score-block">
                <p className="num">
                  {audit.overallScore}
                  <small>/100</small>
                </p>
                {grade && <p className="grade">{grade}</p>}
              </div>
            </div>
            <div className="rep-meta">
              <span className="rep-host">{audit.hostname}</span>
              <span>{new Date(audit.createdAt).toLocaleString("en-IN")}</span>
              <span>{issues.length} findings</span>
              <EmailReportButton auditId={audit.id} />
            </div>
          </div>
          {unscored.length > 0 && (
            <p className="verdict partial">
              This report is partial. {unscored.map((p) => p.label ?? p.pillar).join(", ")} had fewer than {MIN_CHECKS} measured checks,
              so those pillars carry no score at all.
            </p>
          )}
          {(headline || verdict) && (
            <p className="verdict">
              {headline && <strong>{headline} </strong>}
              {verdict}
            </p>
          )}
        </div>
      </section>

      <section className="band">
        <div className="wrap">
          <div className="pillar-rows">
            {pillars.map((p, i) => {
              const measured = measuredByPillar.get(p.pillar ?? "") ?? 0;
              const unmeasured = measured < MIN_CHECKS;
              return (
                <div className="prow" key={p.pillar ?? i}>
                  <span className="pl">{p.label ?? p.pillar}</span>
                  {unmeasured ? (
                    <span className="ps none">Not measured</span>
                  ) : (
                    <span className="ps">
                      {p.score ?? 0}
                      <small>/100</small>
                    </span>
                  )}
                  {!unmeasured && (
                    <span className="pbar">
                      <i
                        className={(p.score ?? 0) >= 80 ? "good" : (p.score ?? 0) >= 55 ? "mid" : ""}
                        style={{ width: `${Math.max(0, Math.min(100, p.score ?? 0))}%` }}
                      />
                    </span>
                  )}
                  {unmeasured ? (
                    <span className="pt">
                      {measured === 0
                        ? "No checks were recorded for this pillar on this audit, so there is nothing to score."
                        : `Only ${measured} check${measured === 1 ? "" : "s"} could be measured on this audit; a score needs at least ${MIN_CHECKS}.`}
                    </span>
                  ) : (
                    p.line && <span className="pt">{p.line}</span>
                  )}
                  <span className="pc">{measured} checks measured</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      <section className="band fixes">
        <div className="wrap">
          <div className="fixes-head">
            <h2>Findings, in the order we would fix them</h2>
            <span className="lbl">{issues.length} total</span>
          </div>
          {issues.length === 0 && <p className="empty">Nothing to report.</p>}
          {issues.map((issue, i) => (
            <article className="fix-card" key={issue.id}>
              <div className="fc-head">
                <span className="fc-num">{String(i + 1).padStart(2, "0")}</span>
                <h3 className="fc-title">{issue.title}</h3>
                <span className={`sev ${issue.severity}`}>{issue.severity}</span>
              </div>
              <p className="fc-evidence">{issue.description}</p>
              {issue.fixSuggestion && (
                <div className="fc-fix">
                  <span className="lbl">The fix</span>
                  <p className="fc-why">{issue.fixSuggestion}</p>
                </div>
              )}
              {(() => {
                const check = byLabel.get((issue.title ?? "").trim());
                if (!check) {
                  return <p className="ev-missing">No stored check backs this finding. Treat the number as unverified.</p>;
                }
                const ev = check.evidence?.[0];
                return (
                  <details className="ev">
                    <summary>
                      Check <code>{check.checkId}</code>
                      {ev?.source ? <span className="ev-src"> · {ev.source}</span> : null}
                      {ev?.capturedAt ? <span className="ev-at"> · {new Date(ev.capturedAt).toLocaleString("en-IN")}</span> : null}
                    </summary>
                    {check.check?.measures && <p className="ev-measures">What it measures: {check.check.measures}</p>}
                    {ev?.excerpt && <pre className="ev-excerpt">{ev.excerpt}</pre>}
                  </details>
                );
              })()}
            </article>
          ))}
          <div className="rep-actions">
            <Link className="btn" href="/dashboard">Back to dashboard</Link>
            <Link className="btn ghost" href="/#audit">Run another audit</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
