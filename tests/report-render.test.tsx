/**
 * Render-time assertions: the report component itself, fed real engine output
 * through the same snapshot path the sample report uses. If a change ever lets a
 * bare score, an evidence-less finding or a scored unmeasured pillar reach the
 * page, this fails the build.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { renderToStaticMarkup } from 'react-dom/server';
import { runAudit } from '../lib/engine/run';
import { toReportSnapshot } from '../lib/report/snapshot';
import { EvidenceReport } from '../components/report/EvidenceReport';
import { installFixtureFetch } from './fixtures/sites';
import type { EvidenceReport as Report } from '../lib/report/load';

const html: Record<string, string> = {};
const snaps: Record<string, Report> = {};
let restore: () => void;

before(async () => {
  restore = installFixtureFetch({ psi: 'field' });
  for (const site of ['shop.test', 'down.test']) {
    snaps[site] = toReportSnapshot(await runAudit(site, { psiKey: 'test-key' }), site);
    html[site] = renderToStaticMarkup(<EvidenceReport report={snaps[site]} mode="sample" viewerId={null} />);
  }
});
after(() => restore());

/** Visible text, without the quoted evidence (which is the site's own content). */
function visibleText(markup: string): string {
  return markup
    .replace(/<pre[\s\S]*?<\/pre>/g, ' ')
    .replace(/<style[\s\S]*?<\/style>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z]+;/g, ' ');
}

describe('the rendered report', () => {
  for (const site of ['shop.test', 'down.test']) {
    test(`${site}: no bare score anywhere on the page`, () => {
      const text = visibleText(html[site]);
      assert.doesNotMatch(text, /\b\d{1,3}\s*\/\s*100\b/, 'a "/100" score is on the page');
      // The only place the word may appear is the sentence promising there is none.
      assert.doesNotMatch(text.replace(/never a score/g, ''), /\bscore\b/i, 'the word "score" is on the page');
      assert.doesNotMatch(text, /\b\d{1,3}\s*%/, 'a percentage is on the page');
    });
  }

  test('informational reasons show the check title and its available measurement', () => {
    const report = structuredClone(snaps['shop.test']);
    const check = report.checks.find(c => c.checkId === 'speed.no-field-data')!;
    check.status = 'info';
    check.reason = null;
    check.value = { source: 'lab' };
    const render = () => renderToStaticMarkup(<EvidenceReport report={report} mode="sample" viewerId={null} />);
    const page = render();
    const title = check.catalog!.title.replaceAll("'", '&#x27;');
    assert.ok(page.includes(`<li><strong>${title}</strong> — Lab test · single run</li>`));
    assert.doesNotMatch(page, /No reason was recorded/);

    check.value = null;
    assert.ok(render().includes(`<li><strong>${title}</strong></li>`));
  });

  test('every finding renders with its measured value and at least one piece of evidence', () => {
    const cards = html['shop.test'].split('<article class="r-finding"').slice(1);
    assert.equal(cards.length, snaps['shop.test'].findings.length, 'a finding did not render');
    assert.ok(cards.length > 0, 'the fixture should produce findings');
    for (const card of cards) {
      assert.match(card, /What we measured/);
      assert.match(card, /class="r-ev"/, 'a finding rendered without evidence');
      assert.match(card, /class="r-pre r-ev-excerpt"/, 'a finding rendered without an excerpt');
    }
  });

  test('a pillar with fewer than three measured checks shows "Not measured" and its reasons, never a count', () => {
    const page = html['down.test'];
    const pillars = page.split('<div class="r-pillar ').slice(1);
    assert.equal(pillars.length, 4);
    for (const p of pillars) {
      assert.ok(p.startsWith('not_measured'), 'an unreachable site has a measured pillar');
      assert.match(p, /Not measured/);
      assert.match(p, /Why there is no result/);
      assert.doesNotMatch(p.split('<details')[0], /\d+<\/b> of \d+ measured checks passed/, 'an unmeasured pillar shows a count');
    }
  });

  test('a measured pillar shows the count it was given, and every check it counted is listed', () => {
    const page = html['shop.test'];
    for (const p of snaps['shop.test'].pillars.filter((x) => x.state === 'measured')) {
      assert.ok(page.includes(`<b>${p.passed}</b> of ${p.measured} measured checks passed`), `${p.label} count missing`);
    }
    const listed = (page.match(/<li class="r-check /g) ?? []).length;
    assert.equal(listed, snaps['shop.test'].checks.length, 'not every check is listed under its pillar');
  });

  test('every result on the page is dated', () => {
    assert.match(html['shop.test'], /Scanned \d{1,2} [A-Z][a-z]{2} \d{4}, \d{2}:\d{2} IST/);
    assert.match(html['shop.test'], /Checked \d{1,2} [A-Z][a-z]{2} \d{4}/);
  });

  test('the unreachable site says why, and lists no findings', () => {
    const text = visibleText(html['down.test']);
    assert.match(text, /does not resolve/);
    assert.equal((html['down.test'].match(/<article class="r-finding"/g) ?? []).length, 0);
  });
});

test('each disclosure leads with claim, measurement and verdict, then dated evidence', () => {
  const rows = html['shop.test'].match(/<li class="r-check [\s\S]*?<\/li>/g) ?? [];
  assert.equal(rows.length, snaps['shop.test'].checks.length);
  for (const row of rows) {
    assert.match(row, /<summary><span class="r-check-title">.+?<\/span><span class="r-measurement">.+?<\/span><span class="r-st [^"]+">.+?<\/span><\/summary>/);
    assert.match(row, /Checked \d+ [A-Z][a-z]{2} \d{4}/);
    if (/^<li class="r-check (pass|warn|fail)"/.test(row)) assert.match(row, /class="r-ev"/);
  }
  assert.doesNotMatch(html['shop.test'], /saved measurement could not be read|No stored evidence|undefined|\[object Object\]/);
});

test('missing evidence or an unreadable value removes the finding and its verdict', () => {
  for (const damage of ['evidence', 'value']) {
    const report = structuredClone(snaps['shop.test']);
    const first = report.findings[0];
    const c = report.checks.find(x => x.id === first.check.id)!;
    if (damage === 'evidence') c.evidence = [];
    else c.value = {};
    const page = renderToStaticMarkup(<EvidenceReport report={report} viewerId={null} mode="sample" />);
    assert.ok(!page.includes(`id="f-${c.checkId}"`));
    assert.match(page, damage === 'evidence' ? /No stored evidence/ : /saved measurement could not be read/);
  }
});

test('live reports require artefact references even when excerpts exist', () => {
  const page = renderToStaticMarkup(<EvidenceReport report={snaps['shop.test']} viewerId={null} />);
  assert.doesNotMatch(page, /class="r-finding"|class="r-check (pass|fail|warn)"/);
  assert.match(page, /No stored evidence/);
});

test('only owners can open report actions, and the confirmation identifies the scan and evidence', () => {
  const report = structuredClone(snaps['shop.test']);
  report.audit.userId = 'owner';
  const render = (viewerId: string | null) => renderToStaticMarkup(<EvidenceReport report={report} viewerId={viewerId} />);
  const owner = render('owner');
  assert.match(owner, /aria-label="Report actions"/);
  assert.match(owner, /Delete the report for shop\.test scanned \d+ [A-Z][a-z]{2} \d{4}, \d{2}:\d{2} IST\?/);
  assert.match(owner, /permanently deletes the stored evidence/);
  for (const page of [render(null), render('other'), html['shop.test']]) {
    assert.doesNotMatch(page, /Report actions|Delete report/);
  }
});

test('anonymous report offers the existing public link without owner controls', () => {
  const report = structuredClone(snaps['shop.test']);
  report.audit.userId = null;
  report.audit.isPublic = true;
  const page = renderToStaticMarkup(<EvidenceReport report={report} viewerId={null} />);
  assert.match(page, /Copy the report link/);
  assert.match(page, /anyone with the link can open this report/i);
  assert.doesNotMatch(page, /Make it private|Delete report/);
});

test('an unreadable pass reduces the pillar and header counts and replaces the stored headline', () => {
  const report = structuredClone(snaps['shop.test']);
  report.checks = report.checks.filter(c => c.pillar === 'search' && c.status === 'pass').slice(0, 4);
  assert.equal(report.checks.length, 4);
  report.findings = [];
  report.headline = 'Every one of the 4 checks we could measure passed.';
  report.checks[0].value = {};
  const page = renderToStaticMarkup(<EvidenceReport report={report} viewerId={null} mode="sample" />);
  assert.match(page, /<b>3<\/b> of 3 measured checks passed/);
  assert.match(page, /3 of 4 checks could be measured, and every one passed/);
  assert.ok(!page.includes(report.headline));
  assert.match(page, /A stored measurement could not be re-read\./);
});

test('pillar reasons account for every remaining row without counting inapplicable checks twice', () => {
  const report = structuredClone(snaps['shop.test']);
  const gap = report.checks.find(c => c.checkId === 'speed.weak-cache')!;
  gap.status = 'not_measured';
  gap.reason = 'No response from the asset server.';
  const page = renderToStaticMarkup(<EvidenceReport report={report} mode="sample" viewerId={null} />);
  const summary = visibleText(page.split('id="pillar-speed">')[1].split('<details')[0]).replace(/\s+/g, ' ');
  assert.match(summary, /1 not measured, 2 did not apply/);
  assert.match(summary, /Could not be measured\. No response from the asset server\./);
  assert.match(summary, /Does not apply to this site\. The homepage has 1 img tag/);
  for (const snapshot of Object.values(snaps)) {
    for (const p of snapshot.pillars) {
      assert.equal(p.measured + p.unmeasured.length, p.total);
      assert.equal(p.unmeasured.filter(r => r.status === 'not_applicable').length, p.notApplicable);
    }
  }
});
