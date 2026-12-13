import type { Audit } from "@prisma/client";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { hasReportAccess } from "@/lib/billing/entitlements";
import { prices } from "@/lib/billing/prices";
import { compareChecks } from "@/lib/report/compare";
import { CATALOG_BY_ID } from "@/lib/engine/catalog";
import { RerunButton } from "./RerunButton";

type Scan = { id: string; createdAt: Date; checkResults: { checkId: string; status: string }[] };
function Changes({ before, after }: { before: Scan; after: Scan }) {
  const { counts, flips } = compareChecks(before.checkResults, after.checkResults);
  return (
    <>
      <dl className="changes">
        {Object.entries(counts).map(([title, n]) => (
          <div key={title}>
            <dt>{title}</dt>
            <dd>{n}</dd>
          </div>
        ))}
      </dl>
      {flips.length ? (
        <ul>
          {flips.map((f) => (
            <li key={f.checkId}>
              {CATALOG_BY_ID.get(f.checkId)?.title ?? f.checkId} · {f.from} → {f.to}
            </li>
          ))}
        </ul>
      ) : (
        <p>No checks flipped.</p>
      )}
    </>
  );
}
function date(scan: Scan) {
  return scan.createdAt.toISOString().slice(0, 19).replace("T", " ") + " UTC";
}

export async function PaidLayer({ audit, viewerId }: { audit: Audit; viewerId: string | null }) {
  if (!viewerId || viewerId !== audit.userId || !(await hasReportAccess(viewerId, audit.id))) {
    const price = await prices();
    return (
      <section className="comparison">
        <div className="wrap">
          <p>
            The free report is one scan, kept nowhere; paid keeps it, compares it with later scans and
            re-checks it for you.
          </p>
          <Link className="btn" href={{ pathname: "/pricing", query: { auditId: audit.id } }}>
            See pricing{price ? " · Report " + price.report + " once" : ""}
          </Link>
        </div>
      </section>
    );
  }
  const scans = await prisma.audit.findMany({
    where: {
      userId: viewerId,
      hostname: audit.hostname,
      status: "complete",
      engineVersion: { not: null },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: { id: true, createdAt: true, checkResults: { select: { checkId: true, status: true } } },
  });
  const index = scans.findIndex((s) => s.id === audit.id);
  const current = scans[index];
  const previous = scans[index - 1];
  return (
    <section className="comparison">
      <div className="wrap">
        <h2>Scan comparison</h2>
        {previous ? (
          <>
            <p>
              Compared with <Link href={`/audit/${previous.id}`}>{date(previous)}</Link>
            </p>
            <Changes before={previous} after={current} />
          </>
        ) : (
          <>
            <p>There is no earlier comparable scan for this host.</p>
            <RerunButton url={audit.url} />
          </>
        )}
        {current &&
          scans.slice(index + 1).map((later, i) => (
            <details key={later.id} open={!previous && i === 0}>
              <summary>Compare this report with {date(later)}</summary>
              <Changes before={current} after={later} />
              <Link href={`/audit/${later.id}`}>View later report</Link>
            </details>
          ))}
      </div>
    </section>
  );
}
