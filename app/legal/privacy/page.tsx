import Link from "next/link";
import { Operator } from "@/components/shared/Operator";
export const metadata = {
  title: "Privacy policy",
  description: "How Krillo handles sign-in, audit evidence, payments and support requests.",
  alternates: { canonical: "/legal/privacy" },
};
export default function Privacy() {
  return (
    <section className="commerce reading">
      <div className="wrap">
        <p className="lbl">Updated 13 December 2026</p>
        <h1>Privacy policy</h1>
        <Operator />
        <h2>Accounts and audits</h2>
        <p>
          Krillo uses your email address, sign-in code or Google profile and a session cookie to
          authenticate you. A hashed network address helps enforce the anonymous scan limit. A browser
          cookie lets you claim an anonymous audit when you sign in.
        </p>
        <p>
          Krillo stores submitted URLs, scan times, measurements, findings and evidence such as response
          headers and page excerpts. These records support reports and comparisons. Avoid
          URLs containing passwords, tokens or personal information.
        </p>
        <h2>Sharing and retention</h2>
        <p>
          Anyone with a public report link can read the report and its evidence. Anonymous reports are
          public by link. Signed-in users can manage sharing and delete reports from My audits. Saved
          reports, including paid reports, remain available until deleted. Contact us to request deletion of
          an anonymous report.
        </p>
        <p>
          Account data is kept while you use the service. Support messages are used to resolve your request.
          Some billing and dispute records may need to be kept after deletion to meet legal obligations.
        </p>
        <h2>Payments and service providers</h2>
        <p>
          Dodo Payments is the merchant of record. It processes payment details and taxes. Krillo receives
          billing metadata such as your email, customer and transaction identifiers, product, amount,
          currency and subscription or refund status. Krillo never receives your full card number or
          security code.
        </p>
        <p>
          Neon stores application data. Vercel hosts Krillo and Cloudflare may handle network delivery.
          Brevo sends service emails. Google provides sign-in and PageSpeed measurements. Where enabled,
          Google Gemini processes site content for checks. Web3Forms delivers messages submitted through the
          contact form.
        </p>
        <h2>Your choices</h2>
        <p>
          Use <Link href="/contact">Contact</Link> to request access, correction, export or deletion of your
          data, or to object to processing. Include your account email and any relevant report link. We may
          need to verify your identity before acting.
        </p>
      </div>
    </section>
  );
}
