import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Terms of service",
  description: "The terms you agree to when you use Krillo: what the service is, what it is not, and what is prohibited.",
  alternates: { canonical: "/legal/terms" },
};

export default function TermsOfService() {
  return (
    <section className="band legal">
      <div className="wrap legal-wrap">
      <h1 className="legal-title">Terms of Service</h1>
      <div className="legal-body">
        <p className="legal-updated">Last updated: 13 December 2026</p>
        
        <h2 className="legal-h">1. Agreement to Terms</h2>
        <p>By accessing or using Krillo, you agree to be bound by these Terms. If you disagree with any part of the terms, then you do not have permission to access the Service.</p>
        
        <h2 className="legal-h">2. Description of Service</h2>
        <p>Krillo provides website auditing tools. It is free to use today: every check, every report and every saved audit, with no paid plan and no subscription.</p>

        <h2 className="legal-h">3. Prohibited Use</h2>
        <p>You may not use the Service for any illegal or unauthorized purpose. You must not, in the use of the Service, violate any laws in your jurisdiction.</p>

        <h2 className="legal-h">4. Limitation of Liability</h2>
        <p>In no event shall Krillo, nor its directors, employees, partners, agents, suppliers, or affiliates, be liable for any indirect, incidental, special, consequential or punitive damages, including without limitation, loss of profits, data, use, goodwill, or other intangible losses, resulting from your access to or use of or inability to access or use the Service.</p>

        <h2 className="legal-h">5. Governing Law</h2>
        <p>These Terms shall be governed and construed in accordance with the laws of India, without regard to its conflict of law provisions.</p>
      </div>
    </div>
    </section>
  );
}
