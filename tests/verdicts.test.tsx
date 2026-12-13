import assert from "node:assert/strict";
import { test } from "node:test";
import { renderToStaticMarkup } from "react-dom/server";
import { CATALOG } from "../lib/engine/catalog";
import {
  groups,
  MIN_MEASURED,
  verdicts,
  verdictChanges,
  type VerdictCheck,
} from "../lib/report/verdicts";
import { Verdicts } from "../components/report/Verdicts";
import { presentReport } from "../lib/report/measurement";
import type { EvidenceReport } from "../lib/report/load";
import sample from "../lib/engine/sample.json";

const cases = {
  ai: ["ai.robots-blocks-all", "ai.content-not-in-html"],
  google: ["ai.noindex-pages", "search.duplicate-titles"],
  speed: ["speed.slow-server", "speed.render-blocking"],
  trust: ["search.http-served", "trust.no-csp"],
};
const pass = (checkId: string): VerdictCheck => ({ checkId, status: "pass" });
test("every catalog check belongs to exactly one owner question", () => {
  assert.deepEqual(Object.values(groups).flat().sort(), CATALOG.map((c) => c.id).sort());
});
for (const key of Object.keys(groups) as (keyof typeof groups)[]) {
  const [blocker, other] = cases[key];
  const result = (rows: VerdictCheck[]) => verdicts(rows).find((v) => v.group === key)!;
  const all = groups[key].map(pass);
  test(key + " explains each partial failure with a complete statement", () => {
    let tested = 0;
    for (const checkId of groups[key]) {
      const answer = result([...all, { checkId, status: "fail" }]);
      if (answer.state !== "partly") continue;
      tested++;
      assert.match(answer.sentence, /^Partly - .+\b(is|are|has|have|can|could|does|do|lack|lacks|lists|links|takes|shifts|exceed|use|delay|loads|load|sends|tell)\b.+\.$/, checkId);
      assert.doesNotMatch(answer.sentence, /needs attention|one of the checks/i);
    }
    assert.ok(tested > 0);
  });
  test(key + " requires the measured minimum even for a blocker", () => {
    const boundary = all.slice(0, MIN_MEASURED);
    assert.equal(result(boundary).state, "yes");
    const below = boundary.slice(1);
    for (const status of ["not_measured", "info", "error", "not_applicable"]) {
      const v = result([...below, { ...boundary[0], status }]);
      assert.equal(v.state, "not_measured");
      assert.match(v.sentence, /^We could not tell/);
    }
    assert.equal(result([{ checkId: blocker, status: "fail" }]).state, "not_measured");
    assert.equal(result([...below, ...below]).state, "not_measured");
  });
  test(key + " applies blocker precedence and compares no to partly", () => {
    const partial = all.map((c) => (c.checkId === other ? { ...c, status: "warn" } : c));
    const blocked = partial.map((c) => (c.checkId === blocker ? { ...c, status: "fail" } : c));
    assert.equal(result(all).state, "yes");
    assert.equal(result(partial).state, "partly");
    assert.equal(
      result(partial.map((c) => (c.checkId === other ? { ...c, status: "fail" } : c))).state,
      "partly",
    );
    assert.equal(result(blocked).state, "no");
    assert.deepEqual(verdictChanges(blocked, partial), [
      { question: result(all).question, from: "no", to: "partly" },
    ]);
  });
}

test("AI separates a small response from a refused request and names the affected crawler", () => {
  function answer(status: number) {
    const rows = groups.ai.map(pass);
    rows.push({
      checkId: "ai.firewall-blocks-ai",
      status: "fail",
      value: { browserBytes: 1000, probes: [{ agent: "GPTBot", status, bytes: 50 }] },
    });
    return verdicts(rows)[0];
  }
  assert.equal(answer(403).state, "no");
  assert.equal(answer(200).state, "partly");
  assert.match(answer(200).sentence, /GPTBot/);
});
test("speed uses the saved median, HTML size and unique affected files", () => {
  const rows = groups.speed.map(pass);
  rows.push(
    { checkId: "speed.slow-server", status: "pass", value: { medianMs: 120 } },
    { checkId: "speed.page-weight", status: "pass", value: { htmlBytes: 102400, totalBytes: 204800 } },
  );
  assert.match(verdicts(rows)[2].sentence, /120 ms and ships 100 KB/);
  const files = [{ url: "a.js" }, { url: "b.js" }];
  rows.push(
    { checkId: "speed.weak-cache", status: "warn", value: { weak: files } },
    { checkId: "speed.no-compression", status: "fail", value: { uncompressed: files } },
  );
  assert.match(verdicts(rows)[2].sentence, /200 KB, and 2 of its files/);
  rows.push({ checkId: "speed.slow-server", status: "fail", value: { medianMs: 3700 } });
  assert.match(verdicts(rows)[2].sentence, /3.7 s to answer/);
  rows.push(
    { checkId: "speed.slow-server", status: "pass", value: { medianMs: 120 } },
    { checkId: "speed.page-weight", status: "fail", value: { totalBytes: 6000000 } },
  );
  assert.equal(verdicts(rows)[2].state, "no");
});
test("trust distinguishes four absent headers, plain HTTP and a plain-URL error", () => {
  const rows = groups.trust.map(pass);
  rows.push({ checkId: "search.http-served", status: "fail", value: { status: 404 } });
  assert.equal(verdicts(rows)[3].state, "partly");
  rows.push({ checkId: "search.http-served", status: "fail", value: { status: 200 } });
  assert.match(verdicts(rows)[3].sentence, /without HTTPS/);
  rows.push(pass("search.http-served"));
  for (const name of ["hsts", "csp", "nosniff", "frame-protection"])
    rows.push({ checkId: "trust.no-" + name, status: "warn" });
  assert.match(verdicts(rows)[3].sentence, /^No - all four/);
});
test("sample and report answers agree and only measured evidence can change the state", () => {
  const report = structuredClone(sample) as unknown as EvidenceReport;
  const { checks } = presentReport(report, true);
  const preview = renderToStaticMarkup(<Verdicts checks={checks} samplePreview />);
  const full = renderToStaticMarkup(<Verdicts checks={checks} />);
  for (const v of verdicts(checks)) {
    assert.ok(preview.includes(v.question) && full.includes(v.question));
    assert.ok(preview.includes(v.sentence) && full.includes(v.sentence));
  }
  assert.equal(full.match(/<details/g)?.length, 4);
  assert.equal(full.match(/href="#check-/g)?.length, CATALOG.length);
  for (const row of report.checks.filter((c) => c.checkId.startsWith("speed."))) row.evidence = [];
  assert.equal(verdicts(presentReport(report, true).checks)[2].state, "not_measured");
});
