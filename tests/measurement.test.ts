import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { ReportCheck } from '../lib/report/load';
import { formats, presentCheck } from '../lib/report/measurement';
import { CATALOG } from '../lib/engine/catalog';

const time = '2026-01-01T00:00:00Z';
const row: ReportCheck = {
  id: '1', checkId: 'search.http-served', pillar: 'search', catalog: null,
  measuredAt: time, status: 'pass', reason: null, value: { status: 301 },
  evidence: [{
    id: '2', artefactId: '3', kind: 'probe', source: 'http://shop.test/', status: 301,
    excerpt: 'HTTP 301', locator: null, capturedAt: time,
  }],
};

test('presentCheck formats a backed pass', () => {
  assert.deepEqual(presentCheck(row, false), { ...row, measurement: 'HTTP 301' });
});

test('presentCheck rejects a backed pass with an unreadable value', () => {
  const result = presentCheck({ ...row, value: { status: '301' } }, false);
  assert.equal(result.status, 'not_measured');
  assert.equal(result.measurement, 'The saved measurement could not be read.');
  assert.equal(result.reason, result.measurement);
});

test('presentCheck rejects a pass without evidence', () => {
  const result = presentCheck({ ...row, evidence: [] }, false);
  assert.equal(result.status, 'not_measured');
  assert.equal(result.measurement, 'No stored evidence for this check.');
  assert.equal(result.reason, result.measurement);
});

test('presentCheck keeps the not-applicable reason', () => {
  const input = { ...row, status: 'not_applicable', reason: 'No sitemap found.', evidence: [] };
  assert.deepEqual(presentCheck(input, false), { ...input, measurement: input.reason });
});

test('presentCheck accepts an excerpt without an artefact ID only in sample mode', () => {
  const sample = { ...row, evidence: [{ ...row.evidence[0], artefactId: null }] };
  assert.equal(presentCheck(sample, false).status, 'not_measured');
  assert.deepEqual(presentCheck(sample, true), { ...sample, measurement: 'HTTP 301' });
  assert.equal(presentCheck({ ...sample, evidence: [] }, true).status, 'not_measured');
});

const cases: Record<string, [unknown, string]> = {
  'ai.robots-blocks-all': [{ robotsFound: true, blocksAll: false }, 'No blanket block'],
  'ai.robots-blocks-ai-bots': [{ blocked: ['GPTBot'] }, 'Blocked by rule · GPTBot'],
  'ai.firewall-blocks-ai': [{ probes: [{ status: 200 }, { status: 403 }] }, '1 of 2 test requests returned HTTP 200'],
  'ai.content-not-in-html': [{ words: 425 }, '425 words in HTML'],
  'ai.no-organization-schema': [{ types: ['Organization'] }, 'Organization'],
  'ai.no-content-schema': [{ types: ['Product', 'Offer'] }, 'Product, Offer'],
  'ai.schema-no-sameas': [{ sameAs: 2 }, '2 profile links'],
  'ai.thin-content': [{ averageWords: 278 }, '278 words per page on average'],
  'ai.no-llms-txt': [{ found: true }, 'File found'],
  'ai.noindex-pages': [{ noindex: ['/cart'], pages: 5 }, '1 of 5 pages marked noindex'],
  'search.missing-title': [{ missing: ['/bags'], pages: 5 }, 'Missing on 1 of 5 pages'],
  'search.missing-description': [{ missing: [], pages: 5 }, 'Missing on 0 of 5 pages'],
  'search.missing-canonical': [{ missing: ['/'], pages: 3 }, 'Missing on 1 of 3 pages'],
  'search.title-too-long': [{ titles: [{ length: 35 }, { length: 78 }] }, 'Longest title · 78 characters'],
  'search.duplicate-titles': [{ duplicates: [{ title: 'Shop', paths: ['/', '/bags'] }] }, '1 repeated title'],
  'search.h1-problem': [{ counts: [{ h1: 1 }, { h1: 2 }] }, '1 of 2 pages have one H1'],
  'search.no-robots': [{ found: false }, 'File missing'],
  'search.no-sitemap': [{ found: true }, 'Sitemap found'],
  'search.empty-sitemap': [{ urls: 12 }, '12 URLs'],
  'search.few-internal-links': [{ internalLinks: 1 }, '1 internal link'],
  'search.broken-links': [{ broken: [], followed: 11, noResponse: 1 }, '0 broken among 11 checked · 1 unanswered'],
  'search.weak-open-graph': [{ ogTitle: true, ogImage: false }, 'Title present · image missing'],
  'search.redirect-chain': [{ redirects: 1 }, '1 redirect'],
  'search.http-served': [{ status: 308 }, 'HTTP 308'],
  'search.no-lang': [{ lang: 'en-GB' }, 'en-GB'],
  'search.no-viewport': [{ viewport: 'width=device-width' }, 'Viewport tag found'],
  'speed.lcp-poor': [{ source: 'field', lcpMs: 4500 }, 'Real users · 4500 ms'],
  'speed.lcp-slow': [{ source: 'lab', lcpMs: 3100 }, 'Lab test · 3100 ms'],
  'speed.inp-slow': [{ inpMs: 270 }, '270 ms'],
  'speed.cls-shift': [{ source: 'field', cls: 0.15 }, 'Real users · layout shift 0.15'],
  'speed.slow-server': [{ medianMs: 112 }, 'Median response · 112 ms'],
  'speed.page-weight': [{ totalBytes: 545000, assetsSized: 2, assetsRequested: 3 }, '545 KB · 2 of 3 assets measured'],
  'speed.heavy-images': [{ heavy: ['/hero.jpg'], images: 4 }, '1 of 4 images over the limit'],
  'speed.legacy-image-format': [{ legacy: ['/hero.jpg'], large: 2 }, '1 of 2 in older formats'],
  'speed.no-compression': [{ uncompressed: ['/app.css'], checked: 3 }, '1 of 3 uncompressed'],
  'speed.weak-cache': [{ weak: [], checked: 2 }, '0 of 2 below a day'],
  'speed.render-blocking': [{ blockingScripts: 1, stylesheets: 4 }, '1 script · 4 stylesheets'],
  'speed.third-party': [{ thirdPartyHosts: ['cdn.test'] }, '1 outside host'],
  'speed.images-no-dimensions': [{ withoutDimensions: 2, images: 3 }, '2 of 3 without dimensions'],
  'speed.no-lazy-loading': [{ withoutStrategy: 1, images: 4 }, '1 of 4 without a loading hint'],
  'speed.large-html': [{ htmlBytes: 512483 }, '512.483 KB of HTML'],
  'speed.no-field-data': [{ source: 'lab' }, 'Lab test · single run'],
  'trust.no-hsts': [{ hsts: 'max-age=31536000' }, 'max-age=31536000'],
  'trust.no-csp': [{ csp: false, reportOnly: true }, 'Report only'],
  'trust.no-nosniff': [{ nosniff: 'nosniff' }, 'nosniff'],
  'trust.no-frame-protection': [{ xFrameOptions: null, frameAncestors: true }, 'frame-ancestors set'],
  'trust.mixed-content': [{ insecure: ['http://cdn.test/logo.svg'] }, '1 HTTP resource'],
  'trust.exposed-files': [{ probed: [{ path: '/.env', status: 404 }] }, '1 path checked'],
  'trust.cookie-flags': [{ secure: true }, 'Secure flag present'],
  'trust.no-contact': [{ contactLink: '/contact' }, 'Contact link found'],
  'trust.no-privacy': [{ privacyLink: null, mentionsPolicy: true }, 'Policy mentioned in text'],
  'trust.no-cta': [{ action: true }, 'Action found'],
  'trust.email-auth': [{ spf: 'v=spf1 -all', spfQualifier: '-all', dmarcPolicy: 'reject' }, 'DMARC reject · SPF -all'],
};

test('each catalogue check has a formatter example', () => {
  assert.deepEqual(Object.keys(cases).sort(), CATALOG.map(c => c.id).sort());
});

for (const [id, [value, expected]] of Object.entries(cases)) {
  test(`${id} formats its measurement and rejects missing data`, () => {
    assert.equal(formats[id](value), expected);
    for (const missing of [null, undefined, {}]) assert.equal(formats[id](missing), null);
  });
}

test('incomplete measurements cannot produce a summary', () => {
  assert.equal(formats['search.title-too-long']({ titles: [] }), null);
  assert.equal(formats['speed.lcp-poor']({ source: 'field', lcpMs: null }), null);
  assert.equal(formats['speed.lcp-slow']({ source: 'lab' }), null);
  assert.equal(formats['speed.cls-shift']({ source: 'lab', cls: null }), null);
  assert.equal(formats['speed.inp-slow']({ inpMs: null }), null);
});
