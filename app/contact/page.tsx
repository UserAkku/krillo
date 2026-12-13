import { Operator } from "@/components/shared/Operator";
import { ContactForm } from "./ContactForm";

export const metadata = {
  title: "Contact",
  description: "Ask about an audit, your account, billing or a refund.",
  alternates: { canonical: "/contact" },
};
export default function Contact() {
  return (
    <section className="commerce reading">
      <div className="wrap">
        <p className="lbl">Krillo / Support</p>
        <h1>Contact</h1>
        <Operator />
        <h2>How can we help?</h2>
        <p>
          For an audit question, include the report link and the check you’re asking about. For billing,
          cancellation or a refund, include the email used at checkout and the Dodo Payments receipt
          reference.
        </p>
        <p>Never send a password, sign-in code or card details.</p>
        <ContactForm />
      </div>
    </section>
  );
}
