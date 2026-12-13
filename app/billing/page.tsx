import { checkPurchase, purchaseCheckNotice } from "@/lib/billing/purchase-check";
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { money } from "@/lib/billing/prices";
import { isBillingConfigured } from "@/lib/billing/dodo";

export const metadata = { title: "Billing", robots: { index: false } };
export default async function Billing({ searchParams }: { searchParams: { portal?: string } }) {
  const userId = (await auth())?.user?.id;
  if (!userId) redirect("/login?next=/billing");
  const purchases = await checkPurchase(userId, null, () =>
    Promise.all([
      prisma.purchase.findMany({ where: { userId }, orderBy: { createdAt: "desc" } }),
      prisma.dodoSubscription.findMany({ where: { userId }, orderBy: { updatedAt: "desc" } }),
    ]),
  );
  const verified = purchases !== "unknown";
  const [orders, subscriptions] = verified ? purchases : [[], []];
  const portals = new Map<string, string>();
  if (isBillingConfigured())
    for (const order of orders) if (order.dodoCustomerId) portals.set(order.dodoCustomerId, order.id);
  return (
    <section className="commerce">
      <div className="wrap">
        <p className="lbl">Account</p>
        <h1>Billing</h1>
        {searchParams.portal && (
          <p role="alert">The customer portal is unavailable. Please email support.</p>
        )}
        {verified ? <h2>Subscriptions</h2> : <p role="status">{purchaseCheckNotice}</p>}
        {verified && !subscriptions.length && <p>No subscriptions yet.</p>}
        {subscriptions.map((s) => (
          <p className="bill-row" key={s.id}>
            <strong>{s.hostname}</strong>
            <span>{s.status.replaceAll("_", " ")}</span>
            {s.status === "active" && s.currentPeriodEnd && (
              <span>
                Renews {s.currentPeriodEnd.toLocaleDateString("en-US", { dateStyle: "medium" })}
              </span>
            )}
          </p>
        ))}
        {Array.from(portals.values(), (id, i) => (
          <form key={id} action="/api/billing/portal" method="post">
            <input type="hidden" name="purchase" value={id} />
            <button className="btn">
              Manage subscription
              {portals.size > 1 ? " · " + orders.find((o) => o.id === id)?.hostname : ""}
            </button>
          </form>
        ))}
        <p>
          <a href="mailto:akhileshkumaroffical@gmail.com">Email support</a> for help with cancellations
          or refunds.
        </p>
        {verified && <h2>Purchases</h2>}
        {verified && !orders.length && (
          <p>
            No purchases yet. <Link href="/pricing">See pricing</Link>
          </p>
        )}
        {orders.map((o) => (
          <div key={o.id} className="bill-row">
            <span>{o.createdAt.toLocaleDateString("en-US", { dateStyle: "medium" })}</span>
            <strong>
              {o.productKey === "report" ? "Krillo Report" : "Krillo Monitoring"} · {o.hostname}
            </strong>
            {o.auditId && o.status === "succeeded" && (
              <Link href={`/audit/${o.auditId}`}>View report</Link>
            )}
            <span>
              {money(o.amount, o.currency)} · {o.status}
            </span>
          </div>
        ))}
        <Link href="/dashboard" className="btn">
          Back to dashboard
        </Link>
      </div>
    </section>
  );
}
