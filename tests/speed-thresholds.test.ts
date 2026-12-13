import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runAudit } from '../lib/engine/run';
import { formats } from '../lib/report/measurement';
import { installFixtureFetch } from './fixtures/sites';

for (const n of [0, 1, 2, 3, 4]) {
  test(`speed checks with ${n} affected files and images`, async (t) => {
    t.after(installFixtureFetch());
    const fixture = globalThis.fetch;
    globalThis.fetch = async (input, init) => {
      const url = input instanceof Request ? input.url : String(input);
      if (url.endsWith('.css')) {
        const response = await fixture('https://shop.test/app.css', init);
        if (!n) response.headers.set('cache-control', 'max-age=86400');
        return response;
      }
      const response = await fixture(input, init);
      if (url !== 'https://shop.test/') return response;
      const styles = Array.from({ length: Math.max(1, n) }, (_, i) =>
        `<link rel="stylesheet" href="/style${i}.css">`).join('');
      const images = Array.from({ length: 6 }, (_, i) =>
        `<img src="/photo${i}.jpg" ${i < n ? '' : 'width="10" height="10" loading="lazy"'}>`).join('');
      const body = (await response.text()).replace(/<link [^>]+>/, styles).replace(/<img [^>]+>/, images);
      return new Response(body, { headers: response.headers });
    };

    const result = await runAudit('shop.test', {});
    for (const [id, threshold] of [
      ['speed.weak-cache', 3],
      ['speed.images-no-dimensions', 2],
      ['speed.no-lazy-loading', 4],
    ] as const) {
      const check = result.checks.find(c => c.checkId === id)!;
      assert.equal(check.status, n ? 'warn' : 'pass', id);
      assert.ok(formats[id](check.value)?.startsWith(`${n} of `), id);
      const finding = result.findings.find(f => f.id === id);
      if (!n) {
        assert.equal(finding, undefined);
        continue;
      }
      assert.ok(finding);
      assert.equal(finding.severity, n < threshold || threshold === 4 ? 'low' : 'medium', id);
      assert.ok(finding.title.startsWith(`${n} `));
      if (id === 'speed.weak-cache' && n < threshold) {
        for (let i = 0; i < n; i++) assert.ok(finding.evidence.includes(`/style${i}.css`));
      }
      if (id === 'speed.images-no-dimensions' && n === 1) assert.match(finding.evidence, /photo0.jpg/);
      if (id === 'speed.no-lazy-loading' && n >= threshold) assert.match(finding.title, /far below the fold/);
    }
  });
}
