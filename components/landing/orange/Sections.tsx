import Link from "next/link";
import { CHECKS, FAQ, STEPS } from "@/lib/landing-copy";

export function Steps() {
  return (
    <>
      <div className="card-grid three">
        {STEPS.map((s) => (
          <div className="card" key={s.n}>
            <div className="n">{s.n}</div>
            <h3>{s.h}</h3>
            <p>{s.p}</p>
          </div>
        ))}
      </div>
      <p className="sec-note">
        Free tools stop at a score. Every finding here carries its evidence and the fix, ordered by what it costs you to
        leave it.
      </p>
    </>
  );
}

export function Checks() {
  return (
    <div className="card-grid four">
      {CHECKS.map((c) => (
        <div className="card" key={c.n}>
          <div className="n">{c.n}</div>
          <h3>{c.h}</h3>
          <p>{c.p}</p>
          <ul>
            {c.items.map((i) => (
              <li key={i}>{i}</li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

export function Proof({ host }: { host: string }) {
  return (
    <section className="sec" id="proof">
      <div className="wrap">
        <div className="sec-head">
          <span className="lbl">The evidence</span>
          <h2>A real audit, unedited.</h2>
          <p className="sub">
            This is {host}, run through the same engine you would use. Every count on the card opens to the checks behind it,
            and every finding on the report carries the response it came from and its fix.
          </p>
        </div>
        <div className="proof-row">
          <Link className="btn" href="/sample">
            Read the sample report
          </Link>
        </div>
      </div>
    </section>
  );
}

export function Monitoring() {
  return (
    <section className="sec" id="monitoring">
      <div className="wrap">
        <div className="sec-head">
          <span className="lbl">Weekly monitoring</span>
          <h2>Know before your traffic does.</h2>
          <p className="sub">One audit answers today. Monitoring answers every Monday, and only writes when something breaks.</p>
        </div>
        <div className="card ink center">
          <p className="card-lede">
            Monitoring runs on your Krillo account, so each week&apos;s report lands in your dashboard as well as your inbox.
          </p>
          <Link className="btn on-ink" href="/login">
            Sign in to watch a site
          </Link>
        </div>
      </div>
    </section>
  );
}

export function Faq() {
  return (
    <section className="sec" id="faq">
      <div className="wrap">
        <div className="sec-head">
          <span className="lbl">Questions</span>
          <h2>Straight answers.</h2>
        </div>
        <div className="faq-list">
          {FAQ.map((f) => (
            <details className="faq-item" key={f.q}>
              <summary>
                {f.q}
                <span className="caret">&rsaquo;</span>
              </summary>
              <p>{f.a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

export function Closing() {
  return (
    <section className="closing">
      <div className="wrap">
        <h2>Free to run. Free to fix. Pay to watch.</h2>
        <p className="sub">Sign in, paste your address, and the report is yours to keep.</p>
        <Link className="btn" href="#audit">
          Run a free audit
        </Link>
      </div>
    </section>
  );
}
