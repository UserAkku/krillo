import { Verdicts } from "./Verdicts";
import { StartHere } from "./StartHere";
import { DeleteReport } from "@/components/report/DeleteReport";
import Link from "next/link";
import { reportDate } from "@/lib/report/load";
import { RerunButton } from "./RerunButton";

/**
 * A report made before the evidence engine. It kept its conclusions but not the
 * responses they came from, so it shows the findings as written and no score:
 * none of its numbers can be traced back to anything stored.
 */
type LegacyIssue = { id: string; severity: string; title: string; description: string; fixSuggestion: string; category: string };

export function LegacyReport({
  audit,
  isOwner,
}: {
  audit: { id: string; hostname: string; url: string; createdAt: string; issues: LegacyIssue[] };
  isOwner: boolean;
}) {
  const order: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  const issues = [...audit.issues].sort((a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9) || a.title.localeCompare(b.title));
  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          {isOwner && <DeleteReport id={audit.id} host={audit.hostname} scanned={reportDate(audit.createdAt)} />}
          <p className="lbl">Audit report, earlier engine</p>
          <h1 className="r-host">{audit.hostname}</h1>
          <p className="r-meta">
            <span>Scanned {reportDate(audit.createdAt)}</span>
          </p>
          <p className="r-headline">This report was made before Krillo kept its evidence.</p>
          <p className="r-summary">
            Its findings are listed below as they were written. It shows no score, because none of its numbers can be traced to a
            stored response. A new audit gives you every finding with the response it came from.
          </p>
          {isOwner && (
            <div className="r-head-actions">
              <RerunButton url={audit.url} className="btn on-ink" />
            </div>
          )}
        </div>
      </section>
      <Verdicts checks={[]} legacy />
      <StartHere items={issues.slice(0, 3).map(issue => ({
        anchor: `issue-${issue.id}`, title: issue.title, fix: issue.fixSuggestion,
      }))} />
      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>{issues.length ? `${issues.length} finding${issues.length === 1 ? "" : "s"} as recorded` : "No findings were recorded"}</h2>
            <p>Without stored evidence these cannot be re-checked. Treat them as leads, not facts.</p>
          </div>
          {issues.map((issue) => (
            <article id={`issue-${issue.id}`} className="r-finding legacy" key={issue.id}>
              <header className="r-f-head">
                <h3 className="r-f-title">{issue.title}</h3>
                <span className={`sev ${issue.severity}`}>{issue.severity}</span>
              </header>
              <div className="r-f-block">
                <p className="r-f-why">{issue.description}</p>
              </div>
              {issue.fixSuggestion && (
                <div className="r-f-block">
                  <p className="lbl">Suggested fix</p>
                  <p className="r-f-why">{issue.fixSuggestion}</p>
                </div>
              )}
            </article>
          ))}
          <div className="r-end-actions">
            <Link className="btn ghost" href="/dashboard">Back to dashboard</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
