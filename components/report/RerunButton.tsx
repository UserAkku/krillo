"use client";

import { useState } from "react";

/** Runs a fresh scan of the same site and opens it. Errors stay on screen with the reason. */
export function RerunButton({ url, className = "btn" }: { url: string; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/audit", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        window.location.assign(`/login?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      if (!res.ok || !data?.auditId) throw new Error(data?.error ?? "The audit did not run.");
      window.location.assign(`/audit/${data.auditId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "The audit did not run.");
      setBusy(false);
    }
  }
  return (
    <div className="r-rerun">
      <button type="button" className={className} onClick={() => void run()} disabled={busy}>
        {busy ? "Running the audit, about a minute" : "Run a new audit"}
      </button>
      {error && <p className="r-err" role="alert">{error}</p>}
    </div>
  );
}
