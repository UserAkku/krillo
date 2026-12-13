import { checkPurchase, purchaseCheckNotice } from "@/lib/billing/purchase-check";
import { verdictChanges, type VerdictCheck } from "@/lib/report/verdicts";
import { readableMeasurement } from "@/lib/report/measurement";
import type { Audit } from "@prisma/client";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { hasReportAccess } from "@/lib/billing/entitlements";
import { prices } from "@/lib/billing/prices";
import { compareChecks } from "@/lib/report/compare";
import { CATALOG_BY_ID } from "@/lib/engine/catalog";
import { RerunButton } from "./RerunButton";

type Scan = { id: string; createdAt: Date; checkResults: VerdictCheck[] };
function Changes({ before, after }: { before: Scan; after: Scan }) {
  const changes = verdictChanges(before.checkResults, after.checkResults);
  const { counts, flips } = compareChecks(before.checkResults, after.checkResults);
  return (
    <>
      {changes.length > 0 && (
        <ul className="verdict-changes">
          {changes.map((change) => (
            <li key={change.question}>
              {change.question}{" "}
              <strong>
                {change.from.replaceAll("_", " ")} → {change.to.replaceAll("_", " ")}
              </strong>
            </li>
          ))}
        </ul>
      )}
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
  const access = viewerId && viewerId === audit.userId
    ? await checkPurchase(viewerId, audit.id, () => hasReportAccess(viewerId, audit.id))
    : false;
  if (access === null) {
    return (
      <section className="comparison">
        <div className="wrap">
          <p role="status">{purchaseCheckNotice}</p>
        </div>
      </section>
    );
  }
  if (!access || !viewerId) {
    const price = await prices();
    return (
      <section className="comparison">
        <div className="wrap">
          <p>One scan, no history. Paid plans let you compare scans over time.</p>
          <Link className="btn" href={{ pathname: "/pricing", query: { auditId: audit.id } }}>
            See pricing{price ? " · Report " + price.report + " once" : ""}
          </Link>
        </div>
      </section>
    );
  }
  const history = await prisma.audit.findMany({
    where: {
      userId: viewerId,
      hostname: audit.hostname,
      status: "complete",
      engineVersion: { not: null },
    },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    select: {
      id: true,
      createdAt: true,
      checkResults: {
        select: {
          checkId: true,
          status: true,
          value: true,
          evidence: {
            select: { artefactId: true, excerpt: true },
            where: { artefactId: { not: null }, excerpt: { not: null } },
          },
        },
      },
    },
  });
  const scans = history.map(({ checkResults, ...scan }) => ({
    ...scan,
    checkResults: checkResults.map((c) => ({
      checkId: c.checkId,
      value: c.value,
      status:
        ["pass", "warn", "fail"].includes(c.status) && !readableMeasurement(c, false).measurement
          ? "not_measured"
          : c.status,
    })),
  }));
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
