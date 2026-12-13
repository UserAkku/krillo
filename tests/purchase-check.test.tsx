import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import type { Audit, PrismaClient } from "@prisma/client";

const unavailable = async () => { throw new Error("database unavailable"); };
global.prisma = {
  entitlement: { findFirst: unavailable },
  purchase: { findMany: unavailable },
  dodoSubscription: { findMany: async () => [] },
} as unknown as PrismaClient;

const notice = "We could not confirm your purchase just now. Nothing you paid for has been lost.";

test("an entitlement outage shows a notice without an upgrade card or private history", async (t) => {
  const { PaidLayer } = await import("../components/report/PaidLayer");
  const log = t.mock.method(console, "error", () => {});
  const audit = { id: "audit1", userId: "owner" } as Audit;
  const { EvidenceReport } = await import("../components/report/EvidenceReport");
  const sample = (await import("../lib/engine/sample.json")).default;
  const report = { ...sample, audit: { ...sample.audit, ...audit } } as unknown as import("../lib/report/load").EvidenceReport;
  const layer = await PaidLayer({ audit, viewerId: "owner" });
  const html = renderToStaticMarkup(<EvidenceReport report={report} viewerId="owner" layer={layer} />);
  assert.match(html, /Audit report/);
  assert.match(html, /id="findings"/);
  assert.ok(html.includes(notice));
  assert.doesNotMatch(html, /See pricing|\/pricing|One scan, no history|Scan comparison|database unavailable/);
  assert.deepEqual(log.mock.calls[0].arguments, [
    "Purchase check failed", { userId: "owner", auditId: "audit1", message: "database unavailable" },
  ]);
});

test("billing renders the notice instead of empty purchase and subscription states", async (t) => {
  const authPath = require.resolve("../lib/auth");
  const original = require.cache[authPath];
  require.cache[authPath] = { exports: { auth: async () => ({ user: { id: "owner" } }) } } as NodeModule;
  t.after(() => { require.cache[authPath] = original; });
  const { default: Billing } = await import("../app/billing/page");
  const log = t.mock.method(console, "error", () => {});
  const html = renderToStaticMarkup(await Billing({ searchParams: {} }));
  assert.match(html, /<h1>Billing<\/h1>/);
  assert.ok(html.includes(notice));
  assert.doesNotMatch(html, /No purchases|No subscriptions|See pricing|\/pricing|database unavailable/);
  assert.deepEqual(log.mock.calls[0].arguments, [
    "Purchase check failed", { userId: "owner", auditId: null, message: "database unavailable" },
  ]);
});
