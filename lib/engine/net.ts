export interface FetchResult {
  url: string;
  finalUrl: string;
  status: number;
  ok: boolean;
  headers: Record<string, string>;
  body: string;
  bytes: number;
  ms: number;
  redirects: string[];
  contentType: string;
  error?: string;
  /** The user agent the request was sent with. */
  ua: string;
  fetchedAt: string;
}

export interface HeadResult {
  url: string;
  status: number;
  contentType: string;
  contentLength: number;
  cacheControl: string;
  encoding: string;
  ms: number;
  error?: string;
  headers: Record<string, string>;
  ua: string;
  fetchedAt: string;
}

export const UA_CHROME =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

export function normalizeInput(input: string): string {
  let s = (input || '').trim();
  s = s.replace(/^[a-z]+:\/\//i, '');
  s = s.split(/\s+/)[0];
  s = s.replace(/\/+$/, '');
  if (!s || !s.includes('.')) throw new Error('That does not look like a domain');
  return 'https://' + s;
}

function headersToObject(h: Headers): Record<string, string> {
  const out: Record<string, string> = {};
  h.forEach((v, k) => { out[k.toLowerCase()] = v; });
  return out;
}

async function timedFetch(url: string, init: RequestInit, timeoutMs: number): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchDoc(
  url: string,
  opts: { ua?: string; timeoutMs?: number; maxBytes?: number; traceRedirects?: boolean; stopOnRedirect?: boolean } = {}
): Promise<FetchResult> {
  const timeoutMs = opts.timeoutMs ?? 20000;
  const maxBytes = opts.maxBytes ?? 3_000_000;
  const ua = opts.ua ?? UA_CHROME;
  const redirects: string[] = [];
  let current = url;
  const started = Date.now();
  const fetchedAt = new Date(started).toISOString();
  try {
    for (let hop = 0; hop < 6; hop++) {
      const res = await timedFetch(current, {
        method: 'GET',
        redirect: opts.traceRedirects === false ? 'follow' : 'manual',
        headers: {
          'user-agent': ua,
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'accept-language': 'en-US,en;q=0.9',
        },
      }, timeoutMs);
      const headers = headersToObject(res.headers);
      if (res.status >= 300 && res.status < 400 && headers.location) {
        if (opts.stopOnRedirect) {
          try { await res.body?.cancel(); } catch { /* ignore */ }
          return { url, finalUrl: current, status: res.status, ok: false, headers, body: '', bytes: 0, ms: Date.now() - started, redirects, contentType: headers['content-type'] || '', ua, fetchedAt };
        }
        redirects.push(current);
        current = new URL(headers.location, current).toString();
        continue;
      }
      const contentType = headers['content-type'] || '';
      const buf = await res.arrayBuffer();
      const bytes = buf.byteLength;
      const slice = bytes > maxBytes ? buf.slice(0, maxBytes) : buf;
      let body = '';
      if (/text|html|xml|json/i.test(contentType) || !contentType) {
        body = new TextDecoder('utf-8', { fatal: false }).decode(slice);
      }
      return {
        url,
        finalUrl: current,
        status: res.status,
        ok: res.status >= 200 && res.status < 300,
        headers,
        body,
        bytes,
        ms: Date.now() - started,
        redirects,
        contentType,
        ua,
        fetchedAt,
      };
    }
    return { url, finalUrl: current, status: 508, ok: false, headers: {}, body: '', bytes: 0, ms: Date.now() - started, redirects, contentType: '', error: 'Too many redirects', ua, fetchedAt };
  } catch (err) {
    return {
      url,
      finalUrl: current,
      status: 0,
      ok: false,
      headers: {},
      body: '',
      bytes: 0,
      ms: Date.now() - started,
      redirects,
      contentType: '',
      error: err instanceof Error ? err.message : String(err),
      ua,
      fetchedAt,
    };
  }
}

export async function head(url: string, timeoutMs = 12000, opts: { compressed?: boolean } = {}): Promise<HeadResult> {
  const started = Date.now();
  const fetchedAt = new Date(started).toISOString();
  const reqHeaders: Record<string, string> = { 'user-agent': UA_CHROME };
  if (opts.compressed) reqHeaders['accept-encoding'] = 'gzip, br, zstd';
  else reqHeaders.range = 'bytes=0-0';
  try {
    const res = await timedFetch(url, { method: 'GET', headers: reqHeaders, redirect: 'follow' }, timeoutMs);
    const h = headersToObject(res.headers);
    const range = h['content-range'] || '';
    const total = range.includes('/') ? parseInt(range.split('/')[1], 10) : parseInt(h['content-length'] || '0', 10);
    try { await res.body?.cancel(); } catch { /* ignore */ }
    return {
      url,
      status: res.status,
      contentType: h['content-type'] || '',
      contentLength: Number.isFinite(total) ? total : 0,
      cacheControl: h['cache-control'] || '',
      encoding: h['content-encoding'] || '',
      ms: Date.now() - started,
      headers: h,
      ua: UA_CHROME,
      fetchedAt,
    };
  } catch (err) {
    return { url, status: 0, contentType: '', contentLength: 0, cacheControl: '', encoding: '', ms: Date.now() - started, error: err instanceof Error ? err.message : String(err), headers: {}, ua: UA_CHROME, fetchedAt };
  }
}

export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T, i: number) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let cursor = 0;
  const workers = new Array(Math.min(limit, items.length)).fill(0).map(async () => {
    while (cursor < items.length) {
      const i = cursor++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}
