"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { PillarSummary } from "@/lib/engine/pillar";

export interface HeroSample {
  host: string;
  createdAt: string;
  pillars: PillarSummary[];
  top: Array<{ id: string; title: string; why: string; effortMinutes: number | null }>;
}

/**
 * The card beside the form: a real scan, counted check by check, exactly as the
 * report counts it. There is no score on it, because the report has none.
 */
function Panel({ sample }: { sample: HeroSample | null }) {
  if (!sample) {
    return (
      <div className="panel">
        <p className="panel-empty">Run an audit and the report opens here: every pillar counted check by check, every finding with its evidence.</p>
      </div>
    );
  }
  return (
    <div className="panel">
      <div className="panel-head">
        <div>
          <div className="lbl">Sample report</div>
          <div className="panel-host">{sample.host}</div>
        </div>
        <div className="panel-right">
          <div className="sub">Scanned {new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(sample.createdAt))}</div>
        </div>
      </div>
      <div className="ev-grid">
        <div className="pillars">
          {sample.pillars.map((p) => (
            <div className="pillar" key={p.pillar}>
              <div className="lbl">{p.label}</div>
              <div className="v">{p.state === "measured" ? `${p.passed} of ${p.measured}` : "Not measured"}</div>
              <div className="t">{p.state === "measured" ? "checks passed" : "too few checks ran"}</div>
            </div>
          ))}
        </div>
        <div className="fixcol">
          {sample.top.map((f, i) => (
            <div className="fix" key={f.id}>
              <span className="rank">{String(i + 1).padStart(2, "0")}</span>
              <div>
                <b>{f.title}</b>
                <span className="d">{f.why.split(". ")[0].replace(/\.$/, "")}.</span>
              </div>
              {f.effortMinutes ? <span className="tag">{f.effortMinutes} MIN</span> : null}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function Hero({ sample, checkCount }: { sample: HeroSample | null; checkCount: number }) {
  const [url, setUrl] = useState("");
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
        // The scan is done and saved; the report is the product, so open it.
        // Hard navigation on purpose: a client-side route change into
        // /audit/[id] throws in the browser, while a fresh load renders.
        if (!data?.auditId) throw new Error("The audit ran but no report came back. Run it again.");
        window.location.assign(`/audit/${data.auditId}`);
        return;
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
          <span>{checkCount} checks</span>
          <span>Under a minute</span>
          <span>Free to run</span>
        </div>
      </div>
      <div className="evidence">
        <div className="evidence-top">
          <span className="lbl">The report you get</span>
          <span className="lbl evidence-note">
            {sample ? `A real audit of ${sample.host}` : "Run one above to see it"}
          </span>
        </div>
        <Panel sample={sample} />
      </div>
    </section>
  );
}
