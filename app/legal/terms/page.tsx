import Link from "next/link";
import { Operator } from "@/components/shared/Operator";

export const metadata = {
  title: "Terms of use",
  description: "Rules for website audits, accounts, digital delivery and paid plans on Krillo.",
  alternates: { canonical: "/legal/terms" },
};
export default function Terms() {
  return (
    <section className="commerce reading">
      <div className="wrap">
        <p className="lbl">Updated 13 December 2026</p>
        <h1>Terms of use</h1>
        <Operator />
        <h2>What Krillo measures</h2>
        <p>
          Krillo checks public pages for issues with search, speed, trust and AI visibility. A report
          describes what the scanner could measure at the time of the audit. Results can change. Krillo
          cannot guarantee a ranking, traffic, an AI citation or a secure website.
        </p>
        <h2>Your account and permission to scan</h2>
        <p>
          You may only scan a site you own or are authorised to test. That permission must cover every
          scheduled scan. Stop monitoring if your permission ends. Do not bypass access controls, overload a
          site, evade usage limits or submit private links or credentials.
        </p>
        <p>
          Use an email address you control. Keep sign-in codes private and contact us if someone uses your
          account without permission. We may restrict access to prevent misuse or protect other users.
        </p>
        <h2>Plans, payment and delivery</h2>
        <p>
          Free audits include the measurements, evidence and fixes. Krillo Report is a one-time purchase for
          one audit. It keeps the report until you delete it and adds comparisons with later scans.
          Krillo Monitoring provides unlimited comparison history for one site and raises your daily limit to 100 scans. It renews monthly until you cancel.
        </p>
        <p>
          See <Link href="/pricing">pricing</Link> for availability. Checkout shows the amount, currency and
          applicable taxes before you pay. Dodo Payments is the merchant of record. It sells the paid
          service to you, processes payment, handles applicable taxes and appears on your statement.
        </p>
        <p>
          Delivery is digital. Access starts immediately when payment is confirmed. If access is missing,
          send your receipt reference through <Link href="/contact">Contact</Link>. See the{" "}
          <Link href="/legal/refund">refund and cancellation policy</Link> for deadlines and how to cancel.
        </p>
        <h2>Responsibility and governing law</h2>
        <p>
          Review fixes and back up your site before making changes. To the extent permitted by law, Akhilesh
          Kumar is not liable for indirect losses or lost profits arising from use of Krillo. Indian law
          governs these terms. Any mandatory consumer rights where you live remain in force.
        </p>
      </div>
    </section>
  );
}
