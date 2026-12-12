import type { PsiMetrics } from './types';

interface PsiOptions { key?: string; timeoutMs?: number }

export interface PsiRun {
  metrics: PsiMetrics;
  /** The endpoint called, with the API key removed. */
  url: string;
  status: number;
  fetchedAt: string;
  ms: number;
  /**
   * The parts of the PageSpeed response the speed checks read, verbatim. The full
   * response carries megabytes of screenshots; those keys are dropped and named in
   * `note` so the stored artefact says exactly what it omits.
   */
  body: string;
  note?: string;
}

const METRIC_AUDITS = [
  'largest-contentful-paint',
  'first-contentful-paint',
  'cumulative-layout-shift',
  'total-blocking-time',
  'speed-index',
  'interactive',
  'server-response-time',
];

function keep(data: any): unknown {
  const audits = data?.lighthouseResult?.audits ?? {};
  const kept: Record<string, unknown> = {};
  for (const k of METRIC_AUDITS) {
    if (audits[k]) kept[k] = { id: audits[k].id, numericValue: audits[k].numericValue, numericUnit: audits[k].numericUnit, displayValue: audits[k].displayValue };
  }
  return {
    id: data?.id,
    analysisUTCTimestamp: data?.analysisUTCTimestamp,
    loadingExperience: data?.loadingExperience ?? null,
    originLoadingExperience: data?.originLoadingExperience ?? null,
    lighthouseResult: data?.lighthouseResult
      ? {
          lighthouseVersion: data.lighthouseResult.lighthouseVersion,
          fetchTime: data.lighthouseResult.fetchTime,
          finalUrl: data.lighthouseResult.finalUrl ?? data.lighthouseResult.finalDisplayedUrl,
          formFactor: data.lighthouseResult.configSettings?.formFactor,
          categories: { performance: { score: data.lighthouseResult.categories?.performance?.score ?? null } },
          audits: kept,
        }
      : null,
  };
}

/** PageSpeed's error, in words. Its raw JSON is kept in the stored artefact. */
export function psiErrorText(status: number, body: string): string {
  let message = '';
  try { message = String(JSON.parse(body)?.error?.message ?? ''); } catch { message = body; }
  if (/FAILED_DOCUMENT_REQUEST|ERRORED_DOCUMENT_REQUEST|NO_FCP|DNS_FAILURE/i.test(message)) return 'Google could not load the page either';
  if (status === 429 || /quota/i.test(message)) return "Google's request quota for this server is used up";
  if (status === 400 && /key/i.test(message)) return 'Google refused the API key';
  return `Google answered HTTP ${status}${message ? `: ${message.replace(/\s+/g, ' ').slice(0, 100)}` : ''}`;
}

export async function runPsi(url: string, opts: PsiOptions = {}): Promise<PsiRun> {
  const timeoutMs = opts.timeoutMs ?? 45000;
  const started = Date.now();
  const fetchedAt = new Date(started).toISOString();
  const params = new URLSearchParams({ url, strategy: 'mobile', category: 'performance' });
  const publicUrl = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`;
  if (!opts.key) {
    return { metrics: { source: 'lab', error: 'no-api-key' }, url: publicUrl, status: 0, fetchedAt, ms: 0, body: '', note: 'Not requested: no PageSpeed API key is configured.' };
  }
  const endpoint = `${publicUrl}&key=${encodeURIComponent(opts.key)}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, { signal: ctrl.signal, headers: { accept: 'application/json' } });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { metrics: { source: 'lab', error: psiErrorText(res.status, text) }, url: publicUrl, status: res.status, fetchedAt, ms: Date.now() - started, body: text.slice(0, 4000) };
    }
    const data: any = await res.json();
    const audits = data?.lighthouseResult?.audits ?? {};
    const num = (k: string) => (typeof audits?.[k]?.numericValue === 'number' ? audits[k].numericValue : undefined);
    const field = data?.loadingExperience;
    const fieldMetric = (k: string) => field?.metrics?.[k]?.percentile;
    const hasField = !!field?.metrics && Object.keys(field.metrics).length > 0;
    const out: PsiMetrics = {
      source: hasField ? 'field' : 'lab',
      perfScore: typeof data?.lighthouseResult?.categories?.performance?.score === 'number'
        ? Math.round(data.lighthouseResult.categories.performance.score * 100) : undefined,
    };
    if (hasField) {
      out.lcp = fieldMetric('LARGEST_CONTENTFUL_PAINT_MS');
      out.inp = fieldMetric('INTERACTION_TO_NEXT_PAINT_MS');
      out.cls = typeof fieldMetric('CUMULATIVE_LAYOUT_SHIFT_SCORE') === 'number' ? fieldMetric('CUMULATIVE_LAYOUT_SHIFT_SCORE') / 100 : undefined;
      out.fcp = fieldMetric('FIRST_CONTENTFUL_PAINT_MS');
      out.sampleSize = field?.metrics?.LARGEST_CONTENTFUL_PAINT_MS?.distributions?.[0]?.max;
    }
    if (out.lcp === undefined) out.lcp = num('largest-contentful-paint');
    if (out.fcp === undefined) out.fcp = num('first-contentful-paint');
    if (out.cls === undefined) out.cls = num('cumulative-layout-shift');
    if (out.tbt === undefined) out.tbt = num('total-blocking-time');
    if (out.si === undefined) out.si = num('speed-index');
    return {
      metrics: out,
      url: publicUrl,
      status: res.status,
      fetchedAt,
      ms: Date.now() - started,
      body: JSON.stringify(keep(data), null, 2),
      note: 'Screenshots, the full audit list and the stack packs were removed from the stored response; every value the speed checks read is kept.',
    };
  } catch (err) {
    return { metrics: { source: 'lab', error: err instanceof Error ? err.message : String(err) }, url: publicUrl, status: 0, fetchedAt, ms: Date.now() - started, body: '' };
  } finally {
    clearTimeout(timer);
  }
}
