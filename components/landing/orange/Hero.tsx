"use client";

import { useState } from "react";
export function Hero({ children, checkCount }: { children: React.ReactNode; checkCount: number }) {
  const [url, setUrl] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [limited, setLimited] = useState(false);

  async function run(target: string) {
    if (!target.trim()) {
      setError("Type the address first.");
      return;
    }
    setError("");
    setLimited(false);
    setBusy(true);
    try {
      const res = await fetch("/api/scan", {
        method: "POST",
        signal: AbortSignal.timeout(90000),
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: target }),
      });
      const data = await res.json();
      setLimited(res.status === 429 && data.anonymous);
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
          ? "The audit timed out. We could not confirm whether a report was saved."
          : err instanceof Error
            ? err.message
            : "The audit did not run",
      );
    } finally {
      setBusy(false);
    }
  }

  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    void run(String(new FormData(event.currentTarget).get("url") ?? "").trim());
  }

  return (
    <section className="audit-intro" id="audit">
      <div className="wrap">
        <div>
          <h1>Find what’s broken on your website and what to fix first.</h1>
          <p>
            Krillo runs {checkCount} checks for site owners and developers, then shows what went wrong, the evidence and how to fix it.
          </p>
          <form onSubmit={submit}>
            <label htmlFor="audit-url">Website address</label>
            <div className="url-field">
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
            <div role="status">
              {error}
              {limited && (
                <>
                  {" "}
                  <a href="/login">Sign in</a>
                </>
              )}
            </div>
          </form>
          <p className="permission">You may only scan a site you own or are authorised to test.</p>
        </div>
        {children}
      </div>
    </section>
  );
}

export function Command() {
  const command = "npm ci && npx tsx scripts/scan.ts yourdomain.com";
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
