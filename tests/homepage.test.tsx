import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import { Hero } from "../components/landing/orange/Hero";
import { ExampleReport, Sections } from "../components/landing/orange/Sections";
import { EvidenceReport } from "../components/report/EvidenceReport";
import type { EvidenceReport as Report } from "../lib/report/load";
import sample from "../lib/engine/sample.json";

const report = sample as unknown as Report;
test("homepage uses two saved findings, five questions and a permission notice", () => {
  const html = renderToStaticMarkup(
    <>
      <Hero checkCount={52}>
        <ExampleReport />
      </Hero>
      <Sections findings={report.findings} />
    </>,
  );
  assert.match(html, /Example report: a real audit of nodejs.org/);
  assert.equal(html.match(/class="answer-state /g)?.length, 4);
  assert.match(html, /own or are authorised to test/);
  assert.equal(html.match(/<details/g)?.length, 5);
  assert.equal(html.match(/<article/g)?.length, 2);
  assert.match(html, /&lt;title&gt;Node.js&lt;\/title&gt;/);
  assert.match(html, /\d{3,} bytes/);
  assert.doesNotMatch(html, /npm ci|trust.no-csp/);
});
test("homepage shows the proof block only when both saved findings are present", () => {
  const incomplete = report.findings.filter((f) => f.checkId !== "search.duplicate-titles");
  const heading = /Two findings from one scan/;
  assert.doesNotMatch(renderToStaticMarkup(<Sections findings={incomplete} />), heading);
  assert.match(renderToStaticMarkup(<Sections findings={report.findings} />), heading);
});
test("Start here links to the first three complete findings without removing any", () => {
  const html = renderToStaticMarkup(
    <EvidenceReport report={report} mode="sample" viewerId={null} />,
  );
  const [above, below] = html.split('id="findings"');
  const summary = above.split('id="start-title"')[1];
  assert.equal(summary.match(/href="#f-/g)?.length, 3);
  for (const [i, f] of report.findings.entries()) {
    if (i < 3) {
      assert.ok(summary.includes('href="#f-' + f.checkId + '"'));
      assert.ok(summary.includes(f.fix[0]));
    }
    assert.ok(below.includes('id="f-' + f.checkId + '"'));
  }
});
