"use client";

import { useState } from "react";

/**
 * The report's shareable link. The owner chooses whether the link opens for
 * anyone; until they do, the control says plainly that only they can open it.
 */
export function ShareControl({ auditId, isOwner, initialPublic }: { auditId: string; isOwner: boolean; initialPublic: boolean }) {
  const [isPublic, setPublic] = useState(initialPublic);
  const [state, setState] = useState<"idle" | "busy" | "copied" | "error">("idle");
  const [message, setMessage] = useState("");

  const url = typeof window === "undefined" ? `/audit/${auditId}` : `${window.location.origin}/audit/${auditId}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setState("copied");
      setMessage(isPublic ? "Link copied. Anyone with it can open this report." : "Link copied. Only you can open it while the report is private.");
    } catch {
      setState("error");
      setMessage(`Copy this link: ${url}`);
    }
  }

  async function toggle() {
    setState("busy");
    setMessage("");
    try {
      const res = await fetch(`/api/audit/${auditId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ isPublic: !isPublic }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data?.isPublic !== "boolean") throw new Error(data?.error ?? "The setting did not change.");
      setPublic(data.isPublic);
      setState("idle");
      setMessage(data.isPublic ? "Anyone with the link can now open this report." : "The report is private again.");
    } catch (err) {
      setState("error");
      setMessage(err instanceof Error ? err.message : "The setting did not change.");
    }
  }

  return (
    <div className="r-share">
      <div className="r-share-row">
        <button type="button" className="btn ghost on-dark" onClick={() => void copy()}>
          {state === "copied" ? "Link copied" : "Copy the report link"}
        </button>
        {isOwner && (
          <button type="button" className="btn ghost on-dark" onClick={() => void toggle()} disabled={state === "busy"} aria-pressed={isPublic}>
            {state === "busy" ? "Saving..." : isPublic ? "Make it private" : "Let anyone with the link open it"}
          </button>
        )}
      </div>
      <p className="r-share-note" aria-live="polite">
        {message || (isPublic ? "Public: anyone with the link can open this report." : "Private: only you can open this report.")}
      </p>
    </div>
  );
}
