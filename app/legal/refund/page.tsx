export default function RefundPolicy() {
  return (
    <div className="max-w-4xl mx-auto px-4 py-16">
      <h1 className="font-display text-4xl uppercase mb-8">Refund Policy</h1>
      <div className="prose prose-brutal max-w-none">
        <p className="font-bold">Last updated: {new Date().toLocaleDateString()}</p>

        <h2 className="font-display text-2xl uppercase mt-8 mb-4">1. There is nothing to pay for</h2>
        <p>Krillo is free to use. There is no paid plan, no subscription and no checkout, so there is nothing to cancel and nothing to refund.</p>

        <h2 className="font-display text-2xl uppercase mt-8 mb-4">2. If a paid plan launches</h2>
        <p>If we introduce a paid plan, this page will state the price, the billing period and the refund terms before anything is charged. We will not take a payment under terms that are not published here first.</p>

        <h2 className="font-display text-2xl uppercase mt-8 mb-4">3. Questions</h2>
        <p>To ask about billing or this policy, write to us at: <a href="mailto:akhileshkumaroffical@gmail.com" className="underline">akhileshkumaroffical@gmail.com</a></p>
      </div>
    </div>
  );
}
