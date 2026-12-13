import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import type { PrismaClient, Audit } from "@prisma/client";
import { money } from "../lib/billing/prices";
import { compareChecks } from "../lib/report/compare";

test("currency display uses ISO minor units", () => {
  assert.equal(money(1234, "USD"), "$12.34");
  assert.equal(money(1234, "JPY"), "¥1,234");
  assert.match(money(1234, "KWD"), /1\.234/);
});

function checkResults(...statuses: string[]) {
  return statuses.map((status, i) => ({ status, checkId: "check" + i }));
}
test("comparison counts use check IDs and include changes in evidence", () => {
  const diff = compareChecks(
    checkResults("fail", "warn", "pass", "error", "not_measured", "pass"),
    checkResults("pass", "fail", "warn", "not_measured", "fail", "error").reverse(),
  );
  assert.deepEqual(diff.counts, { Fixed: 1, "Still passing": 0, "Did not apply": 0, "Still failing": 1, New: 2, "Still not measured": 2 });
  assert.deepEqual(diff.flips.map((f) => f.checkId).sort(), ["check0", "check2", "check4", "check5"]);
});

const grants: { source: string; hostname: string }[] = [];
let owned = false;
let count = 10;
const history = ["fail", "pass", "fail"].map((status, i) => ({
  id: "scan" + i,
  createdAt: new Date(2026, 1, 1 + i),
  checkResults: [
    { checkId: "search.missing-title", status, value: { pages: 2, missing: [] } },
    {
      checkId: "ai.noindex-pages",
      status: i === 0 ? "fail" : "pass",
      value: { noindex: i === 0 ? ["/"] : [], pages: 1 },
    },
    { checkId: "search.no-sitemap", status: "pass", value: { found: true, urls: 1 } },
    { checkId: "search.duplicate-titles", status: "warn", value: { pages: 2, duplicates: [] } },
  ].map((c) => ({ ...c, evidence: [{ artefactId: "a", excerpt: "evidence" }] })),
}));
global.prisma = {
  user: { findUnique: async () => ({ auditsToday: count, lastAuditDate: new Date() }) },
  audit: {
    findMany: async ({ where }: { where: { userId: string; hostname: string } }) => {
      assert.equal(where.userId, "owner");
      assert.equal(where.hostname, "site.test");
      return history;
    },
    findUnique: async () => ({ hostname: "site.test" }),
  },
  entitlement: { findFirst: async () => (owned ? { id: "grant" } : null), findMany: async () => grants },
  dodoSubscription: { findFirst: async () => ({ currentPeriodEnd: new Date() }) },
  purchase: { findFirst: async () => null },
} as unknown as PrismaClient;

test("the owner can compare earlier and later scans, shared visitors only get the upgrade card", async () => {
  delete process.env.DODO_PAYMENTS_API_KEY;
  const { PaidLayer } = await import("../components/report/PaidLayer");
  const audit = {
    userId: "owner",
    hostname: "site.test",
    id: "scan1",
    url: "https://site.test",
  } as Audit;
  const render = async (viewerId: string | null) =>
    renderToStaticMarkup(await PaidLayer({ viewerId, audit }));
  assert.match(await render("owner"), /See pricing/);
  owned = true;
  for (const viewer of ["visitor", null]) {
    const html = await render(viewer);
    assert.match(html, /See pricing/);
    assert.doesNotMatch(html, /scan0|scan2/);
  }
  const html = await render("owner");
  for (const label of ["Fixed", "Still passing", "Still failing", "New", "Still not measured", "Did not apply"]) {
    assert.ok(html.includes(`<dt>${label}</dt>`));
  }
  assert.match(html, /scan0/);
  assert.match(html, /scan2/);
  assert.match(html, /no → partly/);
  assert.match(html, /fail → pass/);
  assert.match(html, /pass → fail/);
  audit.id = "scan0";
  assert.match(await render("owner"), /Run a new audit/);
});

test("only the monitoring product lifts the ten-scan cap, up to 100", async () => {
  const { dailyLimitReached } = await import("../lib/scan/service");
  const { monitoringPlan } = await import("../lib/billing/monitoring");
  assert.equal(await dailyLimitReached("owner"), true);
  grants.push({ hostname: "site.test", source: "purchase:report" });
  assert.equal(await dailyLimitReached("owner"), true);
  grants.push({ hostname: "site.test", source: "subscription:sub" });
  assert.equal((await monitoringPlan("owner")).sites, 1);
  count = 99;
  assert.equal(await dailyLimitReached("owner"), false);
  count = 100;
  assert.equal(await dailyLimitReached("owner"), true);
});

test("missing configuration and an unresolved product explain the same closed pricing state", async (t) => {
  const { pricingStatus, resolvePrices } = await import("../lib/billing/prices");
  const warn = t.mock.method(console, "warn", () => {});
  const error = t.mock.method(console, "error", (..._args: unknown[]) => {});
  delete process.env.DODO_PAYMENTS_API_KEY;
  const missing = await pricingStatus();
  assert.match(missing.reason!, /DODO_PAYMENTS_API_KEY/);
  assert.equal(missing.prices, null);
  assert.ok(warn.mock.callCount());
  const invalid = await resolvePrices("invalid-id", "monthly", async () => {
    throw new Error("private provider detail");
  });
  assert.deepEqual(invalid, { prices: null, reason: "report_product_unresolved" });
  assert.ok(error.mock.calls[0].arguments.includes("invalid-id"));
});
