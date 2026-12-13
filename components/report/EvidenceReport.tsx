import { Verdicts } from "./Verdicts";
import { StartHere } from "./StartHere";
import { BusinessSection } from "./BusinessSection";
import { DeleteReport } from "@/components/report/DeleteReport";
import Link from "next/link";
import { EmailReportButton } from "@/components/audit/EmailReportButton";
import { presentCheck, presentReport } from "@/lib/report/measurement";
import { MIN_MEASURED, pillarLine, type PillarSummary } from "@/lib/engine/pillar";
import { reportDate, type EvidenceReport as Report, type ReportEvidence, type ReportFinding } from "@/lib/report/load";
import { ArtefactViewer } from "./ArtefactViewer";
import { CopyButton } from "./CopyButton";
import { RerunButton } from "./RerunButton";
import { ShareControl } from "./ShareControl";

const STATUS_WORD: Record<string, string> = {
  pass: "Passed",
  warn: "Warning",
  fail: "Failed",
  info: "Noted",
  not_applicable: "Does not apply",
  not_measured: "Not measured",
  error: "Could not run",
};

/** Where in the stored response the excerpt was taken from, in words. */
function locatorText(l: Record<string, unknown> | null): string {
  if (!l) return "";
  if (typeof l.line === "number") return `line ${l.line} of the response body`;
  if (typeof l.header === "string") return `the ${l.header} response header`;
  if (l.headers === "all") return "the response headers";
  if (l.status) return "the response status";
  if (typeof l.json_pointer === "string") return `${l.json_pointer} in the JSON response`;
  if (typeof l.derived === "string") return `computed: ${l.derived}`;
  return "";
}

function hostPath(url: string): string {
  try {
    const u = new URL(url);
    return u.host + (u.pathname === "/" ? "" : u.pathname) + u.search;
  } catch {
    return url;
  }
}

function Evidence({ auditId, ev }: { auditId: string; ev: ReportEvidence }) {
  const where = locatorText(ev.locator);
  return (
    <figure className="r-ev">
      <figcaption className="r-ev-src">
        <span className="r-ev-url">{hostPath(ev.source)}</span>
        <span>{ev.status ? `HTTP ${ev.status}` : "no response"}</span>
        {where && <span>{where}</span>}
        <span>{reportDate(ev.capturedAt)}</span>
      </figcaption>
      <pre className="r-pre r-ev-excerpt">{ev.excerpt}</pre>
      {ev.artefactId && <ArtefactViewer auditId={auditId} artefactId={ev.artefactId} label="Open the full stored response" />}
    </figure>
  );
}

function Tally({ p }: { p: PillarSummary }) {
  // One mark per measured check: the reader can count them, and each opens below.
  const marks = [...Array(p.passed).fill("pass"), ...Array(p.warned).fill("warn"), ...Array(p.failed).fill("fail")];
  return (
    <span className="r-tally" aria-hidden="true">
      {marks.map((m, i) => (
        <i key={i} className={m} />
      ))}
    </span>
  );
}

function groupReasons(items: PillarSummary["unmeasured"]): Array<{ reason: string; checks: string[] }> {
  const map = new Map<string, string[]>();
  for (const u of items) map.set(u.reason, [...(map.get(u.reason) ?? []), u.checkId]);
  return [...map.entries()].map(([reason, checks]) => ({ reason, checks }));
}

type PresentedCheck = ReturnType<typeof presentCheck>;

function CheckRow({ c, auditId }: { c: PresentedCheck; auditId: string }) {
  return (
    <li className={`r-check ${c.status}`} id={`check-${c.checkId}`}>
      <details>
        <summary>
          <span className="r-check-title">{c.catalog?.title ?? c.checkId}</span>
          <span className="r-measurement">{c.measurement}</span>
          <span className={`r-st ${c.status}`}>{STATUS_WORD[c.status]}</span>
        </summary>
        <div className="r-check-detail">
          Checked {reportDate(c.measuredAt)}
          <Link className="r-check-id" href={`/checks#${c.checkId}`}>{c.checkId}</Link>
          {c.evidence.map(ev => <Evidence key={ev.id} auditId={auditId} ev={ev} />)}
        </div>
      </details>
    </li>
  );
}

function PillarBlock({ p, checks, auditId }: { p: PillarSummary; checks: PresentedCheck[]; auditId: string }) {
  const mine = checks.filter((c) => c.pillar === p.pillar);
  const order: Record<string, number> = { fail: 0, warn: 1, pass: 2, info: 3, not_measured: 4, error: 5, not_applicable: 6 };
  mine.sort((a, b) => (order[a.status] ?? 9) - (order[b.status] ?? 9) || a.checkId.localeCompare(b.checkId));
  const gaps = p.unmeasured.length - p.notApplicable;
  return (
    <div className={`r-pillar ${p.state}`} id={`pillar-${p.pillar}`}>
      <div className="r-pillar-head">
        <span className="r-pillar-name">{p.label}</span>
        {p.state === "measured" ? (
          <span className="r-pillar-count">
            <b>{p.passed}</b> of {p.measured} measured checks passed
          </span>
        ) : (
          <span className="r-pillar-count none">Not measured</span>
        )}
        {p.state === "measured" && <Tally p={p} />}
        <span className="r-pillar-line">
          {p.state === "measured"
            ? `${p.failed + p.warned} to fix${gaps ? `, ${gaps} not measured` : ""}${p.notApplicable ? `, ${p.notApplicable} did not apply` : ""}`
            : pillarLine(p)}
        </span>
      </div>
      {p.unmeasured.length > 0 && (
        <div className="r-reasons">
          <p className="lbl">Why there is no result</p>
          <ul>
            {p.unmeasured.map((r) => {
              const check = mine.find(c => c.checkId === r.checkId);
              const detail = r.status === "info"
                ? check?.measurement
                : ((r.status === "not_applicable" ? "Does not apply to this site" : "Could not be measured") + ". " + r.reason).trim();
              return (
                <li key={r.checkId}>
                  <strong>{check?.catalog?.title ?? r.checkId}</strong>
                  {detail && ` — ${detail}`}
                </li>
              );
            })}
          </ul>
        </div>
      )}
      <details className="r-pillar-checks">
        <summary>
          <span className="r-show">Show all {p.total} checks</span>
          <span className="r-hide">Hide the checks</span>
        </summary>
        <ul className="r-checks">
          {mine.map((c) => (
            <CheckRow key={c.id} c={c} auditId={auditId} />
          ))}
        </ul>
      </details>
    </div>
  );
}

function FindingCard({ f, n, auditId }: { f: ReportFinding; n: number; auditId: string }) {
  const shown = f.check.evidence.slice(0, 2);
  const more = f.check.evidence.slice(2);
  return (
    <article className="r-finding" id={`f-${f.checkId}`}>
      <header className="r-f-head">
        <span className="r-f-num">{String(n).padStart(2, "0")}</span>
        <h3 className="r-f-title">{f.title}</h3>
        <span className={`sev ${f.severity}`}>{f.severity}</span>
      </header>

      <div className="r-f-block">
        <p className="lbl">What we measured</p>
        <p className="r-f-measured">{f.measured}</p>
        <p className="r-f-checked">
          Checked {reportDate(f.check.measuredAt)} by <Link href={`/checks#${f.checkId}`}>{f.checkId}</Link>
        </p>
      </div>

      <div className="r-f-block">
        <p className="lbl">The evidence</p>
        {shown.map((ev) => (
          <Evidence key={ev.id} auditId={auditId} ev={ev} />
        ))}
        {more.length > 0 && (
          <details className="r-more">
            <summary>{more.length} more piece{more.length === 1 ? "" : "s"} of evidence</summary>
            {more.map((ev) => (
              <Evidence key={ev.id} auditId={auditId} ev={ev} />
            ))}
          </details>
        )}
      </div>

      <div className="r-f-block">
        <p className="lbl">Why it matters</p>
        <p className="r-f-why">{f.why}</p>
      </div>

      <div className="r-f-block">
        <p className="lbl">The fix</p>
        <ol className="r-f-steps">
          {f.fix.map((s, i) => (
            <li key={i}>{s}</li>
          ))}
        </ol>
        {f.code && (
          <div className="r-code">
            <div className="r-code-head">
              <span>{f.code.file ?? f.code.lang}</span>
              <CopyButton text={f.code.body} />
            </div>
            <pre className="r-pre r-code-body">{f.code.body}</pre>
          </div>
        )}
      </div>

      <footer className="r-f-foot">
        {f.effortMinutes ? <span>About {f.effortMinutes} min</span> : null}
        {f.check.catalog?.doesNotProve && <span className="r-f-limit">What this does not prove: {f.check.catalog.doesNotProve}</span>}
        {f.docs && (
          <a href={f.docs} target="_blank" rel="noopener noreferrer">
            Reference
          </a>
        )}
      </footer>
    </article>
  );
}

export function EvidenceReport({ layer, report, viewerId, mode = "live" }: { layer?: React.ReactNode; report: Report; viewerId: string | null; mode?: "live" | "sample" }) {
  const sample = mode === "sample";
  const { audit, facts } = report;
  const requested = facts ? facts.pagesCrawled + facts.pagesUnread : 0;
  const { checks, pillars, findings, headline } = presentReport(report, sample);
  const measured = pillars.reduce((s, p) => s + p.measured, 0);
  const allPassed = measured > 0 && pillars.every(p => p.passed === p.measured);
  const total = pillars.reduce((s, p) => s + p.total, 0);
  // Checks in a not-measured pillar are explained on the pillar card; list the rest here.
  const unscored = new Set<string>(pillars.filter((p) => p.state === "not_measured").map((p) => p.pillar));
  const notMeasured = checks.filter((c) => (c.status === "not_measured" || c.status === "error") && !unscored.has(c.pillar));
  const homeReason = checks.find((c) => c.checkId === "search.no-viewport" && c.reason)?.reason?.replace(/ This check could not run; it is not a finding about the site\.$/, "");
  const isOwner = !!viewerId && viewerId === audit.userId;

  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          {!sample && isOwner && <DeleteReport id={audit.id} host={audit.host} scanned={reportDate(audit.createdAt)} />}
          <p className="lbl">{sample ? "Sample report: a real scan, unedited" : "Audit report"}</p>
          <h1 className="r-host">{audit.host}</h1>
          <p className="r-meta">
            <span>Scanned {reportDate(audit.createdAt)}</span>
            <span>from {report.fetchRegion === "local" ? "a development machine" : report.fetchRegion}</span>
            {report.durationMs != null && <span>in {(report.durationMs / 1000).toFixed(1)}s</span>}
            <span>engine {report.engineVersion}</span>
          </p>
          {headline && <p className="r-headline">{headline}</p>}
          <p className="r-summary">
            {measured === 0
              ? `None of the ${total} checks could run. ${homeReason ?? ""} Nothing here counts for or against the site.`
              : allPassed
                ? `${measured} of ${total} checks could be measured, and every one passed.`
                : `${measured} of ${total} checks could be measured. ${findings.length} finding${findings.length === 1 ? "" : "s"}, each with the response it came from.`}
          </p>
          {facts && facts.pagesUnread > 0 && (
            <p className="r-summary">
              {`Of ${requested} ${requested === 1 ? "page" : "pages"} requested, ${facts.pagesCrawled} ${facts.pagesCrawled === 1 ? "was" : "were"} read and ${facts.pagesUnread} could not be read.`}
            </p>
          )}
          {sample ? (
            <div className="r-head-actions">
              <Link className="btn on-ink" href="/#audit">Run this on your site</Link>
              <Link className="btn ghost" href="/website-audit-report-example">See this report explained line by line</Link>
            </div>
          ) : (
            <div className="r-head-actions">
              <ShareControl auditId={audit.id} isOwner={isOwner} initialPublic={audit.isPublic} />
              {isOwner && <EmailReportButton auditId={audit.id} />}
            </div>
          )}
        </div>
      </section>

      <Verdicts checks={checks} />
      <BusinessSection business={report.business} />
      <StartHere items={findings.slice(0, 3).map(f => ({
        anchor: `f-${f.checkId}`, title: f.title, fix: f.fix[0],
      }))} />
      <section className="r-band alt" id="findings">
        <div className="wrap">
          <div className="r-section-head">
            <h2>{findings.length ? "What to fix, most serious first" : allPassed ? "All measured checks passed" : "No verified findings"}</h2>
            <p>
              {findings.length
                ? "Every finding shows what we measured, the stored response it came from, and the fix."
                : allPassed
                  ? `Every one of the ${measured} checks we could measure passed. The pillars above list each one with its evidence.`
                  : "Review the checks above to see what we could measure and what prevented the other checks from running."}
            </p>
          </div>
          {findings.map((f, i) => (
            <FindingCard key={f.id} f={f} n={i + 1} auditId={audit.id} />
          ))}
        </div>
      </section>

      {layer}

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>All checks and evidence</h2>
            <p>
              A pillar shows how many of its measured checks passed. With fewer than {MIN_MEASURED} measured checks it shows
              &ldquo;not measured&rdquo; and why, never a score. Open one to see every check and what it read.
            </p>
          </div>
          <div className="r-pillars">
            {pillars.map((p) => (
              <PillarBlock key={p.pillar} p={p} checks={checks} auditId={audit.id} />
            ))}
          </div>
        </div>
      </section>

      {notMeasured.length > 0 && (
        <section className="r-band" id="not-measured">
          <div className="wrap">
            <div className="r-section-head">
              <h2>What else we could not measure</h2>
              <p>
                These checks, in pillars that were measured, did not produce a result on this scan. None of them is counted for or
                against the site, and none of them is a finding.
              </p>
            </div>
            <ul className="r-nm">
              {groupReasons(notMeasured.map((c) => ({ checkId: c.checkId, status: c.status, reason: c.reason ?? "" }))).map((g) => (
                <li key={g.reason}>
                  {g.reason && <p>{g.reason}</p>}
                  <p className="r-nm-checks">
                    {g.checks.map((id) => (
                      <Link key={id} href={`/checks#${id}`}>
                        {checks.find((c) => c.checkId === id)?.catalog?.title ?? id}
                      </Link>
                    ))}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </section>
      )}

      <section className="r-band end">
        <div className="wrap r-end">
          <p>
            Every check, what it reads and what it does not prove is listed in the public <Link href="/checks">check catalogue</Link>.
          </p>
          <div className="r-end-actions">
            {sample ? (
              <Link className="btn" href="/#audit">Run this on your site</Link>
            ) : (
              <>
                {isOwner && <RerunButton url={audit.url} />}
                <Link className="btn ghost" href="/dashboard">
                  Back to dashboard
                </Link>
              </>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
