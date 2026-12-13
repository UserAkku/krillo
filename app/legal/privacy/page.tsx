import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What Krillo collects when you run an audit, how it is used, and which third parties process it.",
  alternates: { canonical: "/legal/privacy" },
};

export default function PrivacyPolicy() {
  return (
    <section className="band legal">
      <div className="wrap legal-wrap">
      <h1 className="legal-title">Privacy Policy</h1>
      <div className="legal-body">
        <p className="legal-updated">Last updated: 13 December 2026</p>
        
        <h2 className="legal-h">1. Information We Collect</h2>
        <p>We collect information you provide directly to us, such as when you create or modify your account, request on-demand services, contact customer support, or otherwise communicate with us. This information may include: name, email, password, postal address, profile picture, and other information you choose to provide.</p>
        
        <h2 className="legal-h">2. How We Use Information</h2>
        <p>We may use the information we collect from you to:</p>
        <ul className="legal-list">
          <li>Provide, maintain, and improve our services.</li>
          <li>Process transactions and send related information.</li>
          <li>Send you technical notices, updates, security alerts, and support and administrative messages.</li>
          <li>Respond to your comments, questions, and requests and provide customer service.</li>
        </ul>

        <h2 className="legal-h">3. Third Party Services</h2>
        <p>We use third-party services like Google for authentication and Brevo for transactional emails. These services have their own privacy policies.</p>

        <h2 className="legal-h">4. Contact Us</h2>
        <p>If you have any questions about this Privacy Policy, please contact us at: <a href="mailto:akhileshkumaroffical@gmail.com" className="legal-link">akhileshkumaroffical@gmail.com</a></p>
      </div>
    </div>
    </section>
  );
}
