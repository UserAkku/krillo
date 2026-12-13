"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { PillarSummary } from "@/lib/engine/pillar";

export interface HeroSample {
  host: string;
  createdAtLabel: string;
  pillars: PillarSummary[];
  measured: string;
  sources: string[];
}

function Panel({ sample }: { sample: HeroSample }) {
  const [detail, show] = useState(false);
  return (
    <article data-ui="report" className="kl-report">
      <header>
        <div>
          <small>Sample report</small>
          <strong className="kl-host">{sample.host}</strong>
        </div>
        <time>{sample.createdAtLabel}</time>
      </header>
      <div className="kl-tabs">
        <button aria-pressed={!detail} onClick={() => show(false)}>
          Overview
        </button>
        <button aria-pressed={detail} onClick={() => show(true)}>
          Title evidence
        </button>
      </div>
      <div className="kl-stack">
        <div aria-hidden={detail}>
          {sample.pillars.map((p) => {
            const measured = p.measured >= 3 && p.state === "measured";
            return (
              <div className="kl-row" key={p.pillar}>
                <strong>{p.label}</strong>
                <span>
                  {measured ? `${p.passed} of ${p.measured} measured checks passed` : "not measured"}
                </span>
                {measured && (
                  <div aria-hidden="true">
                    {Array.from({ length: p.measured }, (_, i) => (
                      <i key={i} data-pass={i < p.passed} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div aria-hidden={!detail}>
          <h3>Duplicate page titles</h3>
          <p>{sample.measured}</p>
          {sample.sources.map((source) => (
            <div className="kl-source" key={source}>
              {source}
            </div>
          ))}
        </div>
      </div>
      <a href="/sample">Open the full report ↗</a>
    </article>
  );
}

export function Hero({ sample, checkCount }: { sample: HeroSample; checkCount: number }) {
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
          signal: AbortSignal.timeout(90000),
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
        setError(
          err instanceof Error && err.name === "TimeoutError"
            ? "The audit timed out. Check My audits before trying again."
            : err instanceof Error
              ? err.message
              : "The audit did not run",
        );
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
    void run(String(new FormData(event.currentTarget).get("url") ?? "").trim());
  }

  return (
    <section className="kl" id="audit">
      <div className="wrap">
        <nav aria-label="Main">
          <a className="kl-skip" href="#audit-url">
            Skip to audit
          </a>
          <a className="kl-brand" href="/">krillo</a>
          <a href="/checks">{checkCount} checks</a>
          <a className="kl-wide" href="/sample">
            View report
          </a>
          <a className="kl-wide" href="#faq">
            FAQ
          </a>
          <a href="/dashboard">My audits ↗</a>
        </nav>
        <div className="hero-text kl-intro">
          <div>
            <h1>
              Website audit.
              <br />
              Find the gaps.
            </h1>
            <p>
              {checkCount} checks cover search, AI visibility, speed and trust. See what failed and how to
              verify each fix.
            </p>
            <form onSubmit={submit}>
              <label htmlFor="audit-url">Website address</label>
              <div className="kl-field">
                <input
                  id="audit-url"
                  name="url"
                  type="text"
                  required
                  maxLength={2048}
                  inputMode="url"
                  autoComplete="url"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="yourdomain.com"

                  value={url}
                  onChange={(e) => setUrl(e.target.value.replace(/^\s*https?:\/\//i, ""))}
                />
              </div>
              <button type="submit" disabled={busy}>
                {busy ? "Running audit…" : "Run the audit"}
              </button>
              <div role="status">{error}</div>
            </form>
          </div>
          <Panel sample={sample} />
        </div>
      </div>
    </section>
  );
}

export function Command() {
  const command = "npm ci && npx tsx scripts/scan.ts nodejs.org";
  const [message, setMessage] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(command);
      setMessage("Copied");
    } catch {
      setMessage("Select the command to copy it manually.");
    }
    setTimeout(() => setMessage(""), 3500);
  }
  return (
    <>
      <div className="kl-command" data-ui="command">
        <code>{command}</code>
        <button onClick={copy}>Copy command</button>
      </div>
      <div role="status">{message}</div>
    </>
  );
}
