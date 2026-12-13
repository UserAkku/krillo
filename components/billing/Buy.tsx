"use client";
import { useState } from "react";
import type { Plan } from "@/lib/billing/plans";
export function Buy({
  plan,
  label,
  options,
  initial,
}: {
  plan: Plan;
  label: string;
  options: { value: string; label: string }[];
  initial?: string;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  return (
    <form
      onSubmit={async (e) => {
        e.preventDefault();
        const target = new FormData(e.currentTarget).get("target");
        setBusy(true);
        setError("");
        try {
          const res = await fetch("/api/billing/checkout", {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify({ plan, [plan === "report" ? "auditId" : "hostname"]: target }),
          });
          if (res.status === 401) {
            location.assign("/login?next=/pricing");
            return;
          }
          const data = await res.json();
          if (res.ok && data.checkoutUrl) {
            location.assign(data.checkoutUrl);
            return;
          }
          setError(data.error || "Checkout could not start. Try again.");
        } catch {
          setError("Checkout could not start. Try again.");
        }
        setBusy(false);
      }}
    >
      {options.length > 0 && (
        <label>
          {plan === "report" ? "Choose an audit" : "Choose a site"}
          <select name="target" defaultValue={initial}>
            {options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <button className="btn" disabled={busy}>
        {busy ? "Opening checkout…" : label}
      </button>
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
