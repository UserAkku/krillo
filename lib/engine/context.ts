import { fetchDoc, head, mapLimit, normalizeInput, type FetchResult, type HeadResult } from './net';
import { parseHtml, resolveUrl, sameHost, words, type ParsedHtml } from './html';
import { parseRobots, parseSitemapXml, AI_AGENTS, type RobotsInfo, type SitemapInfo } from './files';
import { runPsi } from './psi';
import type { PsiMetrics } from './types';

export interface Page {
  url: string;
  path: string;
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  parsed: ParsedHtml;
  htmlBytes: number;
  ms: number;
  error?: string;
  words: number;
  redirects: string[];
  finalUrl: string;
}

export interface Asset {
  url: string;
  kind: 'script' | 'style' | 'image' | 'font' | 'other';
  bytes: number;
  status: number;
  cacheControl: string;
  encoding: string;
  contentType: string;
  thirdParty: boolean;
  ext: string;
}

export interface UaProbe {
  agent: string;
  status: number;
  bytes: number;
  ok: boolean;
}

export interface Ctx {
  input: string;
  origin: string;
  host: string;
  home: Page;
  pages: Page[];
  robots: RobotsInfo;
  sitemap: SitemapInfo;
  assets: Asset[];
  llms: { found: boolean; bytes: number; status: number };
  aiProbes: UaProbe[];
  probes: Record<string, { status: number; contentType: string }>;
  httpRedirect: number;
  psi: PsiMetrics;
  psiMs: number;
  tech: string[];
}

const GPTBOT_UA = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot';
const CLAUDE_UA = 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ClaudeBot/1.0; +claudebot@anthropic.com';

function toPage(res: FetchResult, parsed: ParsedHtml): Page {
  let path = '/';
  try { path = new URL(res.finalUrl).pathname; } catch { /* ignore */ }
  return {
    url: res.url,
    path,
    status: res.status,
    ok: res.ok,
    headers: res.headers,
    parsed,
    htmlBytes: res.bytes,
    ms: res.ms,
    error: res.error,
    words: words(parsed.text),
    redirects: res.redirects,
    finalUrl: res.finalUrl,
  };
}

function detectTech(home: Page, headers: Record<string, string>, extra: string[]): string[] {
  const out = new Set<string>();
  const html = home.parsed ? '' : '';
  const joined = (home.parsed?.tags ?? []).map((t) => t.attrs.src || t.attrs.href || '').join(' ');
  const checks: Array<[string, boolean]> = [
    ['Next.js', /\/_next\//.test(joined) || /__NEXT_DATA__/.test(joined)],
    ['WordPress', /wp-content|wp-includes/.test(joined)],
    ['Shopify', /cdn\.shopify\.com|myshopify/.test(joined)],
    ['Webflow', /webflow\.(com|io)/.test(joined)],
    ['Framer', /framerusercontent|framer\.com/.test(joined)],
    ['Wix', /wixstatic|wix\.com/.test(joined)],
    ['Squarespace', /squarespace/.test(joined)],
    ['HubSpot', /hs-scripts|hubspot/.test(joined)],
    ['React', /react/.test(joined)],
    ['Cloudflare', !!headers['cf-ray']],
    ['Vercel', !!headers['x-vercel-id'] || !!headers['server']?.includes('Vercel')],
    ['Netlify', !!headers['x-nf-request-id'] || /netlify/.test(headers['server'] || '')],
    ['nginx', /nginx/.test(headers['server'] || '')],
    ['Apache', /apache/.test(headers['server'] || '')],
    ['PHP', /php/.test(headers['x-powered-by'] || '')],
    ['Google Analytics', /gtag|googletagmanager/.test(joined)],
    ['Cloudinary', /cloudinary/.test(joined)],
  ];
  for (const [name, hit] of checks) if (hit) out.add(name);
  for (const e of extra) out.add(e);
  void html;
  return [...out];
}

function pickPages(urls: string[], host: string, limit: number): string[] {
  const clean: string[] = [];
  const seen = new Set<string>();
  for (const u of urls) {
    if (!sameHost(u, 'https://' + host)) continue;
    if (/\.(pdf|jpe?g|png|gif|svg|zip|mp4|mp3|webp|avif|docx?|xlsx?|pptx?|xml|json|txt|css|js)$/i.test(u)) continue;
    let key = u;
    try {
      const p = new URL(u);
      p.hash = '';
      p.search = '';
      key = p.toString().replace(/\/$/, '');
    } catch { continue; }
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(key);
  }
  if (clean.length <= limit) return clean;
  const step = clean.length / limit;
  const out: string[] = [];
  for (let i = 0; i < limit; i++) out.push(clean[Math.floor(i * step)]);
  return out;
}

function assetKind(url: string, tagName: string): Asset['kind'] {
  const u = url.toLowerCase().split('?')[0];
  if (tagName === 'script' || u.endsWith('.js') || u.endsWith('.mjs')) return 'script';
  if (tagName === 'style' || u.endsWith('.css')) return 'style';
  if (/\.(woff2?|ttf|otf|eot)$/.test(u)) return 'font';
  if (/\.(png|jpe?g|gif|webp|avif|svg|ico|bmp)$/.test(u)) return 'image';
  return 'other';
}

function extOf(url: string): string {
  const u = url.toLowerCase().split('?')[0];
  const m = u.match(/\.([a-z0-9]{2,5})$/);
  return m ? m[1] : '';
}

export interface CrawlOptions {
  psiKey?: string;
  maxPages?: number;
  onProgress?: (step: string, pct: number) => void;
  skipPsi?: boolean;
}

export async function buildContext(input: string, opts: CrawlOptions = {}): Promise<Ctx> {
  const t0 = Date.now();
  const marks: Record<string, number> = {};
  const rawProgress = opts.onProgress ?? (() => {});
  const onProgress = (step: string, pct: number) => {
    marks[step] = Date.now() - t0;
    rawProgress(step, pct);
  };
  const done = () => {
    marks.total = Date.now() - t0;
    // eslint-disable-next-line no-console
    console.log('[krillo-timing] ' + JSON.stringify(marks));
  };
  const maxPages = opts.maxPages ?? 10;
  const target = normalizeInput(input);
  const origin = new URL(target).origin;
  const host = new URL(target).hostname;

  const psiPromise: Promise<{ m: PsiMetrics; ms: number }> = opts.skipPsi
    ? Promise.resolve({ m: { source: 'lab' as const }, ms: 0 })
    : (() => {
        const t0 = Date.now();
        return runPsi(origin, { key: opts.psiKey }).then((m) => ({ m, ms: Date.now() - t0 }));
      })();

  onProgress('Fetching your homepage', 8);
  const homeRes = await fetchDoc(origin + '/', { timeoutMs: 20000 });
  const home = toPage(homeRes, parseHtml(homeRes.body));
  const finalOrigin = homeRes.finalUrl ? new URL(homeRes.finalUrl).origin : origin;
  const finalHost = new URL(finalOrigin).hostname;

  onProgress('Reading robots.txt and crawler rules', 18);
  const [robotsRes, llmsRes, httpRes] = await Promise.all([
    fetchDoc(finalOrigin + '/robots.txt', { timeoutMs: 10000, maxBytes: 300000 }),
    fetchDoc(finalOrigin + '/llms.txt', { timeoutMs: 8000, maxBytes: 200000 }),
    fetchDoc('http://' + finalHost + '/', { timeoutMs: 10000, maxBytes: 2000, stopOnRedirect: true }),
  ]);
  const robotsParsed = parseRobots(robotsRes.ok ? robotsRes.body : '');
  const robots: RobotsInfo = {
    found: robotsRes.ok && robotsRes.body.trim().length > 0,
    status: robotsRes.status,
    text: robotsRes.body,
    groups: robotsParsed.groups,
    sitemaps: robotsParsed.sitemaps,
  };
  const llms = {
    found: llmsRes.ok && /text\/plain|markdown|text\/x-markdown/i.test(llmsRes.contentType) && llmsRes.body.trim().length > 40,
    bytes: llmsRes.bytes,
    status: llmsRes.status,
  };

  onProgress('Checking how AI crawlers are treated', 26);
  const [gptProbe, claudeProbe] = await Promise.all([
    fetchDoc(finalOrigin + '/', { ua: GPTBOT_UA, timeoutMs: 15000, maxBytes: 400000 }),
    fetchDoc(finalOrigin + '/', { ua: CLAUDE_UA, timeoutMs: 15000, maxBytes: 400000 }),
  ]);
  const baseline = Math.max(homeRes.bytes, 1);
  const aiProbes: UaProbe[] = [
    { agent: 'GPTBot', status: gptProbe.status, bytes: gptProbe.bytes, ok: gptProbe.ok && gptProbe.bytes > baseline * 0.25 },
    { agent: 'ClaudeBot', status: claudeProbe.status, bytes: claudeProbe.bytes, ok: claudeProbe.ok && claudeProbe.bytes > baseline * 0.25 },
  ];

  onProgress('Finding every page you publish', 34);
  const sitemapCandidates = robots.sitemaps.length
    ? robots.sitemaps.slice(0, 2)
    : [finalOrigin + '/sitemap.xml', finalOrigin + '/sitemap_index.xml'];
  let sitemap: SitemapInfo = { found: false, url: sitemapCandidates[0], status: 0, urls: [], lastmod: null, isIndex: false };
  let lastSitemapStatus = 0;
  for (const candidate of sitemapCandidates) {
    const res = await fetchDoc(candidate, { timeoutMs: 12000, maxBytes: 2_000_000 });
    lastSitemapStatus = res.status;
    if (!res.ok || !res.body.includes('<')) continue;
    const parsed = parseSitemapXml(res.body);
    if (!parsed.urls.length) continue;
    let urls = parsed.urls;
    let lastmods = parsed.lastmods;
    let isIndex = parsed.isIndex;
    if (isIndex) {
      const children = urls.filter((u) => /\.xml/i.test(u)).slice(0, 3);
      const childBodies = await mapLimit(children, 3, (u) => fetchDoc(u, { timeoutMs: 12000, maxBytes: 2_000_000 }));
      const all: string[] = [];
      for (const cb of childBodies) {
        if (!cb.ok) continue;
        const cp = parseSitemapXml(cb.body);
        all.push(...cp.urls.filter((u) => !/\.xml$/i.test(u)));
        lastmods = lastmods.concat(cp.lastmods);
      }
      if (all.length) urls = all;
    }
    sitemap = {
      found: true,
      url: candidate,
      status: res.status,
      urls: urls.filter((u) => /^https?:\/\//i.test(u)),
      lastmod: lastmods.sort().slice(-1)[0] ?? null,
      isIndex,
    };
    break;
  }

  if (!sitemap.found) sitemap = { ...sitemap, status: lastSitemapStatus };

  onProgress('Crawling your pages', 46);
  const candidates = pickPages(sitemap.urls, finalHost, maxPages - 1);
  const extraPages = candidates.filter((u) => u !== finalOrigin + '/' && u !== finalOrigin);
  const pageResults = await mapLimit(extraPages.slice(0, maxPages - 1), 6, async (u) => {
    const res = await fetchDoc(u, { timeoutMs: 15000, maxBytes: 1_500_000 });
    return toPage(res, parseHtml(res.body));
  });
  const pages: Page[] = [home, ...pageResults.filter((p) => p.ok)];

  onProgress('Weighing what loads on your homepage', 62);
  const homeTags = home.parsed.tags;
  const headEnd = homeRes.body.search(/<\/head>/i);
  const seenAssets = new Set<string>();
  const assetRefs: Array<{ url: string; kind: Asset['kind'] }> = [];
  const addAsset = (raw: string, tagName: string) => {
    const abs = resolveUrl(raw, finalOrigin);
    if (!abs || seenAssets.has(abs)) return;
    if (/\.(woff2?|ttf|otf)$/.test(abs) === false && tagName === 'link' && !/stylesheet|preload/.test(abs)) {
      // still allow, filtered below
    }
    seenAssets.add(abs);
    assetRefs.push({ url: abs, kind: assetKind(abs, tagName) });
  };
  for (const t of homeTags) {
    if (t.name === 'script' && t.attrs.src) addAsset(t.attrs.src, 'script');
    if (t.name === 'link') {
      const rel = (t.attrs.rel || '').toLowerCase();
      const as = (t.attrs.as || '').toLowerCase();
      if (rel.includes('stylesheet') && t.attrs.href) addAsset(t.attrs.href, 'style');
      if (rel.includes('preload') && (as === 'font' || as === 'image') && t.attrs.href) addAsset(t.attrs.href, as === 'font' ? 'font' : 'image');
    }
    if (t.name === 'img') {
      const src = t.attrs.src || (t.attrs.srcset || '').split(',')[0]?.trim().split(' ')[0];
      if (src) addAsset(src, 'image');
    }
  }
  const chosen = assetRefs.slice(0, 28);
  const assetHeads = await mapLimit(chosen, 10, async (a) => {
    const textAsset = a.kind === 'script' || a.kind === 'style';
    const h: HeadResult = await head(a.url, 10000, { compressed: textAsset });
    return {
      url: a.url,
      kind: a.kind,
      bytes: h.contentLength,
      status: h.status,
      cacheControl: h.cacheControl,
      encoding: h.encoding,
      contentType: h.contentType,
      thirdParty: !sameHost(a.url, finalOrigin),
      ext: extOf(a.url),
    } as Asset;
  });

  onProgress('Checking for exposed files and headers', 76);
  const probePaths = ['/.env', '/.git/config', '/package.json', '/.DS_Store'];
  const probeResults = await mapLimit(probePaths, 4, async (p) => {
    const r = await head(finalOrigin + p, 8000);
    return [p, { status: r.status, contentType: r.contentType }] as const;
  });
  const probes: Ctx['probes'] = {};
  for (const [p, v] of probeResults) probes[p] = v;

  onProgress('Collecting real-user speed data', 88);
  const psiOut = await psiPromise;

  const tech = detectTech(home, home.headers, []);
  done();
  return {
    input,
    origin: finalOrigin,
    host: finalHost,
    home,
    pages,
    robots,
    sitemap,
    assets: assetHeads,
    llms,
    aiProbes,
    probes,
    httpRedirect: httpRes.status,
    psi: psiOut.m,
    psiMs: psiOut.ms,
    tech,
  };
}
