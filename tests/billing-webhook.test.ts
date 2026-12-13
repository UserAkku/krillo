import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Webhook } from "standardwebhooks";
import type { PrismaClient } from "@prisma/client";

const secret = "whsec_" + Buffer.from("local signing fixture").toString("base64");
process.env.DODO_PAYMENTS_WEBHOOK_KEY = secret;
process.env.DODO_PRODUCT_REPORT = "r";
process.env.DODO_PRODUCT_MONITORING = "m";
const metadata = { userId: "u", hostname: "site.test", plan: "monitoring" };
const payment = {
  metadata,
  payment_id: "pay",
  customer: { email: "u@site.test", customer_id: "cust" },
  total_amount: 400,
  currency: "USD",
};
const subscription = { metadata, subscription_id: "sub", product_id: "m" };

type Row = Record<string, unknown>;
type Write = { where: Row; data: Row; create: Row; update: Row };
function table(key: string) {
  const rows = new Map<unknown, Row>();
  return {
    rows,
    create({ data }: Write) {
      if (rows.has(data[key])) throw Object.assign(new Error("duplicate"), { code: "P2002" });
      rows.set(data[key], { processedAt: null, ...data });
    },
    async findUnique({ where }: Write) {
      return rows.get(where[key]);
    },
    findMany({ where }: Write) {
      return [...rows.values()].filter((row) => Object.entries(where).every(([k, v]) => row[k] === v));
    },
    upsert({ create, update }: Write) {
      const old = rows.get(create[key]);
      const row = old ? { ...old, ...update } : { createdAt: new Date(), ...create };
      rows.set(create[key], row);
      return row;
    },
    update({ where, data }: Write) {
      Object.assign(rows.get(where[key])!, data);
    },
    updateMany({ where, data }: Write) {
      for (const row of rows.values()) {
        if (
          Object.entries(where).every(([k, v]) =>
            typeof v === "object" && v !== null
              ? "in" in v
                ? (v.in as unknown[]).includes(row[k])
                : row[k] !== (v as Row).not
              : row[k] === v,
          )
        )
          Object.assign(row, data);
      }
    },
  };
}
const webhookEvent = table("id");
const purchase = table("dodoPaymentId");
const dodoSubscription = table("dodoSubscriptionId");
const entitlement = {
  ...table("id"),
  createMany({ data, skipDuplicates }: { data: Row[]; skipDuplicates: boolean }) {
    assert.equal(skipDuplicates, true);
    for (const row of data) {
      const key = JSON.stringify([row.kind, row.source, row.auditId ?? null]);
      if (!this.rows.has(key)) this.rows.set(key, { status: "active", ...row });
    }
  },
};
const db = {
  webhookEvent,
  purchase,
  dodoSubscription,
  entitlement,
  $transaction: (fn: (tx: unknown) => unknown) => fn(db),
};
global.prisma = db as unknown as PrismaClient;
test.beforeEach(() => {
  for (const t of [webhookEvent, purchase, dodoSubscription, entitlement]) t.rows.clear();
});
async function send(id: string, type: string, data: unknown, tamper = false) {
  const { POST } = await import("../app/api/webhooks/dodo/route");
  const raw = JSON.stringify({ type, data }, null, 2);
  const now = new Date();
  const headers = {
    "webhook-id": id,
    "webhook-timestamp": String(Math.floor(now.getTime() / 1000)),
    "webhook-signature": new Webhook(secret).sign(id, now, raw),
  };
  return POST(
    new Request("https://site.test/api/webhooks/dodo", {
      method: "POST",
      headers,
      body: raw + (tamper ? " " : ""),
    }),
  );
}

test("signature covers exact bytes and a repeated delivery is acknowledged once", async () => {
  assert.equal((await send("a", "payment.succeeded", payment, true)).status, 401);
  assert.equal(webhookEvent.rows.size, 0);
  for (let i = 0; i < 2; i++) assert.equal((await send("a", "payment.succeeded", payment)).status, 200);
  assert.ok(webhookEvent.rows.get("a")?.processedAt);
  assert.equal(purchase.rows.size, 1);
  assert.equal(purchase.rows.get("pay")?.dodoCustomerId, "cust");
  assert.equal(entitlement.rows.size, 1);
});
test("distinct deliveries of a monitoring payment and subscription share one null-audit grant", async () => {
  const sql = readFileSync("prisma/migrations/20261213130000_billing/migration.sql", "utf8");
  assert.match(
    sql,
    /CREATE UNIQUE INDEX "Entitlement_kind_source_host_key" ON "Entitlement"\("kind","source"\) WHERE "auditId" IS NULL/,
  );
  for (const id of ["a", "b"])
    await send(id, "payment.succeeded", { ...payment, subscription_ids: ["sub"] });
  assert.equal(entitlement.rows.size, 1);
  await send("c", "subscription.active", subscription);
  await send("d", "subscription.renewed", subscription);
  assert.equal(entitlement.rows.size, 1);
  assert.equal(dodoSubscription.rows.size, 1);
  await send("e", "subscription.cancelled", subscription);
  assert.equal([...entitlement.rows.values()][0].status, "revoked");
});
test("a report grants 30 days of monitoring and refund revokes both even after replay", async () => {
  const report = { ...payment, metadata: { ...metadata, plan: "report", auditId: "audit" } };
  await send("a", "payment.succeeded", report);
  const grants = [...entitlement.rows.values()];
  assert.equal(grants.length, 2);
  const end = grants.find((g) => g.kind === "monitoring")!.expiresAt as Date;
  assert.equal(+end - Number(purchase.rows.get("pay")!.createdAt), 30 * 86400000);
  await send("b", "refund.succeeded", { payment_id: "pay" });
  await send("c", "payment.succeeded", report);
  assert.equal(purchase.rows.get("pay")?.status, "refunded");
  assert.ok(grants.every((g) => g.status === "revoked"));
});
test("unknown events, failed payments and invalid payloads do not grant", async () => {
  assert.equal((await send("a", "other", {})).status, 200);
  assert.ok(webhookEvent.rows.get("a")?.processedAt);
  await send("b", "payment.failed", payment);
  assert.equal(purchase.rows.get("pay")?.status, "failed");
  assert.equal((await send("c", "payment.succeeded", {})).status, 500);
  assert.ok(webhookEvent.rows.get("c")?.error);
  assert.equal(entitlement.rows.size, 0);
});

test("holds keep access and expiry ends it", async () => {
  await send("a", "subscription.active", subscription);
  for (const status of ["on_hold", "past_due", "expired"]) {
    await send(status, "subscription." + status, subscription);
    assert.equal(dodoSubscription.rows.get("sub")?.status, status);
    assert.equal([...entitlement.rows.values()][0].status, status === "expired" ? "revoked" : "active");
  }
});

test("failed handler returns 500 and the same delivery retries once before acknowledgement", async (t) => {
  const upsert = t.mock.method(purchase, "upsert");
  upsert.mock.mockImplementationOnce(() => {
    throw new Error("temporary failure");
  });
  const deliver = () => send("retry", "payment.succeeded", payment);
  assert.equal((await deliver()).status, 500);
  const event = webhookEvent.rows.get("retry")!;
  assert.equal(event.processedAt, null);
  assert.equal(event.error, "temporary failure");
  assert.equal(entitlement.rows.size, 0);
  assert.equal((await deliver()).status, 200);
  assert.ok(event.processedAt);
  assert.equal(event.error, null);
  assert.equal((await deliver()).status, 200);
  assert.equal(upsert.mock.callCount(), 2);
  assert.equal(purchase.rows.size, 1);
  assert.equal(entitlement.rows.size, 1);
});

test("standalone monitoring expires 40 days after purchase without extending on replay", async () => {
  await send("first", "payment.succeeded", payment);
  await send("second", "payment.succeeded", payment);
  const [grant] = entitlement.rows.values();
  assert.equal(grant.source, "purchase:pay");
  assert.equal(Number(grant.expiresAt) - Number(purchase.rows.get("pay")!.createdAt), 40 * 86400000);
});

test("cancellation revokes fallback monitoring only for the same user and host", async () => {
  for (const [payment_id, fields] of Object.entries({
    match: {},
    otherHost: { hostname: "other.test" },
    otherUser: { userId: "other" },
    report: { plan: "report", auditId: "audit" },
  })) {
    await send(payment_id, "payment.succeeded", {
      ...payment,
      payment_id,
      metadata: { ...metadata, ...fields },
    });
  }
  assert.equal((await send("cancel", "subscription.cancelled", subscription)).status, 200);
  assert.equal(entitlement.rows.size, 5);
  for (const grant of entitlement.rows.values()) {
    assert.equal(grant.status, grant.source === "purchase:match" ? "revoked" : "active");
  }
});
