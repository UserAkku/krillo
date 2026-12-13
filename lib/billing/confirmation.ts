import { activeFor } from "./entitlements";
import { prisma } from "@/lib/prisma";

export async function confirmation(userId: string, query: URLSearchParams) {
  const auditId = query.get("auditId");
  const plan = query.get("plan");
  const since = new Date(Number(query.get("since")));
  if (
    !auditId ||
    !query.get("since") ||
    !Number.isFinite(+since) ||
    (plan !== "report" && plan !== "monitoring")
  )
    return { confirmedAuditId: null, received: false };
  const audit = await prisma.audit.findFirst({
    where: { userId, id: auditId },
    select: { hostname: true },
  });
  if (!audit) return { confirmedAuditId: null, received: false };
  const purchase = await prisma.purchase.findFirst({
    where: {
      userId,
      productKey: plan,
      status: "succeeded",
      hostname: audit.hostname,
      auditId: plan === "report" ? auditId : null,
      createdAt: { gte: since },
      dodoPaymentId: query.get("payment_id") || undefined,
    },
    select: { dodoPaymentId: true },
    orderBy: { createdAt: "desc" },
  });
  if (!purchase) return { confirmedAuditId: null, received: false };
  const source = "purchase:" + purchase.dodoPaymentId;
  const grant = await prisma.entitlement.findFirst({
    where: {
      ...activeFor(userId),
      kind: plan,
      hostname: audit.hostname,
      ...(plan === "report"
        ? { auditId, source }
        : {
            AND: [
              {
                OR: [{ source }, { source: { startsWith: "subscription:" }, grantedAt: { gte: since } }],
              },
            ],
          }),
    },
    select: { id: true },
  });
  return { confirmedAuditId: grant ? auditId : null, received: true };
}
