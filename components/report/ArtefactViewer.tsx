"use client";

import { useState } from "react";

type Artefact = {
  url: string;
  finalUrl: string | null;
  method: string | null;
  userAgent: string | null;
  status: number | null;
  headers: Record<string, string>;
  bytes: number | null;
  sha256: string | null;
  fetchedAt: string;
  fetchRegion: string | null;
  fetchMs: number | null;
  redirects: string[];
  error: string | null;
  note: string | null;
  body: string;
  bodyShownChars: number;
  bodyStoredChars: number;
  truncatedAtCapture: boolean;
};

type State = { s: "idle" } | { s: "loading" } | { s: "error"; message: string } | { s: "ready"; a: Artefact };

/**
 * Opens the stored response a piece of evidence came from, in place, so the
 * reader never loses their position in the report. It loads on first open and
 * every state is designed: loading has a time limit, and an error says what
 * happened and offers a retry.
 */
export function ArtefactViewer({ auditId, artefactId, label }: { auditId: string; artefactId: string; label: string }) {
  const [state, setState] = useState<State>({ s: "idle" });

  async function load() {
    setState({ s: "loading" });
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 15000);
    try {
      const res = await fetch(`/api/audit/${auditId}/artefact/${artefactId}`, { signal: ctrl.signal });
      if (!res.ok) throw new Error(res.status === 404 ? "This stored response is no longer available." : `The server answered ${res.status}.`);
      setState({ s: "ready", a: (await res.json()) as Artefact });
    } catch (err) {
      const aborted = err instanceof DOMException && err.name === "AbortError";
      setState({ s: "error", message: aborted ? "Loading took longer than 15 seconds." : err instanceof Error ? err.message : "It could not be loaded." });
    } finally {
      clearTimeout(timer);
    }
  }

  return (
    <details
      className="r-art"
      onToggle={(e) => {
        if ((e.currentTarget as HTMLDetailsElement).open && state.s === "idle") void load();
      }}
    >
      <summary>{label}</summary>
      <div className="r-art-body" aria-live="polite">
        {state.s === "loading" && <p className="r-art-note">Loading the stored response...</p>}
        {state.s === "error" && (
          <div className="r-art-err">
            <p>{state.message}</p>
            <button type="button" className="btn ghost sm" onClick={() => void load()}>
              Try again
            </button>
          </div>
        )}
        {state.s === "ready" && <ArtefactBody a={state.a} />}
      </div>
    </details>
  );
}

function ArtefactBody({ a }: { a: Artefact }) {
  const headerEntries = Object.entries(a.headers ?? {}).sort(([x], [y]) => x.localeCompare(y));
  const when = new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "medium", timeZone: "Asia/Kolkata" }).format(new Date(a.fetchedAt));
  return (
    <>
      <dl className="r-art-meta">
        <div><dt>Request</dt><dd>{a.method ?? "GET"} {a.url}</dd></div>
        {a.redirects?.length > 0 && <div><dt>Redirects</dt><dd>{[...a.redirects, a.finalUrl].join(" -> ")}</dd></div>}
        <div><dt>Answer</dt><dd>{a.status ? `HTTP ${a.status}` : `No response${a.error ? ` (${a.error})` : ""}`}{a.bytes != null ? `, ${a.bytes < 1024 ? `${a.bytes} bytes` : `${(a.bytes / 1024).toFixed(1)} KB`}` : ""}{a.fetchMs != null ? `, ${a.fetchMs} ms` : ""}</dd></div>
        <div><dt>Fetched</dt><dd>{when} IST, from {a.fetchRegion ?? "an unknown region"}</dd></div>
        {a.userAgent && <div><dt>As</dt><dd>{a.userAgent}</dd></div>}
        {a.sha256 && <div><dt>sha256</dt><dd>{a.sha256}</dd></div>}
      </dl>
      {a.note && <p className="r-art-note">{a.note}</p>}
      {headerEntries.length > 0 && (
        <>
          <p className="lbl">Response headers</p>
          <pre className="r-pre">{headerEntries.map(([k, v]) => `${k}: ${v}`).join("\n")}</pre>
        </>
      )}
      {a.bodyStoredChars > 0 ? (
        <>
          <p className="lbl">
            Body{a.bodyShownChars < a.bodyStoredChars ? `, first ${a.bodyShownChars.toLocaleString("en-US")} of ${a.bodyStoredChars.toLocaleString("en-US")} stored characters` : ""}
            {a.truncatedAtCapture ? " (the stored copy itself was capped at capture)" : ""}
          </p>
          <pre className="r-pre r-pre-body">{a.body}</pre>
        </>
      ) : (
        <p className="r-art-note">No body was stored for this request: only its status and headers were read.</p>
      )}
    </>
  );
}
