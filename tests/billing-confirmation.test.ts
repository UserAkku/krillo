import { test } from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@prisma/client";

test("return requires both the matching purchase and its active grant", async () => {
  let paid = false;
  let granted = false;
  global.prisma = {
    audit: { findFirst: async () => ({ hostname: "test.site" }) },
    purchase: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        assert.equal(where.userId, "owner");
        assert.equal(where.auditId, "target");
        assert.equal(where.status, "succeeded");
        assert.equal(where.dodoPaymentId, "p1");
        return paid ? { dodoPaymentId: "p1" } : null;
      },
    },
    entitlement: {
      findFirst: async ({ where }: { where: Record<string, unknown> }) => {
        assert.equal(where.source, "purchase:p1");
        assert.equal(where.status, "active");
        assert.equal(where.auditId, "target");
        assert.equal(where.userId, "owner");
        return granted ? { id: "grant" } : null;
      },
    },
  } as unknown as PrismaClient;
  const { confirmation } = await import("../lib/billing/confirmation");
  const poll = () =>
    confirmation("owner", new URLSearchParams("plan=report&auditId=target&since=123&payment_id=p1"));
  assert.deepEqual(await poll(), { received: false, confirmedAuditId: null });
  paid = true;
  assert.deepEqual(await poll(), { received: true, confirmedAuditId: null });
  granted = true;
  assert.deepEqual(await poll(), { received: true, confirmedAuditId: "target" });
});
