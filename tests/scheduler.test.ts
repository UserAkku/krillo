import { test } from "node:test";
import assert from "node:assert/strict";
import { notifyChanges } from "../lib/billing/scheduler";
import { compareChecks } from "../lib/report/compare";
import { GET } from "../app/api/cron/monitor/route";
import type { sendEmail } from "../lib/mail";

const target = {
  userId: "owner",
  hostname: "site.test",
  previousId: "previous",
  email: "owner@site.test",
};
const checks = (...statuses: string[]) => statuses.map((status, i) => ({ checkId: "rule" + i, status }));

test("monitor compares by ID, including both directions of a flip", () => {
  const { counts, flips } = compareChecks(
    checks("pass", "fail", "fail", "not_measured"),
    checks("fail", "pass", "fail", "error").reverse(),
  );
  assert.deepEqual(counts, { Fixed: 1, New: 1, "Still failing": 1, "Still not measured": 1 });
  assert.deepEqual(flips.map((f) => f.checkId).sort(), ["rule0", "rule1"]);
});

test("one owner email for multiple flips, none for a baseline, unchanged or unmeasured checks", async () => {
  const messages: Parameters<typeof sendEmail>[0][] = [];
  const send: typeof sendEmail = async (message) => {
    messages.push(message);
    return { success: true, messageId: "fixture" };
  };
  const before = checks("pass", "fail", "error");
  for (const [a, b] of [
    [[], before],
    [before, before],
    [before, checks("error", "not_measured", "pass")],
  ]) {
    assert.equal(await notifyChanges(target, "current", a, b, send), false);
  }
  assert.equal(messages.length, 0);
  assert.equal(
    await notifyChanges(target, "current", before, checks("fail", "pass", "error"), send),
    true,
  );
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to, target.email);
  assert.match(messages[0].htmlContent, /pass → fail/);
  assert.match(messages[0].htmlContent, /fail → pass/);
  assert.match(messages[0].htmlContent, /\/audit\/current/);
});

test("cron fails closed and accepts no query string secret", async () => {
  const original = process.env.CRON_SECRET;
  try {
    delete process.env.CRON_SECRET;
    const req = new Request("https://site.test/api/cron/monitor?secret=fixture");
    assert.equal((await GET(req)).status, 503);
    process.env.CRON_SECRET = "fixture";
    assert.equal((await GET(req)).status, 401);
    assert.equal(
      (await GET(new Request(req, { headers: { Authorization: "Bearer invalid" } }))).status,
      401,
    );
  } finally {
    if (original === undefined) delete process.env.CRON_SECRET;
    else process.env.CRON_SECRET = original;
  }
});
