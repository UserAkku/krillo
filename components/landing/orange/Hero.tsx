"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { AuditResult } from "@/lib/engine/types";

function pillarClass(score: number): string {
  return score >= 75 ? "good" : score >= 45 ? "mid" : "bad";
}

function Panel({ result }: { result: AuditResult | null }) {
  if (!result) {
    return (
      <div className="panel">
        <div className="panel-head">
          <div>
            <div className="lbl">Leak score</div>
            <div className="score">
              --<small>/100</small>
            </div>
          </div>
          <div className="panel-right">
            <div className="host">waiting for a real audit</div>
          </div>
        </div>
        <p style={{ marginTop: 16, fontSize: 13, opacity: 0.6 }}>
          Run an audit above and the result appears here.
        </p>
      </div>
    );
  }
  const top = result.top.slice(0, 3);
  return (
    <div className="panel">
      <div className="panel-head">
        <div>
          <div className="lbl">Leak score</div>
          <div className="score">
            {result.score}
            <small>/100</small>
          </div>
        </div>
        <div className="panel-right">
          <div className="lbl">{result.findings.length} findings</div>
          <div className="sub">
            {result.grade} &middot; {result.facts.pagesCrawled} pages crawled
          </div>
        </div>
      </div>
      <div className="ev-grid">
        <div className="pillars">
          {result.pillars.map((p) => (
            <div className="pillar" key={p.pillar}>
              <div className="lbl">{p.label}</div>
              <div className={`v ${pillarClass(p.score)}`}>{p.score}</div>
            </div>
          ))}
        </div>
        <div className="fixcol">
          {top.map((f, i) => (
            <div className="fix" key={f.id}>
              <span className="rank">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <b>{f.title}</b>
                <span className="d">{f.why.split(". ")[0].replace(/\.$/, "")}.</span>
              </div>
              <span className="tag">{f.effortMinutes} MIN</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Hero({ sample }: { sample: AuditResult | null }) {
  const [url, setUrl] = useState("");
  const [result, setResult] = useState<AuditResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const resumed = useRef(false);

  const run = useCallback(
    async (target: string) => {
      if (!target.trim()) {
        setError("Type the address first.");
        return;
      }
      setError("");
      setBusy(true);
      try {
        const res = await fetch("/api/scan", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ url: target }),
        });
        const data = await res.json();
        if (res.status === 401) {
          router.push(`/login?next=${encodeURIComponent(`/?u=${encodeURIComponent(target)}`)}`);
          return;
        }
        if (!res.ok) throw new Error(data?.error ?? "The audit did not run");
        setResult(data as AuditResult);
        // The scan is done and saved; take the user to the report instead of
        // leaving them on the landing page with nothing to show for it.
        if (data?.auditId) {
          // Hard navigation on purpose: a client-side route change into
          // /audit/[id] throws in the browser, while a fresh load of the same
          // URL renders the report. Keep the user's outcome working.
          window.location.assign(`/audit/${data.auditId}`);
          return;
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "The audit did not run");
      } finally {
        setBusy(false);
      }
    },
    [router],
  );

  useEffect(() => {
    if (resumed.current) return;
    const param = new URLSearchParams(window.location.search).get("u");
    if (!param) return;
    resumed.current = true;
    setUrl(param);
    window.history.replaceState(null, "", window.location.pathname + "#audit");
    void run(param);
  }, [run]);

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    void run(url);
  }

  return (
    <section className="wrap hero" id="audit">
      <div className="hero-grid">
      <div className="hero-copy">
        <h1>
          Your site is leaking customers. <em>Find where.</em>
        </h1>
        <p className="lede">Krillo finds what your site leaks, in under a minute.</p>
        <form onSubmit={submit} noValidate>
          <label className="lbl action-label" htmlFor="audit-url">
            Your website
          </label>
          <div className="action">
            <span className="prefix" aria-hidden="true">
              https://
            </span>
            <input
              id="audit-url"
              name="url"
              type="text"
              inputMode="url"
              autoComplete="url"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="yourdomain.com"
              aria-label="Your website address"
              value={url}
              onChange={(e) => setUrl(e.target.value.replace(/^\s*https?:\/\//i, ""))}
            />
            <button className="btn" type="submit" disabled={busy}>
              {busy ? "Running" : "Run the audit"}
            </button>
          </div>
        </form>
        <div className="err" role="alert">
          {error}
        </div>
        <div className="meta">
          <span>38 checks</span>
          <span>Under a minute</span>
          <span>Free to run</span>
        </div>
      </div>
      <div className="evidence">
        <div className="evidence-top">
          <span className="lbl">The report you get</span>
          <span className="lbl evidence-note">
            {result
              ? `A real audit of ${result.host}`
              : sample
                ? `A real audit of ${sample.host}`
                : "Run one above to see it"}
          </span>
        </div>
        <Panel result={result ?? sample} />
      </div>
      </div>
    </section>
  );
}
