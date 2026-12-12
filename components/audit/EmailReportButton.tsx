"use client";

import { useState } from "react";

/** Sends the stored report to the signed-in user's address. */
export function EmailReportButton({ auditId }: { auditId: string }) {
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const [message, setMessage] = useState("");

  async function send() {
    setState("busy");
    setMessage("");
    try {
      const res = await fetch(`/api/audit/${auditId}/email`, { method: "POST" });
      const data = (await res.json().catch(() => null)) as { success?: boolean; error?: string; to?: string } | null;
      if (!res.ok || !data?.success) throw new Error(data?.error ?? "Could not send it");
      setState("done");
      setMessage(data?.to ? `Sent to ${data.to}` : "Sent to your inbox");
    } catch (err) {
      setState("error");
      setMessage(err instanceof Error ? err.message : "Could not send it");
    }
  }

  return (
    <div className="email-report">
      <button type="button" className="btn ghost" onClick={send} disabled={state === "busy"}>
        {state === "busy" ? "Sending..." : state === "done" ? "Sent" : "Email me this report"}
      </button>
      {message && <span className={`email-report-note ${state === "error" ? "bad" : ""}`}>{message}</span>}
    </div>
  );
}
