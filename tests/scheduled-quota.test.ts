import { test } from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@prisma/client";

test("scheduled scans neither read nor increment the owner's quota", async (t) => {
  const read = t.mock.fn(async () => ({ auditsToday: 999, lastAuditDate: new Date() }));
  const write = t.mock.fn();
  const store = t.mock.fn(async () => {});
  global.prisma = { user: { findUnique: read, update: write }, $transaction: store } as unknown as PrismaClient;
  const { runAndStoreScan } = await import("../lib/scan/service");
  const { installFixtureFetch } = await import("./fixtures/sites");
  t.after(installFixtureFetch({ psi: "field" }));
  const result = await runAndStoreScan("shop.test", "owner", { scheduled: true });
  assert.ok(result.ok);
  assert.equal(store.mock.callCount(), 1);
  assert.equal(read.mock.callCount(), 0);
  assert.equal(write.mock.callCount(), 0);
});
