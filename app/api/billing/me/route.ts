import { confirmation } from "@/lib/billing/confirmation";
import { auth } from "@/lib/auth";
import { activeFor } from "@/lib/billing/entitlements";
import { pricingStatus } from "@/lib/billing/prices";
import { prisma } from "@/lib/prisma";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const userId = (await auth())?.user?.id;
  const { prices, reason } = await pricingStatus();
  const configured = !!prices;
  const headers = { "Cache-Control": "no-store" };
  if (!userId) return Response.json({ configured, reason }, { headers });
  const query = new URL(request.url).searchParams;
  if (query.has("since"))
    return Response.json({ ...(await confirmation(userId, query)), configured, reason }, { headers });
  const [user, subscriptions, grants] = await Promise.all([
    prisma.user.findUniqueOrThrow({ where: { id: userId }, select: { plan: true } }),
    prisma.dodoSubscription.findMany({
      where: { userId },
      select: { dodoSubscriptionId: true, hostname: true, status: true, currentPeriodEnd: true },
    }),
    prisma.entitlement.findMany({
      where: activeFor(userId),
      select: { kind: true, auditId: true, hostname: true, source: true, expiresAt: true },
    }),
  ]);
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
