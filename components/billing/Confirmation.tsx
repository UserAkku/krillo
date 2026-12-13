"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
export function Confirmation({ query }: { query: string }) {
  const [audit, setAudit] = useState<string | null>(null);
  const [received, setReceived] = useState(false);
  const [pending, setPending] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    let checking = false;
    setReceived(false);
    setAudit(null);
    setPending(false);
    const interval = setInterval(async () => {
      if (checking) return;
      checking = true;
      try {
        const response = await fetch("/api/billing/me?" + query, {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;
        const data = await response.json();
        if (data.received && !controller.signal.aborted) setReceived(true);
        if (data.confirmedAuditId && !controller.signal.aborted) {
          clearInterval(interval);
          clearTimeout(deadline);
          setAudit(data.confirmedAuditId);
        }
      } catch {
        /* Retry until the confirmation deadline. */
      } finally {
        checking = false;
      }
    }, 2000);
    const deadline = setTimeout(() => {
      clearInterval(interval);
      controller.abort();
      setPending(true);
    }, 60000);
    return () => {
      controller.abort();
      clearInterval(interval);
      clearTimeout(deadline);
    };
  }, [query]);
  if (audit)
    return (
      <>
        <h1>Your report is unlocked</h1>
        <Link href={`/audit/${audit}`} className="btn">
          View report
        </Link>
      </>
    );
  return pending ? (
    <>
      <h1>Still confirming</h1>
      <p>
        {received
          ? "We have your payment and are still confirming access."
          : "We’re still confirming your payment."}{" "}
        This can take a minute. Check your email for a Dodo Payments receipt.
      </p>
      <Link href="/billing" className="btn">
        Check billing
      </Link>
    </>
  ) : (
    <h1 role="status">Confirming your payment…</h1>
  );
}
