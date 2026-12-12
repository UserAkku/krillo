"use client";

import { signIn } from "next-auth/react";
import { useState } from "react";
import { googleLoginAction } from "@/lib/actions";
import { useRouter } from "next/navigation";

/** Where to land after sign-in: the ?next= path when it is a local one, else the dashboard. */
function nextTarget(): string {
  if (typeof window === "undefined") return "/dashboard";
  const raw = new URLSearchParams(window.location.search).get("next") || "/dashboard";
  return raw.startsWith("/") && !raw.startsWith("//") ? raw : "/dashboard";
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<"email" | "code">("email");
  const [error, setError] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");

  async function handleSendOTP(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email) return;

    setIsPending(true);
    setError("");
    setSuccessMsg("");

    try {
      const res = await fetch("/api/auth/send-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || "Failed to send code");
      }

      setStep("code");
      setSuccessMsg("We sent a 6-digit code to your email.");
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsPending(false);
    }
  }

  async function handleVerifyOTP(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!code) return;

    setIsPending(true);
    setError("");

    try {
      const result = await signIn("credentials", {
        email,
        code,
        redirect: false,
      });

      if (result?.error) {
        throw new Error("Invalid or expired code");
      }

      router.push(nextTarget() as Parameters<typeof router.push>[0]);
      router.refresh();
    } catch (err: any) {
      setError(err.message);
      setIsPending(false);
    }
  }

  return (
    <section className="band signin-band">
      <div className="wrap signin">
        <p className="lbl">{step === "email" ? "Sign in or sign up" : "Verify your email"}</p>
        <h1 className="signin-title">{step === "email" ? "Enter the console." : "Enter the code."}</h1>
        <p className="sub">
          {step === "email"
            ? "No password. We send a six-digit code, or you use Google."
            : `We sent a six-digit code to ${email}.`}
        </p>

        {successMsg && <div className="notice ok">{successMsg}</div>}
        {error && <div className="notice bad">{error}</div>}

        {step === "email" ? (
          <form onSubmit={handleSendOTP} className="signin-form" noValidate>
            <label className="lbl action-label" htmlFor="signin-email">
              Your email
            </label>
            <div className="field">
              <input
                id="signin-email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>
            <button className="btn" type="submit" disabled={isPending}>
              {isPending ? "Sending the code" : "Continue with email"}
            </button>
          </form>
        ) : (
          <form onSubmit={handleVerifyOTP} className="signin-form" noValidate>
            <label className="lbl action-label" htmlFor="signin-code">
              Six-digit code
            </label>
            <div className="field">
              <input
                id="signin-code"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                placeholder="000000"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                maxLength={6}
                required
              />
            </div>
            <button className="btn" type="submit" disabled={isPending}>
              {isPending ? "Checking the code" : "Verify and log in"}
            </button>
            <button
              type="button"
              className="signin-alt"
              onClick={() => {
                setStep("email");
                setCode("");
                setSuccessMsg("");
                setError("");
              }}
            >
              Use a different email
            </button>
          </form>
        )}

        {step === "email" && (
          <>
            <div className="signin-or" aria-hidden="true">
              <span>or</span>
            </div>
            <form action={googleLoginAction}>
              <button className="btn ghost signin-google" type="submit">
                Continue with Google
              </button>
            </form>
          </>
        )}
      </div>
    </section>
  );
}
