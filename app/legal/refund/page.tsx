import Link from "next/link";
import { Operator } from "@/components/shared/Operator";
export const metadata = {
  title: "Refunds and cancellations",
  description: "How to cancel Krillo Monitoring and request a refund for a paid audit or subscription.",
  alternates: { canonical: "/legal/refund" },
};
export default function Refund() {
  return (
    <section className="commerce reading">
      <div className="wrap">
        <p className="lbl">Updated 13 December 2026</p>
        <h1>Refunds and cancellations</h1>
        <Operator />
        <h2>Krillo Report</h2>
        <p>
          Request a full refund within 14 days of your one-time purchase. Refunding a report removes the
          paid access for that purchase. The free findings and evidence stay
          available unless you delete the report.
        </p>
        <h2>Krillo Monitoring</h2>
        <p>
          Cancel at any time to stop renewal. Access continues until the end of the paid period. For your
          first monthly payment, request a full refund within seven days of purchase if no automatic scan
          has run. A refund ends the access covered by that payment.
        </p>
        <h2>How to ask</h2>
        <p>
          Open <Link href="/billing">Manage billing</Link> to reach the Dodo Payments customer portal, or{" "}
          <Link href="/contact">contact us</Link> with your purchase email, receipt reference and the site
          you paid for. Never send card details or sign-in codes. Dodo Payments, the merchant of record,
          processes approved refunds to the original payment method.
        </p>
        <h2>EU and UK customers</h2>
        <p>
          You generally have 14 days to withdraw from a distance purchase. For digital content delivered
          immediately, that right may end when delivery starts if you expressly consent at checkout and
          acknowledge losing the right. This does not limit the refund policy above or any mandatory rights
          for faulty services.
        </p>
      </div>
    </section>
  );
}
