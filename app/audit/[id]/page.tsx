import type { Metadata } from "next";
import { DeleteReport } from "@/components/report/DeleteReport";
import Link from "next/link";
import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { getAuditForViewer } from "@/lib/audit-access";
import { loadEvidenceReport } from "@/lib/report/load";
import { EvidenceReport } from "@/components/report/EvidenceReport";
import { LegacyReport } from "@/components/report/LegacyReport";
import { reportDate } from "@/lib/report/load";

/**
 * A report is one site's data, not a page for a search result. It stays
 * crawlable so this noindex is actually read, and it is never indexed.
 */
export const metadata: Metadata = {
  title: "Audit report",
  robots: { index: false, follow: false },
};

export default async function AuditPage({ params }: { params: { id: string } }) {
  const session = await auth();
  const viewerId = session?.user?.id ?? null;
  const audit = await getAuditForViewer(params.id, viewerId);
  if (!audit) notFound();

  // Scans run to completion inside the request that starts them, so a row that
  // is not complete never finished. Say so; never show a progress bar that
  // cannot move.
  if (audit.status !== "complete") {
    return (
      <div className="report r2">
        <section className="report-head">
          <div className="wrap">
            {viewerId && viewerId === audit.userId && <DeleteReport id={audit.id} host={audit.hostname} scanned={reportDate((audit.jobStartedAt ?? audit.createdAt).toISOString())} />}
            <p className="lbl">Audit report</p>
            <h1 className="r-host">{audit.hostname}</h1>
            <p className="r-headline">This scan did not finish, so there is no report.</p>
            <p className="r-summary">
              Started {reportDate((audit.jobStartedAt ?? audit.createdAt).toISOString())}. Nothing was measured and nothing is
              stored for it. Run it again; it takes under a minute.
            </p>
            <div className="r-head-actions">
              <Link className="btn on-ink" href="/#audit">Run a new audit</Link>
              <Link className="btn ghost on-dark" href="/dashboard">Back to dashboard</Link>
            </div>
          </div>
        </section>
      </div>
    );
  }

  const report = await loadEvidenceReport(audit.id);
  if (report) return <EvidenceReport report={report} viewerId={viewerId} />;

  return (
    <LegacyReport
      isOwner={!!viewerId && viewerId === audit.userId}
      audit={{
        id: audit.id,
        hostname: audit.hostname,
        url: audit.url,
        createdAt: audit.createdAt.toISOString(),
        issues: audit.issues.map((i) => ({ id: i.id, severity: i.severity, title: i.title, description: i.description, fixSuggestion: i.fixSuggestion, category: i.category })),
      }}
    />
  );
}
