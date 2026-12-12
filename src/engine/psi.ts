import type { PsiMetrics } from './types';

interface PsiOptions { key?: string; timeoutMs?: number }

export async function runPsi(url: string, opts: PsiOptions = {}): Promise<PsiMetrics> {
  const timeoutMs = opts.timeoutMs ?? 45000;
  if (!opts.key) return { source: 'lab', error: 'no-api-key' };
  const params = new URLSearchParams({ url, strategy: 'mobile', category: 'performance' });
  if (opts.key) params.set('key', opts.key);
  const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, { signal: ctrl.signal, headers: { accept: 'application/json' } });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      return { source: 'lab', error: `PageSpeed ${res.status} ${text.slice(0, 120)}` };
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
    if (out.inp === undefined) out.inp = undefined;
    return out;
  } catch (err) {
    return { source: 'lab', error: err instanceof Error ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}
