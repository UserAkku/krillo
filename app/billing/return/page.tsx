import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { Confirmation } from "@/components/billing/Confirmation";
export default async function ReturnPage({ searchParams }: { searchParams: Record<string, string> }) {
  const { plan, auditId, since, payment_id } = searchParams;
  if (!plan || !auditId || !since) redirect("/billing");
  const query = new URLSearchParams({ plan, auditId, since });
  if (payment_id) query.set("payment_id", payment_id);
  if (!(await auth())?.user?.id)
    redirect("/login?next=" + encodeURIComponent("/billing/return?" + query));
  return (
    <section className="commerce">
      <div className="wrap">
        <p className="lbl">Billing</p>
        <Confirmation query={query.toString()} />
      </div>
    </section>
  );
}
