import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { prices } from "@/lib/billing/prices";
import { CATALOG } from "@/lib/engine/catalog";
import { Buy } from "@/components/billing/Buy";

export const metadata = { title: "Pricing", alternates: { canonical: "/pricing" } };
export const revalidate = 600;
export default async function Pricing({ searchParams }: { searchParams: { auditId?: string } }) {
  const [session, price] = await Promise.all([auth(), prices()]);
  const userId = session?.user?.id;
  const audits =
    price && userId
      ? await prisma.audit.findMany({
          where: { userId, status: "complete", engineVersion: { not: null } },
          orderBy: { createdAt: "desc" },
          select: { id: true, hostname: true, createdAt: true },
        })
      : [];
  const selected = audits.find((a) => a.id === searchParams.auditId);
  return (
    <section className="commerce">
      <div className="wrap">
        <h1>See what changed on your site.</h1>
        <p className="commerce-intro">
          An assistant can tell you what a good page should look like. It cannot tell you what your server returned to GPTBot at 14:02 today, which header was missing on that response, or whether the fix you shipped on Monday is still holding on Tuesday. Krillo fetches your pages the way a crawler does, keeps the exact response it read, and runs the same checks again later so the change is visible. You are paying for measurement and for the record of it, not for advice.
        </p>
        <div className="offers">
          <article>
            <h2>Free</h2>
            <strong>Free forever</strong>
            <ul>
              <li>One scan of any site, all {CATALOG.length} checks</li>
              <li>Every measurement, every piece of evidence and the fix for each finding</li>
              <li>Share a link, delete or re-run</li>
              <li>One scan a day signed out, ten a day signed in</li>
            </ul>
            <Link className="btn" href="/#audit">
              Run a free audit
            </Link>
          </article>
          {(["report", "monitoring"] as const).map((plan) => {
            const report = plan === "report";
            const label = report ? "Buy report" : "Start monitoring";
            const options = report
              ? audits.map((a) => ({
                  value: a.id,
                  label:
                    a.hostname +
                    " · " +
                    a.createdAt.toISOString().slice(0, 16).replace("T", " ") +
                    " UTC",
                }))
              : Array.from(new Set(audits.map((a) => a.hostname)), (value) => ({ value, label: value }));
            return (
              <article key={plan}>
                <h2>{report ? "Report" : "Monitoring"}</h2>
                <strong>{price ? price[plan] : "Not open yet"}</strong>
                <p>{report ? "One-time payment for one audit" : "Per site, per month"}</p>
                {report ? (
                  <ul>
                    <li>Keep this report permanently</li>
                    <li>Compare it with every later scan of this host</li>
                    <li>
                      See what was fixed, what’s still passing or still failing, and which issues are new.
                      See which checks are still not measured, which did not apply and which flipped.
                    </li>
                  </ul>
                ) : (
                  <ul>
                    {/* These promises were removed until the monitoring scheduler shipped. */}
                    <li>A scan at least every seven days, automatically</li>
                    <li>An email when a verdict changes</li>
                    <li>Unlimited comparison history for one site</li>
                    <li>100 scans a day</li>
                  </ul>
                )}
                {!price ? (
                  <>
                    <p>Checkout opens shortly. The free audit is unchanged.</p>
                    <button className="btn" disabled>
                      {label}
                    </button>
                  </>
                ) : userId && !options.length ? (
                  <Link className="btn" href="/#audit">
                    Run a free audit first
                  </Link>
                ) : (
                  <Buy
                    plan={plan}
                    label={label}
                    options={options}
                    initial={report ? selected?.id : selected?.hostname}
                  />
                )}
              </article>
            );
          })}
        </div>
        <p className="mt-6">What we do not sell: seats, white-label PDFs, bulk projects, keyword or prompt tracking.</p>
        <p className="mt-6">Prices are in US dollars. Any local currency or local pricing is shown at checkout.</p>
      </div>
    </section>
  );
}
