import assert from 'node:assert/strict';
import { test } from 'node:test';
import { renderToStaticMarkup } from 'react-dom/server';
import { EvidenceReport } from '../components/report/EvidenceReport';
import { buildContext } from '../lib/engine/context';
import { Recorder } from '../lib/engine/record';
import { speedChecks } from '../lib/engine/checks/speed';
import { runAudit } from '../lib/engine/run';
import { toReportSnapshot } from '../lib/report/snapshot';
import { installFixtureFetch } from './fixtures/sites';

async function scan(overrides: Record<string, () => Response> = {}) {
  const restore = installFixtureFetch({ psi: 'field' });
  const fixture = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    return overrides[url.pathname]?.() ?? fixture(input, init);
  };
  try {
    const result = await runAudit('shop.test', { psiKey: 'test-key' });
    const report = toReportSnapshot(result);
    const html = renderToStaticMarkup(<EvidenceReport report={report} mode="sample" viewerId={null} />);
    return { html, facts: result.facts, check: (id: string) => report.checks.find(c => c.checkId === id)! };
  } finally {
    restore();
  }
}

test('11 field data shows the window and discards the LCP boundary', async () => {
  const { facts, check, html } = await scan();
  assert.ok(!('sampleSize' in facts.psi!));
  assert.deepEqual(check('speed.no-field-data').value, { source: 'field' });
  assert.ok(html.includes('Real users · last 28 days'));
});

test('12 a soft 404 leaves all three robots checks unmeasured', async () => {
  const { facts, check } = await scan({ '/robots.txt': () => new Response('<html>Missing</html>') });
  assert.equal(facts.robotsFound, false);
  for (const id of ['search.no-robots', 'ai.robots-blocks-all', 'ai.robots-blocks-ai-bots']) {
    assert.equal(check(id).status, 'not_measured');
    assert.match(check(id).reason!, /was not a robots\.txt/);
  }
  assert.equal((await scan({ '/robots.txt': () => new Response('', { status: 404 }) })).check('search.no-robots').status, 'warn');
});

test('13 cite the second robots tag when it carries noindex', async () => {
  const { check } = await scan({ '/bags': () => new Response('<meta name="robots" content="index">\n<meta name="robots" content="noindex">') });
  const row = check('ai.noindex-pages');
  assert.equal(row.status, 'fail');
  assert.match(row.evidence[0].excerpt, /content="noindex"/);
});

test('14 only finite response times contribute to the median', async () => {
  const restore = installFixtureFetch();
  try {
    const ctx = await buildContext('shop.test', { psiKey: 'test-key' });
    async function measure() {
      const recorder = new Recorder(ctx.store);
      await speedChecks(ctx, recorder);
      return recorder.finish().find(c => c.checkId === 'speed.slow-server')!;
    }
    for (const page of ctx.pages) page.ms = NaN;
    const missing = await measure();
    assert.equal(missing.status, 'not_measured');
    assert.match(missing.reason!, /response times were not recorded/i);
    ctx.home.ms = 300;
    assert.deepEqual((await measure()).value, { medianMs: 300, pages: 1 });
  } finally {
    restore();
  }
});

test('15 show partial crawl scope and retain unread paths', async () => {
  const { facts, html } = await scan({ '/bags': () => new Response('', { status: 503 }) });
  assert.equal(facts.pagesUnread, 1);
  assert.deepEqual(facts.unreadPaths, ['/bags']);
  assert.ok(html.includes('Of 3 pages requested, 2 were read and 1 could not be read.'));
});
