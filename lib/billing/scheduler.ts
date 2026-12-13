import { prisma } from "@/lib/prisma";
import { runAndStoreScan } from "@/lib/scan/service";
import { compareChecks } from "@/lib/report/compare";
import { sendEmail } from "@/lib/mail";
import { absoluteUrl } from "@/lib/site";
import { CATALOG_BY_ID } from "@/lib/engine/catalog";

type Target = { userId: string; hostname: string; email: string; previousId: string | null };
export function dueHosts() {
  // Select the oldest eligible account/site pairs for monitoring at least every seven days.
  // Legacy scans may have no completion timestamp.
  return prisma.$queryRaw<Target[]>`
 WITH targets AS (
   SELECT DISTINCT "userId", regexp_replace(lower(hostname), '^www[.]', '') AS hostname FROM "Entitlement"
   WHERE kind='monitoring' AND status='active' AND hostname IS NOT NULL
     AND ("expiresAt" IS NULL OR "expiresAt" > NOW())
 )
 SELECT t.*, u.email, last.id AS "previousId"
 FROM targets t JOIN "User" u ON u.id=t."userId"
 LEFT JOIN LATERAL (
   SELECT id, COALESCE("jobCompletedAt","createdAt") AS completed
   FROM "Audit"
   WHERE "userId"=t."userId" AND regexp_replace(lower(hostname), '^www[.]', '')=t.hostname AND status='complete'
   ORDER BY completed DESC, id DESC LIMIT 1
 ) last ON TRUE
 WHERE last.completed IS NULL OR last.completed < NOW() - INTERVAL '6 days'
 ORDER BY last.completed ASC NULLS FIRST, t."userId", t.hostname`;
}

function escapeText(text: string) {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
type Checks = Parameters<typeof compareChecks>[0];
export async function notifyChanges(
  target: Target,
  auditId: string,
  before: Checks,
  after: Checks,
  send = sendEmail,
) {
  if (!before.length) return false;
  const { flips } = compareChecks(before, after);
  if (!flips.length) return false;
  const items = flips
    .map(
      (f) =>
        `<li>${escapeText(CATALOG_BY_ID.get(f.checkId)?.title ?? f.checkId)} · ${f.from} → ${f.to}</li>`,
    )
    .join("");
  const result = await send({
    to: target.email,
    subject: `Krillo: ${flips.length} ${flips.length === 1 ? "check changed" : "checks changed"} on ${target.hostname}`,
    htmlContent: `<p>Changes since your previous scan of ${escapeText(target.hostname)}</p><ul>${items}</ul><p><a href="${escapeText(absoluteUrl("/audit/" + encodeURIComponent(auditId)))}">View the report</a></p><p><a href="${escapeText(absoluteUrl("/billing"))}">Manage or stop monitoring</a></p>`,
  });
  if (!result.success) throw new Error("Monitoring email failed");
  return true;
}
async function scan(target: Target, signal: AbortSignal, onScanned: () => void) {
  const before = target.previousId
    ? await prisma.checkResult.findMany({
        where: { auditId: target.previousId },
        select: { checkId: true, status: true },
      })
    : [];
  signal.throwIfAborted();
  const outcome = await runAndStoreScan(target.hostname, target.userId, { scheduled: true, signal });
  signal.throwIfAborted();
  if (!outcome.ok) throw new Error("Monitoring scan failed");
  if (outcome.result.host.toLowerCase().replace(/^www[.]/, "") !== target.hostname) {
    throw new Error("Unexpected scan host: " + outcome.result.host);
  }
  onScanned();
  return notifyChanges(target, outcome.stored.auditId, before, outcome.result.checks);
}
export async function monitor() {
  const signal = AbortSignal.timeout(55_000);
  const deadline = new Promise<never>((_, reject) => {
    signal.addEventListener("abort", () => reject(signal.reason), { once: true });
  });
  const targets = await Promise.race([dueHosts(), deadline]);
  const batch = targets.slice(0, 2);
  let scanned = 0;
  const recordScan = () => { scanned++; };
  const results = await Promise.allSettled(
    batch.map((target) => Promise.race([scan(target, signal, recordScan), deadline])),
  );
  results.forEach((result, i) => {
    if (result.status === "rejected") console.error("Monitoring dropped", batch[i].hostname, result.reason);
  });
  const deferred = targets.slice(batch.length);
  const capacity = { due: targets.length, scanned, deferred: deferred.length };
  console.log("Monitoring capacity", { ...capacity, deferredHosts: deferred.map((t) => t.hostname) });
  return {
    ...capacity,
    attempted: results.length,
    failed: results.filter((r) => r.status === "rejected").length,
    emailed: results.filter((r) => r.status === "fulfilled" && r.value).length,
  };
}
