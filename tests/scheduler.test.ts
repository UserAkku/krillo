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
  assert.deepEqual(counts, { Fixed: 1, "Still passing": 0, "Did not apply": 0, New: 1, "Still failing": 1, "Still not measured": 1 });
  assert.deepEqual(flips.map((f) => f.checkId).sort(), ["rule0", "rule1"]);
});

test("one owner email for multiple flips, none for a baseline, unchanged checks", async () => {
  const messages: Parameters<typeof sendEmail>[0][] = [];
  const send: typeof sendEmail = async (message) => {
    messages.push(message);
    return { success: true, messageId: "fixture" };
  };
  const before = checks("pass", "fail", "error");
  for (const [a, b] of [
    [[], before],
    [before, before],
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
  assert.match(messages[0].htmlContent, /\/billing/);
  await notifyChanges(target, "next", before, checks("error", "not_measured", "warn"), send);
  assert.match(messages[1].htmlContent, /fail → not_measured/);
  assert.match(messages[1].htmlContent, /error → warn/);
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

test("two clean scans show 52 still passing, zero fixed and no email", async () => {
  const clean = checks(...Array(52).fill("pass"));
  const { counts, flips } = compareChecks(clean, clean);
  assert.equal(counts.Fixed, 0);
  assert.equal(counts["Still passing"], 52);
  assert.deepEqual(flips, []);
  assert.equal(await notifyChanges(target, "current", clean, clean, async () => assert.fail("unexpected email")), false);
});

test("every ID counts once, including unchanged passes and checks in only one scan", () => {
  const before = checks("pass", "error", "warn", "fail", "pass");
  const after = [
    ...checks("pass", "pass", "fail", "error"),
    { checkId: "added", status: "warn" },
    { checkId: "irrelevant", status: "not_applicable" },
  ];
  const { counts, flips } = compareChecks(before, after);
  assert.deepEqual(counts, { Fixed: 1, "Still passing": 1, "Did not apply": 1, New: 1, "Still failing": 1, "Still not measured": 2 });
  assert.equal(Object.values(counts).reduce((a, b) => a + b), new Set([...before, ...after].map(c => c.checkId)).size);
  assert.deepEqual(flips.map(f => f.checkId), ["rule1", "rule3", "rule4", "added"]);
});
