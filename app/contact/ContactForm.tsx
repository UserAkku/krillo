"use client";
import { useState } from "react";

export function ContactForm() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [isPending, setIsPending] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState("");
  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setIsPending(true);
    setError("");
    setSuccess(false);

    try {
      // Web3Forms takes form submissions from the browser on the free plan.
      const key = process.env.NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY ?? "";
      if (!key) throw new Error("The form is not connected yet. Email us instead.");
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: key,
          subject: `Krillo support: ${subject}`,
          from_name: name,
          replyto: email,
          name,
          email,
          topic: subject,
          message,
          botcheck: false,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.success) throw new Error(data?.message || "Failed to send message");
      setSuccess(true);
      setName("");
      setEmail("");
      setSubject("");
      setMessage("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Please email us instead.");
    } finally {
      setIsPending(false);
    }
  }

  if (!process.env.NEXT_PUBLIC_WEB3FORMS_ACCESS_KEY) return null;
  return (
    <form onSubmit={handleSubmit}>
      <label>
        Your name
        <input required value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label>
        Email address
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </label>
      <label>
        Subject
        <input required value={subject} onChange={(e) => setSubject(e.target.value)} />
      </label>
      <label>
        Message
        <textarea rows={5} required value={message} onChange={(e) => setMessage(e.target.value)} />
      </label>
      <button className="btn" disabled={isPending}>
        {isPending ? "Sending…" : "Send message"}
      </button>
      {success && <p role="status">Message sent.</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  );
}
