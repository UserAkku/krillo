import Link from "next/link";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { prices } from "@/lib/billing/prices";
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
        <p className="lbl">Krillo / Pricing</p>
        <h1>Pricing</h1>
        <p className="commerce-intro">
          The free report is one scan, kept nowhere; paid keeps it, compares it with later scans and
          re-checks it for you.
        </p>
        <div className="offers">
          <article>
            <h2>Free</h2>
            <strong>Free forever</strong>
            <ul>
              <li>One scan of any site, all 52 checks</li>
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
                      See fixed, still failing, new and still not measured checks, plus every check that
                      flipped
                    </li>
                    <li>30 days of monitoring included</li>
                  </ul>
                ) : (
                  <ul>
                    <li>Weekly automatic re-scan</li>
                    <li>An email when any check flips</li>
                    <li>Unlimited comparison history</li>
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
      </div>
    </section>
  );
}
