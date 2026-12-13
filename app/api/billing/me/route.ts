import { checkPurchase, purchaseCheckNotice } from "@/lib/billing/purchase-check";
import { confirmation } from "@/lib/billing/confirmation";
import { auth } from "@/lib/auth";
import { activeFor } from "@/lib/billing/entitlements";
import { pricingStatus } from "@/lib/billing/prices";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const userId = (await auth())?.user?.id;
  const headers = { "Cache-Control": "no-store" };
  if (!userId) return Response.json({ configured: false }, { headers });
  const { prices, reason } = await pricingStatus();
  const configured = !!prices;
  const query = new URL(request.url).searchParams;
  const unavailable = () => Response.json(
    { status: "unknown", message: purchaseCheckNotice },
    { status: 503, headers },
  );
  if (query.has("since")) {
    const result = await checkPurchase(userId, query.get("auditId"), () => confirmation(userId, query));
    if (result === "unknown") return unavailable();
    return Response.json({ ...result, configured, reason }, { headers });
  }
  const account = await checkPurchase(userId, null, () =>
    Promise.all([
      prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { plan: true } }),
      prisma.dodoSubscription.findMany({
        where: { userId },
        select: { dodoSubscriptionId: true, hostname: true, status: true, currentPeriodEnd: true },
      }),
      prisma.entitlement.findMany({
        where: activeFor(userId),
        select: { kind: true, auditId: true, hostname: true, source: true, expiresAt: true },
      }),
    ]),
  );
  if (account === "unknown") return unavailable();
  const [user, subscriptions, grants] = account;
  const sources = new Set(subscriptions.map((s) => "subscription:" + s.dodoSubscriptionId));
  const monitoring = subscriptions.map(({ hostname, status, currentPeriodEnd }) => ({
    hostname,
    status,
    currentPeriodEnd,
  }));
  const reports = new Set<string>();
  for (const grant of grants) {
    if (grant.kind === "report" && grant.auditId) reports.add(grant.auditId);
    if (grant.kind === "monitoring" && !sources.has(grant.source)) {
      monitoring.push({ hostname: grant.hostname, status: "active", currentPeriodEnd: grant.expiresAt });
    }
  }
  return Response.json(
    { plan: user.plan, monitoring, reports: Array.from(reports), configured, reason },
    { headers },
  );
}
