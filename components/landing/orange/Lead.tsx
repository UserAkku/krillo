"use client";

import { useState } from "react";

const CONTACT = "akhileshkumaroffical@gmail.com";
const WEB3FORMS_KEY = process.env.NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY ?? "";

export function Lead() {
  const [form, setForm] = useState({ name: "", email: "", phone: "", siteUrl: "", company: "" });
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  const [error, setError] = useState("");

  function update(key: keyof typeof form, value: string) {
    setForm((f) => ({ ...f, [key]: value }));
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (state === "busy") return;

    const name = form.name.trim();
    const email = form.email.trim();
    const phone = form.phone.trim();

    if (name.length < 2) {
      setError("Tell us your name.");
      return;
    }
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) {
      setError("That email does not look right.");
      return;
    }
    if (phone.replace(/\D/g, "").length < 7) {
      setError("That phone number looks short.");
      return;
    }
    if (!WEB3FORMS_KEY) {
      setError(`The form is not connected yet. Email us at ${CONTACT}.`);
      return;
    }

    setError("");
    setState("busy");
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: WEB3FORMS_KEY,
          subject: `Krillo lead: ${name}`,
          from_name: name,
          replyto: email,
          name,
          email,
          phone,
          site: form.siteUrl.trim() || "not given",
          source: "krillo.tech landing page",
          botcheck: false,
        }),
      });
      const data = (await res.json().catch(() => null)) as { success?: boolean; message?: string } | null;
      if (!res.ok || !data?.success) {
        throw new Error(data?.message || "Could not send that");
      }
      setState("done");
    } catch (err) {
      setError(
        `${err instanceof Error && err.message ? err.message : "Could not send that"}. Try again, or email ${CONTACT}.`,
      );
      setState("idle");
    }
  }

  return (
    <section className="band ink" id="rank">
      <div className="wrap wait-grid">
        <div>
          <div className="lbl">Done measuring?</div>
          <h2 style={{ marginTop: 10 }}>Want your site to rank better?</h2>
          <p>Tell us where to reach you. We look at the site, then come back with what we would change and in what order.</p>
          <p style={{ marginTop: 18 }}>
            Would rather just email?{" "}
            <a href={`mailto:${CONTACT}`} style={{ textDecoration: "underline" }}>
              {CONTACT}
            </a>
          </p>
        </div>
        <div>
          {state === "done" ? (
            <div className="wl-ok" role="status">
              <div className="big">Got it.</div>
              <p>We have your details. A reply comes to {form.email || "your inbox"}.</p>
            </div>
          ) : (
            <form className="wl-form" onSubmit={submit} noValidate>
              <label className="field">
                <input
                  name="name"
                  placeholder="Your name"
                  autoComplete="name"
                  aria-label="Your name"
                  required
                  value={form.name}
                  onChange={(e) => update("name", e.target.value)}
                />
              </label>
              <label className="field">
                <input
                  name="email"
                  type="email"
                  placeholder="you@company.com"
                  autoComplete="email"
                  aria-label="Email address"
                  required
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                />
              </label>
              <label className="field">
                <input
                  name="phone"
                  type="tel"
                  placeholder="Phone number"
                  autoComplete="tel"
                  aria-label="Phone number"
                  required
                  value={form.phone}
                  onChange={(e) => update("phone", e.target.value)}
                />
              </label>
              <label className="field">
                <input
                  name="siteUrl"
                  placeholder="yoursite.com (optional)"
                  inputMode="url"
                  autoCapitalize="none"
                  aria-label="Your website, optional"
                  value={form.siteUrl}
                  onChange={(e) => update("siteUrl", e.target.value)}
                />
              </label>
              <input
                name="company"
                tabIndex={-1}
                autoComplete="off"
                aria-hidden="true"
                value={form.company}
                onChange={(e) => update("company", e.target.value)}
                style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
              />
              <button className="btn on-ink" type="submit" style={{ flex: "1 1 100%" }} disabled={state === "busy"}>
                {state === "busy" ? "Sending" : "Send my details"}
              </button>
            </form>
          )}
          <div className="err" role="alert">
            {error}
          </div>
        </div>
      </div>
    </section>
  );
}
