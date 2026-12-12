/**
 * Fixture sites served through a stubbed fetch, so the real engine runs end to
 * end with no network and the same result every time.
 *
 *   shop.test       a working shop with known faults (and known passes)
 *   down.test       a domain that does not resolve
 *   challenge.test  a site whose bot protection answers every request with 403
 */

type Route = { status: number; headers?: Record<string, string>; body?: string };

const page = (title: string, extra = '') => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<link rel="stylesheet" href="/app.css">
${extra}
</head>
<body>
<h1>${title}</h1>
<p>${'Hand-stitched leather bags made in Jaipur and shipped across India in three days. '.repeat(30)}</p>
<a href="/bags">Bags</a> <a href="/about">About</a> <a href="/contact">Contact us</a> <a href="/privacy">Privacy policy</a> <a href="/gone">Old page</a> <a href="/faq">FAQ</a>
<a href="/bags" class="btn">Shop now</a>
<img src="http://cdn.shop.test/hero.jpg" alt="Bag">
</body>
</html>`;

const HOME = page(
  'Leather bags | Shop',
  `<meta property="og:title" content="Leather bags">
<script type="application/ld+json">{"@context":"https://schema.org","@type":"Organization","name":"Shop","url":"https://shop.test"}</script>`,
);

const SHOP: Record<string, Route> = {
  'https://shop.test/': {
    status: 200,
    headers: { 'content-type': 'text/html; charset=utf-8', 'strict-transport-security': 'max-age=31536000', 'x-content-type-options': 'nosniff', 'set-cookie': 'sid=1; Path=/; HttpOnly' },
    body: HOME,
  },
  'https://shop.test/robots.txt': { status: 200, headers: { 'content-type': 'text/plain' }, body: 'User-agent: *\nDisallow: /cart/\n\nUser-agent: GPTBot\nDisallow: /\n\nSitemap: https://shop.test/sitemap.xml\n' },
  'https://shop.test/llms.txt': { status: 404, headers: { 'content-type': 'text/html' }, body: '<h1>Not found</h1>' },
  'http://shop.test/': { status: 301, headers: { location: 'https://shop.test/' } },
  'https://shop.test/sitemap.xml': {
    status: 200,
    headers: { 'content-type': 'application/xml' },
    body: '<?xml version="1.0"?><urlset><url><loc>https://shop.test/</loc></url><url><loc>https://shop.test/bags</loc></url><url><loc>https://shop.test/about</loc></url></urlset>',
  },
  'https://shop.test/bags': { status: 200, headers: { 'content-type': 'text/html' }, body: page('Leather bags | Shop') },
  'https://shop.test/about': { status: 200, headers: { 'content-type': 'text/html' }, body: page('About the workshop | Shop') },
  'https://shop.test/contact': { status: 200, headers: { 'content-type': 'text/html' }, body: page('Contact | Shop') },
  'https://shop.test/privacy': { status: 200, headers: { 'content-type': 'text/html' }, body: page('Privacy | Shop') },
  'https://shop.test/faq': { status: 200, headers: { 'content-type': 'text/html' }, body: page('FAQ | Shop') },
  'https://shop.test/gone': { status: 404, headers: { 'content-type': 'text/html' }, body: 'gone' },
  'https://shop.test/app.css': { status: 200, headers: { 'content-type': 'text/css', 'content-length': '48000', 'cache-control': 'public, max-age=60' }, body: '' },
  'http://cdn.shop.test/hero.jpg': { status: 200, headers: { 'content-type': 'image/jpeg', 'content-length': '612000', 'cache-control': 'max-age=31536000' }, body: '' },
  'https://shop.test/.env': { status: 404, headers: { 'content-type': 'text/html' }, body: '' },
  'https://shop.test/.git/config': { status: 404, headers: { 'content-type': 'text/html' }, body: '' },
  'https://shop.test/package.json': { status: 404, headers: { 'content-type': 'text/html' }, body: '' },
  'https://shop.test/.DS_Store': { status: 404, headers: { 'content-type': 'text/html' }, body: '' },
};

export const PSI_FIELD = {
  id: 'https://shop.test/',
  analysisUTCTimestamp: '2026-12-12T00:00:00Z',
  loadingExperience: {
    metrics: {
      LARGEST_CONTENTFUL_PAINT_MS: { percentile: 4600, distributions: [{ max: 2500 }] },
      INTERACTION_TO_NEXT_PAINT_MS: { percentile: 180 },
      CUMULATIVE_LAYOUT_SHIFT_SCORE: { percentile: 5 },
      FIRST_CONTENTFUL_PAINT_MS: { percentile: 1900 },
    },
  },
  lighthouseResult: {
    lighthouseVersion: '12.0.0',
    categories: { performance: { score: 0.61 } },
    audits: { 'largest-contentful-paint': { id: 'largest-contentful-paint', numericValue: 5200 } },
    configSettings: { formFactor: 'mobile' },
  },
};

export type PsiMode = 'field' | 'error' | 'none';

function notFound(code: string): never {
  throw Object.assign(new TypeError('fetch failed'), { cause: { code } });
}

/** Replaces global fetch with the fixture router. Returns the function that restores it. */
export function installFixtureFetch(opts: { psi?: PsiMode } = {}): () => void {
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const u = new URL(url);
    if (u.hostname === 'www.googleapis.com') {
      if (opts.psi === 'error') return new Response('{"error":{"message":"quota"}}', { status: 429 });
      const target = u.searchParams.get('url') ?? '';
      if (/down\.test|challenge\.test/.test(target)) return new Response('{"error":{"message":"FAILED_DOCUMENT_REQUEST"}}', { status: 500 });
      return new Response(JSON.stringify(PSI_FIELD), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (u.hostname.endsWith('down.test')) notFound('ENOTFOUND');
    if (u.hostname.endsWith('challenge.test')) {
      return new Response('<html><title>Just a moment...</title></html>', { status: 403, headers: { 'content-type': 'text/html', 'cf-ray': '8f00-BOM', server: 'cloudflare' } });
    }
    const key = u.origin + u.pathname;
    const route = SHOP[key];
    if (!route) return new Response('not found', { status: 404, headers: { 'content-type': 'text/plain' } });
    const headers = new Headers(route.headers ?? {});
    const range = (init?.headers as Record<string, string> | undefined)?.range;
    if (range && headers.get('content-length')) {
      headers.set('content-range', `bytes 0-0/${headers.get('content-length')}`);
      return new Response('x', { status: 206, headers });
    }
    const status = route.status;
    const nullBody = status === 204 || (status >= 300 && status < 400);
    return new Response(nullBody ? null : route.body ?? '', { status, headers });
  }) as typeof fetch;
  return () => {
    globalThis.fetch = real;
  };
}
