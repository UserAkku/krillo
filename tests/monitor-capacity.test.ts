import { test } from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@prisma/client";
import { installFixtureFetch } from "./fixtures/sites";

test("authorised cron reports due, scanned and deferred sites and logs the backlog", async (t) => {
  const targets = ["shop.test", "other.test", "waiting.test"].map((hostname) => ({
    hostname, userId: "owner", email: "owner@shop.test", previousId: null,
  }));
  global.prisma = {
    $queryRaw: async () => targets,
    $transaction: async () => {},
  } as unknown as PrismaClient;
  const { GET } = await import("../app/api/cron/monitor/route");
  const original = process.env.CRON_SECRET;
  t.after(() => {
    if (original === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = original;
  });
  process.env.CRON_SECRET = "fixture";
  t.after(installFixtureFetch({ psi: "field" }));
  const log = t.mock.method(console, "log", () => {});
  const response = await GET(new Request("https://site.test/api/cron/monitor", {
    headers: { authorization: "Bearer fixture" },
  }));
  const capacity = { due: 3, scanned: 2, deferred: 1 };
  assert.deepEqual(await response.json(), { ...capacity, attempted: 2, failed: 0, emailed: 0 });
  assert.deepEqual(log.mock.calls.find(c => c.arguments[0] === "Monitoring capacity")?.arguments[1],
    { ...capacity, deferredHosts: ["waiting.test"] });
});
