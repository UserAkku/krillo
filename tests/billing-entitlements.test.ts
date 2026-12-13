import { test } from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@prisma/client";
import { dodoConfig, dodoClient } from "../lib/billing/dodo";

type Grant = {
  userId: string;
  kind: string;
  auditId: string | null;
  hostname: string;
  status: string;
  expiresAt: Date | null;
};
const rows: Grant[] = [];
global.prisma = {
  audit: {
    findUnique: ({ where }: { where: { id: string } }) => ({
      hostname: where.id === "third" ? "other.test" : "site.test",
    }),
  },
  entitlement: {
    findFirst: ({ where }: { where: Partial<Grant> & { OR: { expiresAt: null | { gt: Date } }[] } }) =>
      rows.find(
        (row) =>
          row.userId === where.userId &&
          row.kind === where.kind &&
          row.status === where.status &&
          (where.auditId === undefined || where.auditId === row.auditId) &&
          (typeof where.hostname !== "string" || where.hostname === row.hostname) &&
          where.OR.some(({ expiresAt }) =>
            expiresAt === null ? row.expiresAt === null : row.expiresAt && row.expiresAt > expiresAt.gt,
          ),
      ),
  },
} as unknown as PrismaClient;
test("report access is scoped by user and audit, monitoring by host and expiry", async () => {
  const { hasReportAccess, hasActiveMonitoring } = await import("../lib/billing/entitlements");
  const access = (audit: string) => hasReportAccess("u", audit);
  assert.equal(await access("first"), false);
  const grant: Grant = {
    userId: "u",
    kind: "report",
    auditId: "first",
    hostname: "site.test",
    status: "active",
    expiresAt: null,
  };
  rows.push(grant);
  assert.equal(await access("first"), true);
  assert.equal(await access("second"), false);
  assert.equal(await hasReportAccess("other", "first"), false);
  grant.status = "revoked";
  assert.equal(await access("first"), false);
  rows.push({
    ...grant,
    status: "active",
    kind: "monitoring",
    auditId: null,
    expiresAt: new Date(Date.now() + 60000),
  });
  assert.equal(await hasActiveMonitoring("u"), true);
  assert.equal(await access("first"), true);
  assert.equal(await access("second"), true);
  assert.equal(await access("third"), false);
  rows[1].expiresAt = new Date(0);
  assert.equal(await access("second"), false);
});
test("unconfigured client is disabled and a test key cannot reach live", () => {
  delete process.env.DODO_PAYMENTS_API_KEY;
  assert.equal(dodoClient(), null);
  process.env.DODO_PAYMENTS_API_KEY = "dodo_test_fixture";
  process.env.DODO_PAYMENTS_ENVIRONMENT = "live_mode";
  assert.equal(dodoConfig().environment, "test_mode");
});
