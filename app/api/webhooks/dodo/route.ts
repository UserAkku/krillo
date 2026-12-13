import { Webhook } from "standardwebhooks";
import { z } from "zod";
import { dodoConfig, PRODUCTS } from "@/lib/billing/dodo";
import { applySubscriptionState, grantFromPayment, revokeFromRefund } from "@/lib/billing/entitlements";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const id = z.string().min(1);
const envelope = z.object({ type: id, data: z.unknown() });
const metadata = z.object({
  userId: id,
  hostname: id,
  plan: z.enum(["report", "monitoring"]),
  auditId: z.string().nullish(),
});
const payment = z.object({
  metadata,
  payment_id: id,
  total_amount: z.number().int(),
  currency: id,
  customer: z.object({ email: id, customer_id: id.nullish() }),
  product_cart: z.array(z.object({ product_id: id })).nullish(),
  subscription_id: id.nullish(),
  subscription_ids: z.array(id).optional(),
});
const subscription = z.object({
  subscription_id: id,
  product_id: id.optional(),
  metadata: z.object({ userId: id.optional(), hostname: id.optional() }).nullish(),
  next_billing_date: z.coerce.date().nullish(),
});

const subscriptionStatus = {
  "subscription.active": "active",
  "subscription.renewed": "active",
  "subscription.on_hold": "on_hold",
  "subscription.past_due": "past_due",
  "subscription.cancelled": "cancelled",
  "subscription.expired": "expired",
} as const;

function product(plan: "report" | "monitoring", actual?: string) {
  const expected = PRODUCTS[plan];
  if (!expected || (actual && actual !== expected)) throw new Error("Unexpected billing product");
  return expected;
}

async function handle({ type, data }: z.infer<typeof envelope>) {
  switch (type) {
    case "payment.succeeded":
    case "payment.failed": {
      const p = payment.parse(data);
      const { userId, hostname, plan, auditId } = p.metadata;
      const dodoProductId = product(plan, p.product_cart?.[0]?.product_id);
      return prisma.$transaction((tx) =>
        grantFromPayment(
          tx,
          {
            userId,
            hostname,
            productKey: plan,
            auditId: plan === "report" ? auditId || null : null,
            dodoPaymentId: p.payment_id,
            dodoProductId,
            dodoCustomerId: p.customer.customer_id ?? null,
            email: p.customer.email,
            amount: p.total_amount,
            currency: p.currency,
            status: type === "payment.succeeded" ? "succeeded" : "failed",
          },
          p.subscription_ids?.[0] ?? p.subscription_id ?? undefined,
        ),
      );
    }
    case "refund.succeeded": {
      const { payment_id } = z.object({ payment_id: id }).parse(data);
      return prisma.$transaction((tx) => revokeFromRefund(tx, payment_id));
    }
    case "refund.failed":
      console.warn("Dodo refund failed");
      return;
    case "subscription.active":
    case "subscription.renewed":
    case "subscription.cancelled":
    case "subscription.expired":
    // Policy: subscription access continues through on_hold and past_due.
    // Only cancellation or expiry ends it.
    case "subscription.on_hold":
    case "subscription.past_due": {
      const s = subscription.parse(data);
      const dodoSubscriptionId = s.subscription_id;
      const dodoProductId = product("monitoring", s.product_id);
      return prisma.$transaction(async (tx) => {
        const owner =
          s.metadata?.userId && s.metadata.hostname
            ? { userId: s.metadata.userId, hostname: s.metadata.hostname }
            : await tx.dodoSubscription.findUnique({ where: { dodoSubscriptionId } });
        if (!owner?.hostname) throw new Error("Missing subscription owner");
        await applySubscriptionState(tx, {
          dodoSubscriptionId,
          dodoProductId,
          userId: owner.userId,
          hostname: owner.hostname,
          currentPeriodEnd: s.next_billing_date ?? undefined,
          status: subscriptionStatus[type],
        });
      });
    }
  }
}

const ok = () => Response.json({ received: true });
const unavailable = () => Response.json({ error: "Webhook unavailable" }, { status: 500 });

export async function POST(request: Request) {
  const { webhookKey } = dodoConfig();
  if (!webhookKey) {
    console.error("Dodo webhook key is missing");
    return unavailable();
  }
  const deliveryId = request.headers.get("webhook-id");
  let event;
  try {
    const raw = await request.text();
    if (!deliveryId) throw new Error("Missing delivery ID");
    event = envelope.parse(new Webhook(webhookKey).verify(raw, Object.fromEntries(request.headers)));
  } catch {
    return Response.json({ error: "Invalid webhook" }, { status: 401 });
  }
  const where = { id: deliveryId };
  try {
    await prisma.webhookEvent.create({ data: { ...where, type: event.type } });
  } catch (error) {
    if ((error as { code?: string })?.code !== "P2002") {
      console.error("Dodo webhook could not be recorded");
      return unavailable();
    }
    // A delivery is complete only after its handler succeeds.
    const stored = await prisma.webhookEvent
      .findUnique({
        where,
        select: { processedAt: true },
      })
      .catch(() => null);
    if (!stored) return unavailable();
    if (stored.processedAt) return ok();
  }
  try {
    await handle(event);
    await prisma.webhookEvent.update({ where, data: { processedAt: new Date(), error: null } });
  } catch (error) {
    const reason =
      error instanceof z.ZodError
        ? "Invalid payload: " + error.issues.map((i) => i.path.join(".")).join(", ")
        : error instanceof Error
          ? error.message.slice(0, 500)
          : "Unknown handler error";
    try {
      await prisma.webhookEvent.updateMany({
        where: { ...where, processedAt: null },
        data: { error: reason },
      });
    } catch {
      console.error("Could not record Dodo handler failure", deliveryId);
    }
    return unavailable();
  }
  return ok();
}
