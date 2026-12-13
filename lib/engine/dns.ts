import { ArtefactStore } from './record';

/**
 * DNS over HTTPS. Google's resolver returns JSON, so the answer can be stored as
 * an artefact like every other response the engine reads, and a check can cite
 * the exact record it parsed.
 *
 * Why DoH and not a DNS library: the report has to show the customer the record
 * text it read, and a stored JSON answer does that. It also keeps the engine free
 * of native dependencies.
 */

const DOH = 'https://dns.google/resolve';

export interface DnsAnswer {
  name: string;
  type: 'TXT';
  status: number;
  /** TXT strings, quotes stripped, in the order the resolver returned them. */
  records: string[];
  artefact: string;
  error?: string;
}

function unquote(s: string): string {
  return s.replace(/^"|"$/g, '').replace(/"\s+"/g, '');
}

export async function lookupTxt(name: string, store: ArtefactStore, timeoutMs = 8000): Promise<DnsAnswer> {
  const url = `${DOH}?name=${encodeURIComponent(name)}&type=TXT`;
  const started = Date.now();
  let status = 0;
  let body = '';
  let error: string | undefined;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, { signal: controller.signal, headers: { accept: 'application/dns-json' } });
    clearTimeout(timer);
    status = res.status;
    body = await res.text();
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  const artefact = store.add({
    kind: 'dns_json',
    url,
    finalUrl: url,
    request: { method: 'GET', userAgent: 'krillo-dns' },
    statusCode: status,
    responseHeaders: { 'content-type': 'application/dns-json' },
    body,
    byteSize: body.length,
    fetchedAt: new Date().toISOString(),
    timing: { totalMs: Date.now() - started },
    redirects: [],
    error,
    note: `DNS TXT lookup for ${name}`,
  });

  let records: string[] = [];
  if (body) {
    try {
      const parsed = JSON.parse(body) as { Status?: number; Answer?: Array<{ name: string; type: number; data: string }> };
      records = (parsed.Answer ?? [])
        .filter((a) => a.type === 16)
        .map((a) => unquote(a.data));
      if (!records.length && parsed.Status && parsed.Status !== 0) {
        error = `DNS status ${parsed.Status}`;
      }
    } catch {
      error = 'The DNS answer could not be parsed';
    }
  }

  return { name, type: 'TXT', status, records, artefact, error };
}

export interface SpfSummary {
  present: boolean;
  record: string | null;
  /** How the record ends: -all (hard fail), ~all (soft fail), ?all (neutral), +all or none. */
  qualifier: '-all' | '~all' | '?all' | '+all' | null;
  lookups: number;
}

export interface DmarcSummary {
  present: boolean;
  record: string | null;
  policy: 'none' | 'quarantine' | 'reject' | null;
  pct: number | null;
  rua: string[];
}

export function summariseSpf(records: string[]): SpfSummary {
  const record = records.find((r) => /^v=spf1\b/i.test(r.trim())) ?? null;
  if (!record) return { present: false, record: null, qualifier: null, lookups: 0 };
  const parts = record.trim().split(/\s+/).slice(1);
  const qualifier =
    (parts.find((p) => /^[-~?+]all$/i.test(p)) as SpfSummary['qualifier']) ?? null;
  // Every mechanism that needs a DNS lookup: include, a, mx, ptr, exists, redirect, and the
  // modifiers that resolve names. A count over 10 is a permerror at most receivers.
  const lookups = parts.filter((p) => /^(include:|a\b|a:|mx\b|mx:|ptr\b|ptr:|exists:|redirect=)/i.test(p)).length;
  return { present: true, record, qualifier, lookups };
}

export function summariseDmarc(records: string[]): DmarcSummary {
  const record = records.find((r) => /^v=DMARC1\b/i.test(r.trim())) ?? null;
  if (!record) return { present: false, record: null, policy: null, pct: null, rua: [] };
  const tags = new Map<string, string>();
  for (const part of record.split(';')) {
    const [k, ...rest] = part.trim().split('=');
    if (!k || !rest.length) continue;
    tags.set(k.trim().toLowerCase(), rest.join('=').trim());
  }
  const rawPolicy = (tags.get('p') ?? '').toLowerCase();
  const policy = rawPolicy === 'none' || rawPolicy === 'quarantine' || rawPolicy === 'reject' ? (rawPolicy as DmarcSummary['policy']) : null;
  const pctRaw = tags.get('pct');
  const pct = pctRaw && /^\d+$/.test(pctRaw) ? Number(pctRaw) : null;
  const rua = (tags.get('rua') ?? '')
    .split(',')
    .map((s) => s.trim().replace(/^mailto:/i, ''))
    .filter(Boolean);
  return { present: true, record, policy, pct, rua };
}
