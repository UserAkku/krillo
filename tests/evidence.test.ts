/**
 * The evidence gate. These run in `npm test`, which runs before every build, so
 * a finding that ships without evidence fails the build.
 *
 * They run the real engine (crawl, artefact capture, every check, the recorder)
 * against fixture sites through a stubbed fetch: no network, same result each run.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { runAudit } from '../lib/engine/run';
import { CATALOG } from '../lib/engine/catalog';
import { Recorder, ArtefactStore, failed, pass } from '../lib/engine/record';
import { installFixtureFetch } from './fixtures/sites';
import type { AuditResult } from '../lib/engine/types';

type Run = AuditResult & { timing: unknown };
const runs: Record<string, Run> = {};
let restore: () => void;

before(async () => {
  restore = installFixtureFetch({ psi: 'field' });
  for (const site of ['shop.test', 'down.test', 'challenge.test']) {
    runs[site] = await runAudit(site, { psiKey: 'test-key' });
  }
});
after(() => restore());

describe('every finding carries evidence', () => {
  for (const site of ['shop.test', 'down.test', 'challenge.test']) {
    test(`${site}: no finding ships with zero evidence references`, () => {
      for (const f of runs[site].findings) {
        assert.ok(f.evidenceRefs.length > 0, `finding ${f.id} has no evidence references`);
      }
    });

    test(`${site}: every evidence reference points at a stored artefact, verbatim where it quotes`, () => {
      const art = new Map(runs[site].artefacts.map((a) => [a.ref, a]));
      for (const c of runs[site].checks) {
        for (const e of c.evidence) {
          const a = art.get(e.artefact);
          assert.ok(a, `${c.checkId} cites artefact ${e.artefact}, which was not stored`);
          assert.ok(e.excerpt.trim().length > 0, `${c.checkId} has an empty excerpt`);
          assert.ok(e.excerpt.length <= 500, `${c.checkId} excerpt is over 500 characters`);
          if ('line' in e.locator) {
            assert.ok(a.body.includes(e.excerpt), `${c.checkId}: excerpt is not a verbatim part of the stored body`);
          }
          if ('header' in e.locator) {
            const name = (e.locator as { header: string }).header;
            assert.equal(e.excerpt, `${name}: ${a.responseHeaders[name]}`.slice(0, 500), `${c.checkId}: header excerpt does not match the stored header`);
          }
        }
      }
    });

    test(`${site}: every pass, warn and fail has evidence; every gap has a reason`, () => {
      for (const c of runs[site].checks) {
        if (['pass', 'warn', 'fail'].includes(c.status)) assert.ok(c.evidence.length > 0, `${c.checkId} is ${c.status} with no evidence`);
        if (['not_measured', 'not_applicable', 'error'].includes(c.status)) assert.ok(c.reason && c.reason.length > 10, `${c.checkId} is ${c.status} with no reason`);
        if (c.finding) assert.ok(c.status === 'fail' || c.status === 'warn', `${c.checkId} has a finding but is ${c.status}`);
      }
    });
  }
});

describe('one result per catalogue check', () => {
  test('every catalogue check has exactly one result, and nothing else does', () => {
    for (const site of Object.keys(runs)) {
      const ids = runs[site].checks.map((c) => c.checkId);
      assert.deepEqual(ids, CATALOG.map((c) => c.id), `${site}: results do not match the catalogue`);
    }
  });

  test('every catalogue entry says what it proves and what it does not', () => {
    for (const c of CATALOG) {
      assert.ok(c.reads && c.proves && c.doesNotProve && c.title, `${c.id} is missing catalogue text`);
      assert.ok(['ai', 'search', 'speed', 'trust'].includes(c.pillar), `${c.id} has an unknown pillar`);
    }
    assert.equal(new Set(CATALOG.map((c) => c.id)).size, CATALOG.length, 'duplicate check ids in the catalogue');
  });
});

describe('a site we could not read is never blamed', () => {
  for (const site of ['down.test', 'challenge.test']) {
    test(`${site}: no finding, no score, every pillar not measured`, () => {
      const r = runs[site];
      assert.equal(r.findings.length, 0, `${site} produced findings: ${r.findings.map((f) => f.id).join(', ')}`);
      for (const p of r.pillars) assert.equal(p.state, 'not_measured', `${site}: ${p.label} was scored`);
      assert.ok(!('score' in r), 'the result carries a score');
    });
  }

  test('the unreachable domain says the domain does not resolve, not "fetch failed"', () => {
    const reasons = runs['down.test'].checks.map((c) => c.reason ?? '').join('\n');
    assert.match(reasons, /does not resolve/);
    assert.doesNotMatch(reasons, /fetch failed/);
  });

  test('the challenged site is described as bot protection, not as missing pages', () => {
    const home = runs['challenge.test'].checks.find((c) => c.checkId === 'search.missing-title')!;
    assert.equal(home.status, 'not_measured');
    assert.match(home.reason!, /bot protection/);
  });
});

describe('the shop fixture reaches the right conclusions', () => {
  const status = (id: string) => runs['shop.test'].checks.find((c) => c.checkId === id)!.status;
  test('known faults fail and known good things pass', () => {
    assert.equal(status('ai.robots-blocks-ai-bots'), 'fail'); // GPTBot disallowed
    assert.equal(status('trust.mixed-content'), 'fail'); // http:// image
    assert.equal(status('search.broken-links'), 'fail'); // /gone is 404
    assert.equal(status('speed.lcp-poor'), 'fail'); // field LCP 4.6s
    assert.equal(status('speed.inp-slow'), 'pass'); // field INP 180ms
    assert.equal(status('trust.no-hsts'), 'pass');
    assert.equal(status('search.http-served'), 'pass'); // 301 to https
    assert.equal(status('trust.exposed-files'), 'pass');
    assert.equal(status('ai.content-not-in-html'), 'pass');
  });

  test('speed evidence points at the PageSpeed field value it read', () => {
    const lcp = runs['shop.test'].checks.find((c) => c.checkId === 'speed.lcp-poor')!;
    assert.deepEqual(lcp.evidence[0].locator, { json_pointer: '/loadingExperience/metrics/LARGEST_CONTENTFUL_PAINT_MS/percentile' });
    assert.match(lcp.evidence[0].excerpt, /4600/);
  });

  test('the same input gives the same conclusions for every check the catalogue calls deterministic', async () => {
    const again = await runAudit('shop.test', { psiKey: 'test-key' });
    const fixed = new Set(CATALOG.filter((c) => c.deterministic).map((c) => c.id));
    const pick = (r: AuditResult) => r.checks.filter((c) => fixed.has(c.checkId)).map((c) => [c.checkId, c.status, JSON.stringify(c.value)]);
    assert.deepEqual(pick(again), pick(runs['shop.test']));
    assert.deepEqual(again.findings.map((f) => f.id), runs['shop.test'].findings.map((f) => f.id));
  });
});

describe('when PageSpeed fails, speed is not measured rather than passed', () => {
  test('field checks are not measured with the reason, and nothing passes by default', async () => {
    restore();
    restore = installFixtureFetch({ psi: 'error' });
    const r = await runAudit('shop.test', { psiKey: 'test-key' });
    for (const id of ['speed.lcp-poor', 'speed.lcp-slow', 'speed.inp-slow', 'speed.cls-shift', 'speed.no-field-data']) {
      const c = r.checks.find((x) => x.checkId === id)!;
      assert.equal(c.status, 'not_measured', `${id} is ${c.status} although PageSpeed failed`);
      assert.match(c.reason!, /PageSpeed/);
    }
    restore();
    restore = installFixtureFetch({ psi: 'field' });
  });

  test('with no API key configured, the reason says so', async () => {
    const r = await runAudit('shop.test', {});
    const c = r.checks.find((x) => x.checkId === 'speed.lcp-poor')!;
    assert.equal(c.status, 'not_measured');
    assert.match(c.reason!, /no PageSpeed API key/);
  });
});

describe('the recorder refuses what a check cannot back', () => {
  const finding = { severity: 'high' as const, title: 't', evidence: 'e', why: 'w', fix: ['f'], effortMinutes: 1, impact: 1, confidence: 1 };

  test('a failing result with no evidence becomes not measured and carries no finding', async () => {
    const r = new Recorder(new ArtefactStore());
    await r.check('trust.no-hsts', () => failed({ x: 1 }, finding));
    const res = r.finish().find((c) => c.checkId === 'trust.no-hsts')!;
    assert.equal(res.status, 'not_measured');
    assert.equal(res.finding, null);
    assert.ok(r.problems.some((p) => p.includes('no evidence')));
  });

  test('evidence pointing at an artefact that was never stored does not count', async () => {
    const r = new Recorder(new ArtefactStore());
    await r.check('trust.no-hsts', () => pass({ x: 1 }, { artefact: 'a999', locator: { status: true }, excerpt: 'made up' }));
    assert.equal(r.finish().find((c) => c.checkId === 'trust.no-hsts')!.status, 'not_measured');
  });

  test('a check that throws is an error that blames Krillo, and a check that never ran is not measured', async () => {
    const r = new Recorder(new ArtefactStore());
    await r.check('trust.no-csp', () => { throw new Error('boom'); });
    const out = r.finish();
    const csp = out.find((c) => c.checkId === 'trust.no-csp')!;
    assert.equal(csp.status, 'error');
    assert.match(csp.reason!, /our fault/);
    assert.equal(out.find((c) => c.checkId === 'trust.no-hsts')!.status, 'not_measured');
  });

  test('a check id outside the catalogue is refused', async () => {
    const r = new Recorder(new ArtefactStore());
    await r.check('made.up', () => pass(1));
    assert.ok(r.problems.some((p) => p.includes('not in the catalogue')));
    assert.ok(!r.finish().some((c) => c.checkId === 'made.up'));
  });
});
