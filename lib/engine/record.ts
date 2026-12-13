import { createHash } from 'node:crypto';
import { CATALOG, CATALOG_BY_ID, type CatalogEntry } from './catalog';
import type { Finding, Pillar, Severity } from './types';

/* ------------------------------------------------------------------ artefacts
 * An artefact is one raw thing the engine read: a response, a robots.txt, an
 * API answer. Checks read only artefacts, and every result points back at the
 * artefacts it read. Nothing the engine concludes exists without one.
 */

export type ArtefactKind =
  | 'http_response'
  | 'robots_txt'
  | 'sitemap'
  | 'llms_txt'
  | 'asset_head'
  | 'probe'
  | 'psi_json'
  | 'dns_json'
  | 'feed';

export interface Artefact {
  ref: string;
  kind: ArtefactKind;
  url: string;
  finalUrl: string;
  request: { method: string; userAgent: string };
  statusCode: number; // 0 when no response arrived
  responseHeaders: Record<string, string>;
  /** The body as stored. Capped; `truncated` says so. Empty when only headers were read. */
  body: string;
  /** sha256 of the stored body. */
  bodySha256: string;
  /** Bytes as received (or as reported by content-length/content-range for header-only reads). */
  byteSize: number;
  truncated: boolean;
  fetchedAt: string;
  fetchRegion: string;
  timing: { totalMs: number };
  redirects: string[];
  error?: string;
  note?: string;
}

export const MAX_STORED_BODY = 200_000;
export const MAX_EXCERPT = 500;

export function sha256(s: string): string {
  return createHash('sha256').update(s, 'utf8').digest('hex');
}

export function fetchRegion(): string {
  return process.env.KRILLO_FETCH_REGION || process.env.VERCEL_REGION || 'local';
}

export class ArtefactStore {
  private items = new Map<string, Artefact>();
  private n = 0;

  add(a: Omit<Artefact, 'ref' | 'bodySha256' | 'truncated' | 'fetchRegion' | 'body'> & { body?: string }): string {
    const ref = `a${++this.n}`;
    // Postgres text cannot hold NUL; strip it before hashing so the hash matches what is stored.
    const full = (a.body ?? '').replace(/\u0000/g, '');
    const body = full.length > MAX_STORED_BODY ? full.slice(0, MAX_STORED_BODY) : full;
    this.items.set(ref, {
      ...a,
      ref,
      body,
      bodySha256: sha256(body),
      truncated: full.length > MAX_STORED_BODY,
      fetchRegion: fetchRegion(),
    });
    return ref;
  }

  get(ref: string): Artefact | undefined {
    return this.items.get(ref);
  }

  has(ref: string): boolean {
    return this.items.has(ref);
  }

  all(): Artefact[] {
    return [...this.items.values()];
  }
}

/* ------------------------------------------------------------- evidence refs
 * An evidence ref points at an exact place in an artefact, plus a short excerpt
 * shown inline in the report. For body locators the excerpt is a verbatim
 * substring of the stored body; a test enforces that.
 */

export type Locator =
  | { line: number }
  | { header: string }
  | { headers: 'all' }
  | { status: true }
  | { json_pointer: string }
  | { derived: string };

export interface EvidenceRef {
  artefact: string;
  locator: Locator;
  excerpt: string;
}

function clip(s: string): string {
  const t = s.trim();
  return t.length > MAX_EXCERPT ? t.slice(0, MAX_EXCERPT - 3) + '...' : t;
}

function lineAt(body: string, index: number): { line: number; text: string } {
  const before = body.slice(0, index);
  const line = before.split('\n').length;
  const start = before.lastIndexOf('\n') + 1;
  let end = body.indexOf('\n', index);
  if (end < 0) end = body.length;
  return { line, text: body.slice(start, end) };
}

/** Builders for evidence refs. Each returns null when the artefact cannot back it. */
export class Ev {
  constructor(private store: ArtefactStore) {}

  /** The response status line: "GET url -> HTTP 404, 123 bytes". */
  status(ref: string | undefined): EvidenceRef | null {
    const a = ref ? this.store.get(ref) : undefined;
    if (!a) return null;
    const outcome = a.statusCode === 0 ? `no response (${a.error ?? 'request failed'})` : `HTTP ${a.statusCode}, ${a.byteSize} bytes`;
    const ua = a.request.userAgent.includes('GPTBot') ? ' as GPTBot' : a.request.userAgent.includes('ClaudeBot') ? ' as ClaudeBot' : '';
    return { artefact: a.ref, locator: { status: true }, excerpt: clip(`${a.request.method} ${a.url}${ua} -> ${outcome}`) };
  }

  /** One response header, or its absence shown against the headers that did arrive. */
  header(ref: string | undefined, name: string): EvidenceRef | null {
    const a = ref ? this.store.get(ref) : undefined;
    if (!a || a.statusCode === 0) return null;
    const key = name.toLowerCase();
    const value = a.responseHeaders[key];
    if (value !== undefined) return { artefact: a.ref, locator: { header: key }, excerpt: clip(`${key}: ${value}`) };
    const names = Object.keys(a.responseHeaders).sort();
    return {
      artefact: a.ref,
      locator: { headers: 'all' },
      excerpt: clip(`No ${key} header. HTTP ${a.statusCode} sent ${names.length} headers: ${names.join(', ')}`),
    };
  }

  /** The first line of the body matching a pattern, verbatim. */
  line(ref: string | undefined, pattern: RegExp | string): EvidenceRef | null {
    const a = ref ? this.store.get(ref) : undefined;
    if (!a || !a.body) return null;
    const idx = typeof pattern === 'string' ? a.body.indexOf(pattern) : a.body.search(pattern);
    if (idx < 0) return null;
    return this.at(a, idx);
  }

  /**
   * A parsed tag, cited exactly: from its "<" to the end of the element (the
   * closing tag for short text elements such as title, h1 and a), so the excerpt
   * shows the thing the check read and nothing after it. The locator still gives
   * the line, for finding it in the full response.
   */
  offset(ref: string | undefined, index: number): EvidenceRef | null {
    const a = ref ? this.store.get(ref) : undefined;
    if (!a || !a.body || index < 0 || index >= a.body.length) return null;
    const base = this.at(a, index);
    const name = a.body.slice(index, index + 20).match(/^<([a-zA-Z][a-zA-Z0-9-]*)/)?.[1]?.toLowerCase();
    if (!name) return base;
    let end = a.body.indexOf('>', index);
    if (end < 0) return base;
    end += 1;
    if (['title', 'h1', 'a', 'button'].includes(name)) {
      const close = a.body.toLowerCase().indexOf(`</${name}>`, end);
      if (close > 0 && close - index < MAX_EXCERPT) end = close + name.length + 3;
    }
    const excerpt = a.body.slice(index, Math.min(end, index + MAX_EXCERPT)).trim();
    return { ...base, excerpt };
  }

  private at(a: Artefact, idx: number): EvidenceRef {
    const { line, text } = lineAt(a.body, idx);
    let excerpt = text;
    if (excerpt.length > MAX_EXCERPT) {
      // Minified HTML puts the whole page on one line: show the window around the match.
      // Start at the match itself so the cited tag is the first thing the reader sees.
      const col = idx - (a.body.lastIndexOf('\n', idx - 1) + 1);
      excerpt = text.slice(col, col + MAX_EXCERPT);
    }
    return { artefact: a.ref, locator: { line }, excerpt: excerpt.trim() };
  }

  /** A value read from a JSON artefact. */
  json(ref: string | undefined, pointer: string, value: unknown): EvidenceRef | null {
    const a = ref ? this.store.get(ref) : undefined;
    if (!a) return null;
    return { artefact: a.ref, locator: { json_pointer: pointer }, excerpt: clip(`${pointer} = ${JSON.stringify(value)}`) };
  }

  /** A fact the check computed from the artefact (a count, a word total). Says how. */
  derived(ref: string | undefined, how: string, excerpt: string): EvidenceRef | null {
    const a = ref ? this.store.get(ref) : undefined;
    if (!a) return null;
    return { artefact: a.ref, locator: { derived: how }, excerpt: clip(excerpt) };
  }
}

/* ---------------------------------------------------------------- outcomes */

export type CheckStatus = 'pass' | 'fail' | 'warn' | 'info' | 'not_applicable' | 'not_measured' | 'error';
export const MEASURED: ReadonlySet<CheckStatus> = new Set(['pass', 'fail', 'warn']);

export type Json = string | number | boolean | null | Json[] | { [k: string]: Json };

/** A finding as a check writes it: id and pillar come from the catalogue. */
export type FindingDraft = Omit<Finding, 'id' | 'pillar' | 'evidenceRefs'>;

export type Outcome =
  | { status: 'pass' | 'info'; value: Json; evidence: Array<EvidenceRef | null> }
  | { status: 'fail' | 'warn'; value: Json; evidence: Array<EvidenceRef | null>; finding: FindingDraft }
  | { status: 'not_applicable' | 'not_measured'; reason: string; evidence?: Array<EvidenceRef | null> };

export interface CheckResult {
  checkId: string;
  checkVersion: number;
  pillar: Pillar;
  status: CheckStatus;
  value: Json | null;
  reason: string | null;
  severity: Severity | null;
  confidence: number | null;
  evidence: EvidenceRef[];
  finding: Finding | null;
  measuredAt: string;
}

export const pass = (value: Json, ...evidence: Array<EvidenceRef | null>): Outcome => ({ status: 'pass', value, evidence });
export const info = (value: Json, ...evidence: Array<EvidenceRef | null>): Outcome => ({ status: 'info', value, evidence });
export const notMeasured = (reason: string, ...evidence: Array<EvidenceRef | null>): Outcome => ({ status: 'not_measured', reason, evidence });
export const notApplicable = (reason: string, ...evidence: Array<EvidenceRef | null>): Outcome => ({ status: 'not_applicable', reason, evidence });

/** A failing result. Critical and high findings fail; medium and low warn. */
export function failed(value: Json, finding: FindingDraft, ...evidence: Array<EvidenceRef | null>): Outcome {
  const status = finding.severity === 'critical' || finding.severity === 'high' ? 'fail' : 'warn';
  return { status, value, evidence, finding };
}

/**
 * Runs checks and keeps the rules that make a report trustworthy:
 *  - a result exists only for a check in the catalogue, and only once;
 *  - pass, fail and warn need at least one evidence ref to a stored artefact,
 *    otherwise the result is recorded as not measured, never as a pass;
 *  - a check that throws is an error, not a pass and not the site's fault;
 *  - every catalogue check that produced nothing is recorded as not measured.
 */
export class Recorder {
  readonly ev: Ev;
  private results = new Map<string, CheckResult>();
  readonly problems: string[] = [];

  constructor(readonly store: ArtefactStore, private now: () => string = () => new Date().toISOString()) {
    this.ev = new Ev(store);
  }

  async check(id: string, fn: () => Outcome | Promise<Outcome>): Promise<void> {
    const meta = CATALOG_BY_ID.get(id);
    if (!meta) {
      this.problems.push(`check ${id} is not in the catalogue`);
      return;
    }
    if (this.results.has(id)) {
      this.problems.push(`check ${id} ran twice`);
      return;
    }
    let outcome: Outcome;
    try {
      outcome = await fn();
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      this.results.set(id, this.base(meta, 'error', `The check failed inside Krillo (${message.slice(0, 160)}). This is our fault, not the site's.`));
      return;
    }
    this.results.set(id, this.resolve(meta, outcome));
  }

  private base(meta: CatalogEntry, status: CheckStatus, reason: string | null, evidence: EvidenceRef[] = []): CheckResult {
    return {
      checkId: meta.id,
      checkVersion: meta.version,
      pillar: meta.pillar,
      status,
      value: null,
      reason,
      severity: null,
      confidence: null,
      evidence,
      finding: null,
      measuredAt: this.now(),
    };
  }

  private resolve(meta: CatalogEntry, o: Outcome): CheckResult {
    const evidence = (o.evidence ?? []).filter((e): e is EvidenceRef => !!e && this.store.has(e.artefact)).slice(0, 8);
    if (o.status === 'not_measured' || o.status === 'not_applicable') {
      return this.base(meta, o.status, o.reason, evidence);
    }
    if (evidence.length === 0) {
      this.problems.push(`check ${meta.id} concluded ${o.status} with no evidence; recorded as not measured`);
      return this.base(meta, 'not_measured', 'The check reached a conclusion but could not point at the response it read, so the conclusion is not shown.');
    }
    const measured = o as Exclude<Outcome, { status: 'not_applicable' | 'not_measured' }>;
    const result = this.base(meta, measured.status, null, evidence);
    result.value = measured.value;
    if (measured.status === 'fail' || measured.status === 'warn') {
      result.severity = measured.finding.severity;
      result.confidence = measured.finding.confidence;
      result.finding = { ...measured.finding, id: meta.id, pillar: meta.pillar, evidenceRefs: evidence };
    }
    return result;
  }

  /** All results in catalogue order, with a not-measured row for every check that never ran. */
  finish(): CheckResult[] {
    return CATALOG.map((meta) => this.results.get(meta.id) ?? this.base(meta, 'not_measured', 'This check did not run on this scan.'));
  }
}
