import Link from "next/link";
import { CHECKS, FAQ, STEPS } from "@/lib/landing-copy";

export function Steps() {
  return (
    <div className="steps3">
      {STEPS.map((s) => (
        <div className="step-card" key={s.n}>
          <div className="n">{s.n}</div>
          <h3>{s.h}</h3>
          <p>{s.p}</p>
        </div>
      ))}
    </div>
  );
}

export function Checks() {
  return (
    <div className="grid3 four">
      {CHECKS.map((c) => (
        <div className="cell" key={c.n}>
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

export function Monitoring() {
  return (
    <section className="band ink wait" id="monitoring">
      <div className="wrap wait-grid">
        <div>
          <div className="lbl">Weekly monitoring</div>
          <h2 style={{ marginTop: 10 }}>Know before your traffic does.</h2>
          <p>Every Monday. One email, only when something breaks.</p>
        </div>
        <div>
          <p style={{ marginTop: 0 }}>
            Monitoring runs on your Krillo account, so the reports land in your dashboard as well as your inbox.
          </p>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 14 }}>
            <Link className="btn on-ink" href="/login">
              Sign in to watch a site
            </Link>
            <Link className="btn" href="/signup" style={{ background: "transparent", color: "var(--paper)", borderColor: "var(--paper)" }}>
              Create an account
            </Link>
          </div>
        </div>
      </div>
    </section>
  );
}

export function Faq() {
  return (
    <section className="band" id="faq">
      <div className="wrap">
        <div className="lbl">Questions</div>
        <h2 className="h2" style={{ marginTop: 10 }}>
          Straight answers.
        </h2>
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
        <p className="sub">Run an audit now, no account needed. Sign in when you want the history and the Monday email.</p>
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 18 }}>
          <Link className="btn" href="#audit">
            Run a free audit
          </Link>
          <Link className="btn" href="/login" style={{ background: "transparent", color: "var(--ink)" }}>
            Sign in
          </Link>
        </div>
      </div>
    </section>
  );
}
