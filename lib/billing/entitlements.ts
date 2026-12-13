import { checkPurchase } from "./purchase-check";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PLANS, type Plan } from "./plans";

export function activeFor(userId: string) {
  return { userId, status: "active", OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] };
}

export async function hasActiveMonitoring(userId: string, hostname?: string, auditId: string | null = null) {
  return checkPurchase(userId, auditId, async () => {
    const grant = await prisma.entitlement.findFirst({
      where: { ...activeFor(userId), kind: "monitoring", hostname: hostname ?? { not: null } },
      select: { id: true },
    });
    return Boolean(grant);
  });
}

export async function hasReportAccess(userId: string, auditId: string) {
  return checkPurchase(userId, auditId, async () => {
    const report = await prisma.entitlement.findFirst({
      where: { ...activeFor(userId), kind: "report", auditId },
      select: { id: true },
    });
    if (report) return true;
    const audit = await prisma.audit.findUnique({ where: { id: auditId }, select: { hostname: true } });
    return audit ? hasActiveMonitoring(userId, audit.hostname, auditId) : false;
  });
}

export async function paidReportHosts(userId: string) {
  return checkPurchase(userId, null, async () => {
    const hosts = await prisma.entitlement.findMany({
      where: { ...activeFor(userId), kind: { in: ["report", "monitoring"] }, hostname: { not: null } },
      select: { hostname: true },
      distinct: ["hostname"],
    });
    return hosts.flatMap(({ hostname }) => (hostname ? [hostname] : []));
  });
}

type Tx = Prisma.TransactionClient;
type Payment = {
  userId: string;
  hostname: string;
  auditId: string | null;
  productKey: Plan;
  dodoPaymentId: string;
  dodoCustomerId: string | null;
  dodoProductId: string;
  email: string;
  amount: number;
  currency: string;
  status: "succeeded" | "failed";
};

// Prisma cannot target partial unique indexes with upsert. skipDuplicates
// emits ON CONFLICT DO NOTHING, including for the null-auditId index.
export async function grantFromPayment(tx: Tx, payment: Payment, subscriptionId?: string) {
  const { userId, hostname, auditId, dodoPaymentId, productKey } = payment;
  const where = { dodoPaymentId };
  // A non-empty update keeps this a native, concurrency-safe PostgreSQL upsert.
  const purchase = await tx.purchase.upsert({ where, create: payment, update: { dodoPaymentId } });
  if (payment.status === "failed" || purchase.status === "refunded") return;
  if (purchase.status === "failed") {
    await tx.purchase.update({ where, data: payment });
  }
  const source = "purchase:" + dodoPaymentId;
  const report = productKey === "report";
  if (report && !auditId) throw new Error("Missing audit ID");
  const days = report ? PLANS.report.monitoringDays : subscriptionId ? null : 40;
  const monitoring = {
    userId,
    hostname,
    kind: "monitoring",
    auditId: null,
    source: !report && subscriptionId ? "subscription:" + subscriptionId : source,
    expiresAt: days ? new Date(purchase.createdAt.getTime() + days * 86400000) : null,
  };
  await tx.entitlement.createMany({
    data: report ? [{ userId, hostname, kind: "report", auditId, source }, monitoring] : [monitoring],
    skipDuplicates: true,
  });
}

async function revoke(tx: Tx, source: string) {
  await tx.entitlement.updateMany({
    where: { source, status: { not: "revoked" } },
    data: { status: "revoked", revokedAt: new Date() },
  });
}

export async function revokeFromRefund(tx: Tx, dodoPaymentId: string) {
  await tx.purchase.updateMany({
    where: { dodoPaymentId, status: { not: "refunded" } },
    data: { status: "refunded", refundedAt: new Date() },
  });
  await revoke(tx, "purchase:" + dodoPaymentId);
}

export async function applySubscriptionState(
  tx: Tx,
  input: {
    dodoSubscriptionId: string;
    dodoProductId: string;
    hostname: string;
    userId: string;
    status: "active" | "on_hold" | "past_due" | "cancelled" | "expired";
    currentPeriodEnd?: Date;
  },
) {
  const { dodoSubscriptionId, status, currentPeriodEnd } = input;
  const { userId, hostname } = await tx.dodoSubscription.upsert({
    where: { dodoSubscriptionId },
    create: { ...input, productKey: "monitoring" },
    update: { status, currentPeriodEnd },
  });
  const source = "subscription:" + dodoSubscriptionId;
  if (status === "cancelled" || status === "expired") {
    await revoke(tx, source);
    if (!hostname) return;
    // Only standalone monitoring purchases qualify. Preserve the 30 days bundled with reports.
    const purchases = await tx.purchase.findMany({
      where: { userId, hostname, productKey: "monitoring" },
      select: { dodoPaymentId: true },
    });
    if (purchases.length) {
      await tx.entitlement.updateMany({
        where: {
          userId,
          hostname,
          kind: "monitoring",
          status: "active",
          source: { in: purchases.map((p) => "purchase:" + p.dodoPaymentId) },
        },
        data: { status: "revoked", revokedAt: new Date() },
      });
    }
    return;
  }
  if (status !== "active") return;
  const key = { source, kind: "monitoring", auditId: null };
  await tx.entitlement.createMany({ data: [{ ...key, userId, hostname }], skipDuplicates: true });
  await tx.entitlement.updateMany({ where: key, data: { status, revokedAt: null, expiresAt: null } });
}
