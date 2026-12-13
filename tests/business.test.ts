import test from 'node:test';
import assert from 'node:assert/strict';
import { ArtefactStore } from '../lib/engine/record';
import { extractBusiness } from '../lib/engine/business';
import type { Page } from '../lib/engine/context';
import type { ParsedHtml } from '../lib/engine/html';

function page(url: string, opts: { text?: string; jsonld?: string[]; anchors?: string[]; artefact?: string } = {}): Page {
  const anchors = opts.anchors ?? [];
  const tags = anchors.map((href) => ({ name: 'a', attrs: { href }, index: 0 }));
  const parsed: ParsedHtml = {
    tags,
    title: '',
    text: opts.text ?? '',
    jsonld: opts.jsonld ?? [],
    meta: {},
    lang: 'en',
    htmlBytes: 1000,
  };
  return {
    url,
    path: new URL(url).pathname,
    status: 200,
    ok: true,
    headers: {},
    parsed,
    htmlBytes: 1000,
    ms: 10,
    words: 100,
    redirects: [],
    finalUrl: url,
    artefact: opts.artefact ?? 'a1',
  };
}

function store(): ArtefactStore {
  const s = new ArtefactStore();
  s.add({
    kind: 'http_response',
    url: 'https://shop.example/',
    finalUrl: 'https://shop.example/',
    request: { method: 'GET', userAgent: 'test' },
    statusCode: 200,
    responseHeaders: {},
    body: '<html></html>',
    byteSize: 13,
    fetchedAt: '2026-12-13T00:00:00.000Z',
    timing: { totalMs: 1 },
    redirects: [],
  });
  return s;
}

const feedBody = JSON.stringify({
  products: [
    { title: 'Trail Runner 2', handle: 'trail-runner-2', variants: [{ price: '120.00', available: true }] },
    { title: 'City Pack', handle: 'city-pack', variants: [{ price: '85.00', available: true }] },
  ],
});

test('a storefront feed gives products and prices as quoted facts', () => {
  const s = store();
  const home = page('https://shop.example/', { text: 'Add to cart. Shop now.', anchors: ['/cart', '/privacy'] });
  const b = extractBusiness({
    origin: 'https://shop.example',
    pages: [home],
    feed: { found: true, url: 'https://shop.example/products.json', artefact: 'a1', body: feedBody },
    store: s,
  });
  assert.equal(b.productSource, 'feed');
  assert.equal(b.products.length, 2);
  assert.equal(b.products[0].value, 'Trail Runner 2');
  assert.equal(b.products[0].evidence.artefact, 'a1');
  assert.equal(b.productCount, 2);
  assert.equal(b.prices.min, 85);
  assert.equal(b.prices.max, 120);
  assert.deepEqual(b.prices.currencies, []);
});

test('schema-only prices are read with their currency, and no feed is not an error', () => {
  const s = store();
  const jsonld = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: 'Studio Session',
    offers: { '@type': 'Offer', price: '240.00', priceCurrency: 'USD' },
  });
  const home = page('https://studio.example/', { jsonld: [jsonld], text: 'Book a call. See our pricing.', anchors: ['/terms'] });
  const b = extractBusiness({
    origin: 'https://studio.example',
    pages: [home],
    feed: { found: false, url: 'https://studio.example/products.json', artefact: 'a2', body: '' },
    store: s,
  });
  assert.equal(b.productSource, 'schema');
  assert.equal(b.products[0].value, 'Studio Session');
  assert.equal(b.prices.min, 240);
  assert.deepEqual(b.prices.currencies, ['USD']);
});

test('a site that publishes nothing says so, by name', () => {
  const s = store();
  const home = page('https://quiet.example/', { text: 'We are a small studio. Hello.' });
  const b = extractBusiness({
    origin: 'https://quiet.example',
    pages: [home],
    feed: { found: false, url: 'https://quiet.example/products.json', artefact: 'a3', body: '' },
    store: s,
  });
  assert.equal(b.products.length, 0);
  assert.equal(b.prices.lines.length, 0);
  assert.equal(b.productSource, null);
  assert.equal(b.model, null);
  const joined = b.unknowns.join(' | ');
  assert.match(joined, /What you sell/);
  assert.match(joined, /What you charge/);
  assert.match(joined, /What kind of business/);
  assert.match(joined, /How to reach you/);
});

test('two currencies means no single range, and it says why', () => {
  const s = store();
  const usd = JSON.stringify({ '@type': 'Product', name: 'A', offers: { price: '10', priceCurrency: 'USD' } });
  const inr = JSON.stringify({ '@type': 'Product', name: 'B', offers: { price: '900', priceCurrency: 'INR' } });
  const home = page('https://mixed.example/', { jsonld: [usd, inr] });
  const b = extractBusiness({
    origin: 'https://mixed.example',
    pages: [home],
    feed: { found: false, url: 'https://mixed.example/products.json', artefact: 'a4', body: '' },
    store: s,
  });
  assert.equal(b.prices.min, null);
  assert.equal(b.prices.max, null);
  assert.match(b.unknowns.join(' | '), /more than one currency/);
});

test('policies and a contact route are found from the links the site publishes', () => {
  const s = store();
  const home = page('https://shop.example/', {
    text: 'Questions? hello@shop.example',
    anchors: ['/privacy', '/terms', '/refund-policy', '/contact', 'mailto:hello@shop.example'],
  });
  const b = extractBusiness({
    origin: 'https://shop.example',
    pages: [home],
    feed: { found: false, url: 'https://shop.example/products.json', artefact: 'a5', body: '' },
    store: s,
  });
  const byKey = Object.fromEntries(b.policies.map((p) => [p.key, p]));
  assert.equal(byKey.privacy.found, true);
  assert.equal(byKey.terms.found, true);
  assert.equal(byKey.refund.found, true);
  assert.equal(byKey.contact.found, true);
  assert.ok(b.contact.routes.includes('hello@shop.example'));
});

test('the model is an inference with named signals, and stays silent on thin evidence', () => {
  const s = store();
  const rich = page('https://shop.example/', {
    text: 'Add to cart and your order ships the same day. Our pricing and plans are published for every size of team.',
    anchors: ['/cart', '/pricing'],
  });
  const withSignals = extractBusiness({
    origin: 'https://shop.example',
    pages: [rich],
    feed: { found: false, url: 'https://shop.example/products.json', artefact: 'a6', body: '' },
    store: s,
  });
  assert.ok(withSignals.model);
  assert.match(withSignals.model!.value, /online store/i);
  assert.ok(withSignals.model!.signals.length >= 2);
  assert.ok(withSignals.model!.signals.every((x) => x.url && x.excerpt));

  const thin = page('https://quiet.example/', { text: 'Hello, we make things.' });
  const withoutSignals = extractBusiness({
    origin: 'https://quiet.example',
    pages: [thin],
    feed: { found: false, url: 'https://quiet.example/products.json', artefact: 'a7', body: '' },
    store: s,
  });
  assert.equal(withoutSignals.model, null);
});
