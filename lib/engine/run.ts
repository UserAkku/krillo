import { buildContext, type Ctx, type CrawlOptions } from './context';
import { aiChecks } from './checks/ai';
import { searchChecks } from './checks/search';
import { speedChecks } from './checks/speed';
import { trustChecks } from './checks/trust';
import { ENGINE_VERSION } from './catalog';
import { summarisePillars } from './pillar';
import { Recorder, fetchRegion } from './record';
import { buildVerdict, orderFindings, rankFindings } from './score';
import { extractBusiness } from './business';
import type { AuditResult, Finding } from './types';

export interface RunOptions extends CrawlOptions {
  id?: string;
}

export interface ScanTiming {
  crawlMs: number;
  checksMs: number;
  totalMs: number;
  artefacts: number;
}

export async function runAudit(input: string, opts: RunOptions = {}): Promise<AuditResult & { timing: ScanTiming }> {
  const started = Date.now();
  const onProgress = opts.onProgress ?? (() => {});
  const ctx: Ctx = await buildContext(input, opts);
  const crawled = Date.now();
  onProgress('Running the checks', 93);

  const recorder = new Recorder(ctx.store);
  await aiChecks(ctx, recorder);
  await searchChecks(ctx, recorder);
  await speedChecks(ctx, recorder);
  await trustChecks(ctx, recorder);
  const checks = recorder.finish();
  if (recorder.problems.length) console.error('[krillo-checks] ' + JSON.stringify(recorder.problems));

  const findings: Finding[] = orderFindings(checks.flatMap((c) => (c.finding ? [c.finding] : [])));
  const pillars = summarisePillars(checks.map((c) => ({ checkId: c.checkId, pillar: c.pillar, status: c.status, reason: c.reason })));
  const top = rankFindings(findings, 3);
  const { headline, verdict } = buildVerdict(pillars, findings, top);

  const facts = {
    pagesFound: Math.max(ctx.sitemap.urls.length, ctx.pages.length),
    pagesCrawled: ctx.pages.filter((p) => p.ok && p.htmlBytes > 0).length,
    pagesUnread: ctx.unreadPaths.length,
    unreadPaths: ctx.unreadPaths,
    assetsScanned: ctx.assets.length,
    totalWeight: ctx.assets.reduce((s, a) => s + (a.bytes || 0), 0) + ctx.home.htmlBytes,
    title: ctx.home.parsed.title,
    description: ctx.home.parsed.meta['description'] || '',
    tech: ctx.tech,
    psi: ctx.psi,
    robotsFound: ctx.robots.found,
    sitemapFound: ctx.sitemap.found,
    https: ctx.origin.startsWith('https://'),
  };

  const business = extractBusiness({
    origin: ctx.origin,
    pages: ctx.pages,
    feed: ctx.feed,
    store: ctx.store,
  });

  const done = Date.now();
  const timing: ScanTiming = { crawlMs: crawled - started, checksMs: done - crawled, totalMs: done - started, artefacts: ctx.store.all().length };
  console.log('[krillo-scan] ' + JSON.stringify({ host: ctx.host, ...timing, measured: pillars.reduce((s, p) => s + p.measured, 0), findings: findings.length }));

  onProgress('Done', 100);
  return {
    id: opts.id ?? Math.random().toString(36).slice(2, 10),
    url: input,
    finalUrl: ctx.home.finalUrl,
    host: ctx.host,
    createdAt: new Date(started).toISOString(),
    durationMs: timing.totalMs,
    engineVersion: ENGINE_VERSION,
    fetchRegion: fetchRegion(),
    verdict,
    headline,
    pillars,
    top,
    findings,
    checks,
    artefacts: ctx.store.all(),
    facts,
    business,
    timing,
  };
}
