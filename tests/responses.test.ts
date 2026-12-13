import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formats } from '../lib/report/measurement';
import { runAudit } from '../lib/engine/run';
import { parseJsonLd } from '../lib/engine/html';
import { installFixtureFetch } from './fixtures/sites';

type Options = {
  offline?: string[];
  cookies?: string[];
  http?: number;
  GPTBot?: number;
  ClaudeBot?: number;
  schema?: Record<string, string[]>;
};

async function audit(options: Options) {
  const restore = installFixtureFetch();
  const fixture = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    const agent = new Headers(init?.headers).get('user-agent')?.match(/GPTBot|ClaudeBot/)?.[0];
    const status = url.origin === 'http://shop.test' ? options.http :
      agent === 'GPTBot' || agent === 'ClaudeBot' ? options[agent] : undefined;
    if (status === 0) throw new TypeError('No response');
    if (status !== undefined) return new Response('tiny', { status });
    if (options.offline?.includes(url.pathname)) throw new TypeError('No response');
    const response = await fixture(input, init);
    if (options.cookies && url.href === 'https://shop.test/') {
      response.headers.delete('set-cookie');
      for (const cookie of options.cookies) response.headers.append('set-cookie', cookie);
    }
    const blocks = options.schema?.[url.pathname];
    if (!blocks) return response;
    const html = (await response.text()).replace(/<script type="application\/ld\+json">.*?<\/script>/g, '');
    const scripts = blocks.map(b => `<script type="application/ld+json">${b}</script>`).join('\n');
    return new Response(html.replace('</head>', scripts + '</head>'), { headers: response.headers });
  };
  try {
    const result = await runAudit('shop.test', { psiKey: 'test-key' });
    return {
      findings: result.findings,
      check: (id: string) => result.checks.find(c => c.checkId === id)!,
      finding: (id: string) => result.findings.find(f => f.id === id),
    };
  } finally {
    restore();
  }
}

const malformed = '{"@type":"Organization",}';
const schemas = ['ai.no-organization-schema', 'ai.no-content-schema', 'ai.schema-no-sameas'];

test('malformed JSON-LD names affected pages instead of claiming absence', async () => {
  const { total, failed } = parseJsonLd([malformed, '{}']);
  assert.deepEqual([total, failed], [2, 1]);
  const { check, finding } = await audit({ schema: { '/': [malformed, malformed], '/bags': [malformed] } });
  for (const id of schemas) {
    assert.equal(check(id).status, 'not_measured');
    assert.match(check(id).reason!, /^3 JSON-LD blocks on 2 pages are not valid JSON.*Pages: \/, \/bags\.$/);
    assert.equal(finding(id), undefined);
  }
});

test('valid schema matches survive malformed siblings', async () => {
  const { check } = await audit({ schema: { '/': [
    malformed, '{"@type":"Organization","sameAs":["https://example.org/shop"]}', '{"@type":"Product"}',
  ] } });
  for (const id of schemas) assert.equal(check(id).status, 'pass');
});

const crawler = 'ai.firewall-blocks-ai';
test('small HTTP 200 reports both byte counts at medium severity', async () => {
  const { finding, check } = await audit({ GPTBot: 200 });
  const f = finding(crawler)!;
  assert.equal(f.severity, 'medium');
  assert.equal(f.title, 'AI crawlers are served a much smaller page than a browser');
  const { browserBytes } = check(crawler).value as { browserBytes: number };
  assert.equal(f.evidence, `GPTBot received HTTP 200 with 4 bytes. A browser received ${browserBytes} bytes.`);
  assert.doesNotMatch([f.title, f.evidence, f.why, ...f.fix].join(' '), /block|challenge/i);
});

test('non-200 takes priority and keeps the small response in evidence', async () => {
  const { finding } = await audit({ GPTBot: 403, ClaudeBot: 200 });
  const f = finding(crawler)!;
  assert.equal(f.severity, 'critical');
  assert.match(f.evidence, /GPTBot received HTTP 403.*ClaudeBot received HTTP 200 with 4 bytes/);
});

test('unanswered crawlers prevent a pass', async () => {
  for (const GPTBot of [undefined, 0]) {
    const { check } = await audit({ GPTBot, ClaudeBot: 0 });
    assert.equal(check(crawler).status, 'not_measured');
    assert.equal(check(crawler).reason, GPTBot === 0 ? 'No response for GPTBot, ClaudeBot.' : 'No response for ClaudeBot.');
  }
});

test('crawler findings retain unanswered agents', async () => {
  for (const GPTBot of [403, 200]) {
    const { finding } = await audit({ GPTBot, ClaudeBot: 0 });
    const f = finding(crawler)!;
    assert.equal(f.severity, GPTBot === 403 ? 'critical' : 'medium');
    assert.match(f.evidence, /No response for ClaudeBot\./);
  }
});

test('plain HTTP errors name the status and never pass', async () => {
  for (const http of [404, 503]) {
    const { finding } = await audit({ http });
    assert.equal(finding('search.http-served')!.title, `The plain http URL returns HTTP ${http} instead of redirecting`);
  }
});

test('plain HTTP silence, redirects and 200 keep their verdicts', async () => {
  for (const [http, expected] of [[0, 'not_measured'], [undefined, 'pass'], [200, 'fail']] as const) {
    const { check } = await audit({ http });
    assert.equal(check('search.http-served').status, expected);
  }
});

test('unanswered links prevent a pass and are named alongside confirmed breaks', async () => {
  const id = 'search.broken-links';
  const partial = await audit({ offline: ['/gone', '/faq'] });
  assert.equal(partial.check(id).status, 'not_measured');
  assert.match(partial.check(id).reason!, /2 .*\/gone.*\/faq/);
  const broken = await audit({ offline: ['/faq'] });
  assert.equal(broken.check(id).status, 'fail');
  assert.match(broken.finding(id)!.evidence, /\/gone returns 404.*1 .*\/faq/);
});

test('failed stylesheet requests leave compression unmeasured', async () => {
  const { check } = await audit({ offline: ['/app.css'] });
  const row = check('speed.no-compression');
  assert.equal(row.status, 'not_measured');
  assert.match(row.reason!, /requests failed/i);
});

test('one medium finding names missing flags across all Set-Cookie headers', async () => {
  const id = 'trust.cookie-flags';
  const complete = 'ok=1; Secure; HttpOnly; SameSite=Lax';
  const { finding, findings, check } = await audit({ cookies: [
    'session=1; Secure; SameSite=Lax', 'prefs=2; HttpOnly', complete,
  ] });
  assert.equal(check(id).status, 'warn');
  assert.equal(findings.filter(f => f.id === id).length, 1);
  assert.equal(formats[id](check(id).value), 'session missing HttpOnly · prefs missing Secure, SameSite');
  assert.equal(finding(id)!.severity, 'medium');
  assert.match(finding(id)!.evidence, /session.*HttpOnly.*prefs.*Secure.*SameSite/);
  assert.equal((await audit({ cookies: [complete] })).check(id).status, 'pass');
});
