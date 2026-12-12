import { buildContext, type Ctx, type CrawlOptions } from './context';
import { aiChecks } from './checks/ai';
import { searchChecks } from './checks/search';
import { speedChecks } from './checks/speed';
import { trustChecks } from './checks/trust';
import { buildPillars, buildVerdict, grade, overallScore, rankFindings } from './score';
import type { AuditResult, Finding } from './types';

export interface RunOptions extends CrawlOptions {
  id?: string;
}

export async function runAudit(input: string, opts: RunOptions = {}): Promise<AuditResult> {
  const started = Date.now();
  const onProgress = opts.onProgress ?? (() => {});
  const ctx: Ctx = await buildContext(input, opts);
  onProgress('Ranking what matters most', 93);

  const findings: Finding[] = [
    ...aiChecks(ctx),
    ...(await searchChecks(ctx)),
    ...speedChecks(ctx),
    ...trustChecks(ctx),
  ];

  const pillars = buildPillars(findings);
  const score = overallScore(pillars);
  const top = rankFindings(findings, 3);
  const { headline, verdict } = buildVerdict(score, pillars, top);

  const facts = {
    pagesFound: Math.max(ctx.sitemap.urls.length, ctx.pages.length),
    pagesCrawled: ctx.pages.length,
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

  onProgress('Done', 100);
  return {
    id: opts.id ?? Math.random().toString(36).slice(2, 10),
    url: input,
    finalUrl: ctx.home.finalUrl,
    host: ctx.host,
    createdAt: new Date().toISOString(),
    durationMs: Date.now() - started,
    score,
    grade: grade(score),
    verdict,
    headline,
    pillars,
    top,
    findings,
    facts,
  };
}
