import Link from "next/link";

export default function NotFound() {
  return (
    <section className="band legal">
      <div className="wrap legal-wrap">
        <p className="lbl">404</p>
        <h1 className="legal-title">That page is not here.</h1>
        <p className="legal-lead">
          The link may be old, or the report may belong to another account. Nothing is lost: every report you have run is on your dashboard.
        </p>
        <div className="legal-actions">
          <Link className="btn" href="/#audit">Run an audit</Link>
          <Link className="btn ghost" href="/dashboard">Your dashboard</Link>
        </div>
      </div>
    </section>
  );
}
