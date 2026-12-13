import Link from "next/link";

export function PrivateReport({ id }: { id: string }) {
  const next = encodeURIComponent(`/audit/${id}`);
  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          <p className="lbl">Audit report</p>
          <h1 className="r-host">This report is private.</h1>
          <p className="r-summary">
            This link is valid, but the report belongs to a Krillo account. Sign in with the account that ran the audit to open it.
          </p>
          <div className="r-head-actions">
            <Link className="btn on-ink" href={`/login?next=${next}`}>Sign in to open it</Link>
            <Link className="btn ghost on-dark" href="/#audit">Run your own audit</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
