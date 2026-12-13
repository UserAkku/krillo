import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Refund policy",
  description: "Krillo is free to use: no paid plan, no subscription and no checkout, so there is nothing to cancel.",
  alternates: { canonical: "/legal/refund" },
};

export default function RefundPolicy() {
  return (
    <section className="band legal">
      <div className="wrap legal-wrap">
      <h1 className="legal-title">Refund Policy</h1>
      <div className="legal-body">
        <p className="legal-updated">Last updated: 13 December 2026</p>

        <h2 className="legal-h">1. There is nothing to pay for</h2>
        <p>Krillo is free to use. There is no paid plan, no subscription and no checkout, so there is nothing to cancel and nothing to refund.</p>

        <h2 className="legal-h">2. If a paid plan launches</h2>
        <p>If we introduce a paid plan, this page will state the price, the billing period and the refund terms before anything is charged. We will not take a payment under terms that are not published here first.</p>

        <h2 className="legal-h">3. Questions</h2>
        <p>To ask about billing or this policy, write to us at: <a href="mailto:akhileshkumaroffical@gmail.com" className="legal-link">akhileshkumaroffical@gmail.com</a></p>
      </div>
    </div>
    </section>
  );
}
