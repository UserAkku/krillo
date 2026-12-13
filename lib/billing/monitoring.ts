import { prisma } from "@/lib/prisma";
import { activeFor } from "./entitlements";

export async function monitoringPlan(userId: string) {
  const grants = await prisma.entitlement.findMany({
    where: { ...activeFor(userId), kind: "monitoring", hostname: { not: null } },
    select: { hostname: true, source: true },
  });
  const hosts = new Set(grants.map((g) => g.hostname));
  const subscriptions = grants
    .filter((g) => g.source.startsWith("subscription:"))
    .map((g) => g.source.slice("subscription:".length));
  const purchases = grants
    .filter((g) => g.source.startsWith("purchase:"))
    .map((g) => g.source.slice("purchase:".length));
  const renewal = subscriptions.length
    ? await prisma.dodoSubscription.findFirst({
        where: {
          userId,
          dodoSubscriptionId: { in: subscriptions },
          status: "active",
          currentPeriodEnd: { gt: new Date() },
        },
        orderBy: { currentPeriodEnd: "asc" },
        select: { currentPeriodEnd: true },
      })
    : null;
  // A report's bundled month gives monitoring, but only the monthly product raises the quota.
  const paid =
    subscriptions.length > 0 ||
    (purchases.length > 0 &&
      !!(await prisma.purchase.findFirst({
        where: {
          userId,
          productKey: "monitoring",
          status: "succeeded",
          dodoPaymentId: { in: purchases },
        },
        select: { id: true },
      })));
  return { sites: hosts.size, renewal: renewal?.currentPeriodEnd ?? null, limit: paid ? 100 : 10 };
}
