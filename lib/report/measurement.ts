import { z } from 'zod';
import { summarisePillars } from '../engine/pillar';
import type { EvidenceReport, ReportCheck } from './load';

// Presentation only. The recorded verdict always comes from the engine.
function format<S extends z.ZodRawShape>(shape: S, describe: (v: z.infer<z.ZodObject<S>>) => string) {
  const schema = z.object(shape);
  return (value: unknown) => {
    const result = schema.safeParse(value);
    return result.success ? describe(result.data) : null;
  };
}

const count = z.number().int().nonnegative();
const flag = z.boolean();
const optionalText = z.string().nullable();
const list = z.array(z.unknown());
const source = z.enum(['lab', 'field']);
const origin = (s: 'lab' | 'field') => s === 'lab' ? 'Lab test' : 'Real users';
const quantity = (n: number, noun: string) => `${n} ${noun}${n === 1 ? '' : 's'}`;
const missing = format({ missing: list, pages: count }, v => `Missing on ${v.missing.length} of ${v.pages} pages`);
const types = format({ types: z.array(z.string()) }, v => v.types.join(', ') || 'No matching types found');
const lcp = format({ source, lcpMs: count }, v => `${origin(v.source)} · ${v.lcpMs} ms`);
const found = format({ found: flag }, v => v.found ? 'File found' : 'File missing');

const cookieFlags = format({
  missing: z.array(z.object({ name: z.string(), flags: z.array(z.enum(['Secure', 'HttpOnly', 'SameSite'])).nonempty() })),
}, v => v.missing.length
  ? v.missing.map(c => `${c.name} missing ${c.flags.join(', ')}`).join(' · ')
  : 'Secure, HttpOnly and SameSite present');
const legacyCookie = format({ secure: flag }, v => v.secure ? 'Secure flag present' : 'Secure flag missing');

export const formats: Record<string, (value: unknown) => string | null> = {
  'ai.robots-blocks-all': format({ robotsFound: flag, blocksAll: flag.optional() }, v =>
    !v.robotsFound ? 'No robots.txt found' : v.blocksAll ? 'All crawlers blocked' : 'No blanket block'),
  'ai.robots-blocks-ai-bots': format({ blocked: z.array(z.string()) }, v =>
    v.blocked.length ? 'Blocked by rule · ' + v.blocked.join(', ') : 'No matching block rules'),
  'ai.firewall-blocks-ai': format({ probes: z.array(z.object({ status: count.nullable() })) }, v =>
    `${v.probes.filter(p => p.status === 200).length} of ${v.probes.length} test requests returned HTTP 200`),
  'ai.content-not-in-html': format({ words: count }, v => quantity(v.words, 'word') + ' in HTML'),
  'ai.no-organization-schema': types,
  'ai.no-content-schema': types,
  'ai.schema-no-sameas': format({ sameAs: count }, v => quantity(v.sameAs, 'profile link')),
  'ai.thin-content': format({ averageWords: count }, v => `${v.averageWords} words per page on average`),
  'ai.no-llms-txt': found,
  'ai.noindex-pages': format({ noindex: list, pages: count }, v => `${v.noindex.length} of ${v.pages} pages marked noindex`),
  'search.missing-title': missing,
  'search.missing-description': missing,
  'search.missing-canonical': missing,
  'search.title-too-long': format({ titles: z.array(z.object({ length: count })).nonempty() }, v =>
    'Longest title · ' + quantity(Math.max(...v.titles.map(t => t.length)), 'character')),
  'search.duplicate-titles': format({ duplicates: list }, v => quantity(v.duplicates.length, 'repeated title')),
  'search.h1-problem': format({ counts: z.array(z.object({ h1: count })) }, v =>
    `${v.counts.filter(p => p.h1 === 1).length} of ${v.counts.length} pages have one H1`),
  'search.no-robots': found,
  'search.no-sitemap': format({ found: flag }, v => v.found ? 'Sitemap found' : 'No sitemap found'),
  'search.empty-sitemap': format({ urls: count }, v => quantity(v.urls, 'URL')),
  'search.few-internal-links': format({ internalLinks: count }, v => quantity(v.internalLinks, 'internal link')),
  'search.broken-links': format({ broken: list, followed: count, noResponse: count }, v =>
    `${v.broken.length} broken among ${v.followed} checked · ${v.noResponse} unanswered`),
  'search.weak-open-graph': format({ ogTitle: flag, ogImage: flag }, v =>
    `Title ${v.ogTitle ? 'present' : 'missing'} · image ${v.ogImage ? 'present' : 'missing'}`),
  'search.redirect-chain': format({ redirects: count }, v => quantity(v.redirects, 'redirect')),
  'search.http-served': format({ status: count }, v => 'HTTP ' + v.status),
  'search.no-lang': format({ lang: optionalText }, v => v.lang || 'No language declared'),
  'search.no-viewport': format({ viewport: optionalText }, v => v.viewport ? 'Viewport tag found' : 'No viewport tag'),
  'speed.lcp-poor': lcp,
  'speed.lcp-slow': lcp,
  'speed.inp-slow': format({ inpMs: count }, v => `${v.inpMs} ms`),
  'speed.cls-shift': format({ cls: z.number(), source }, v => `${origin(v.source)} · layout shift ${v.cls}`),
  'speed.slow-server': format({ medianMs: count }, v => `Median response · ${v.medianMs} ms`),
  'speed.page-weight': format({ totalBytes: count, assetsSized: count, assetsRequested: count }, v =>
    `${v.totalBytes / 1000} KB · ${v.assetsSized} of ${v.assetsRequested} assets measured`),
  'speed.heavy-images': format({ heavy: list, images: count }, v => `${v.heavy.length} of ${v.images} images over the limit`),
  'speed.legacy-image-format': format({ legacy: list, large: count }, v => `${v.legacy.length} of ${v.large} in older formats`),
  'speed.no-compression': format({ uncompressed: list, checked: count }, v => `${v.uncompressed.length} of ${v.checked} uncompressed`),
  'speed.weak-cache': format({ weak: list, checked: count }, v => `${v.weak.length} of ${v.checked} below a day`),
  'speed.render-blocking': format({ blockingScripts: count, stylesheets: count }, v =>
    quantity(v.blockingScripts, 'script') + ' · ' + quantity(v.stylesheets, 'stylesheet')),
  'speed.third-party': format({ thirdPartyHosts: list }, v => quantity(v.thirdPartyHosts.length, 'outside host')),
  'speed.images-no-dimensions': format({ withoutDimensions: count, images: count }, v => `${v.withoutDimensions} of ${v.images} without dimensions`),
  'speed.no-lazy-loading': format({ withoutStrategy: count, images: count }, v => `${v.withoutStrategy} of ${v.images} without a loading hint`),
  'speed.large-html': format({ htmlBytes: count }, v => `${v.htmlBytes / 1000} KB of HTML`),
  'speed.no-field-data': format({ source }, v => v.source === 'field' ? 'Real users · last 28 days' : 'Lab test · single run'),
  'trust.no-hsts': format({ hsts: optionalText }, v => v.hsts || 'Header missing'),
  'trust.no-csp': format({ csp: flag, reportOnly: flag.optional() }, v => v.csp ? 'Policy sent' : v.reportOnly ? 'Report only' : 'No policy sent'),
  'trust.no-nosniff': format({ nosniff: optionalText }, v => v.nosniff || 'Header missing'),
  'trust.no-frame-protection': format({ xFrameOptions: optionalText, frameAncestors: flag }, v =>
    v.xFrameOptions || (v.frameAncestors ? 'frame-ancestors set' : 'Neither header rule found')),
  'trust.mixed-content': format({ insecure: list }, v => quantity(v.insecure.length, 'HTTP resource')),
  'trust.exposed-files': format({ probed: list }, v => quantity(v.probed.length, 'path') + ' checked'),
  'trust.cookie-flags': value => cookieFlags(value) ?? legacyCookie(value),
  'trust.no-contact': format({ contactLink: optionalText, mentionsContact: flag.optional() }, v =>
    v.contactLink ? 'Contact link found' : v.mentionsContact ? 'Contact mentioned in text' : 'No contact details found'),
  'trust.no-privacy': format({ privacyLink: optionalText, mentionsPolicy: flag.optional() }, v =>
    v.privacyLink ? 'Policy link found' : v.mentionsPolicy ? 'Policy mentioned in text' : 'No policy link found'),
  'trust.no-cta': format({ action: flag }, v => v.action ? 'Action found' : 'No action found'),
  'trust.email-auth': format({
    spf: optionalText,
    spfQualifier: optionalText,
    dmarcPolicy: optionalText,
  }, v => {
    const dmarc = v.dmarcPolicy ? `DMARC ${v.dmarcPolicy}` : 'No DMARC record';
    const spf = v.spf ? `SPF ${v.spfQualifier ?? 'present'}` : 'no SPF record';
    return `${dmarc} · ${spf}`;
  }),
};

type StoredReading = Pick<ReportCheck, "checkId" | "status" | "value"> & {
  evidence: { artefactId: string | null; excerpt: string | null }[];
};
export function readableMeasurement(c: StoredReading, sample: boolean) {
  const backed = c.evidence.some(e => (sample || e.artefactId) && e.excerpt?.trim());
  return { backed, measurement: backed && formats[c.checkId]?.(c.value) };
}

export function presentCheck(c: ReportCheck, sample: boolean) {
  if (['not_measured', 'not_applicable', 'error'].includes(c.status)) {
    return { ...c, measurement: c.reason || 'No result recorded' };
  }
  const { backed, measurement } = readableMeasurement(c, sample);
  if (measurement) return { ...c, measurement };
  if (c.status === 'info') return { ...c, measurement: '' };
  const reason = backed ? 'The saved measurement could not be read.' : 'No stored evidence for this check.';
  return { ...c, status: 'not_measured', reason, measurement: reason };
}

export function presentReport(report: EvidenceReport, sample: boolean) {
  const checks = report.checks.map(c => presentCheck(c, sample));
  const pillars = summarisePillars(checks);
  const byId = new Map(checks.map(c => [c.id, c]));
  const findings = report.findings.flatMap(f => {
    const check = byId.get(f.check.id);
    return check && check.checkId === f.checkId && ["fail", "warn"].includes(check.status)
      ? [{ ...f, check }] : [];
  });
  const unreadable = checks.some((c, i) => c.status !== report.checks[i].status);
  const headline = unreadable
    ? 'A stored measurement could not be re-read.'
    : findings.length === report.findings.length ? report.headline : '';
  return { checks, pillars, findings, headline };
}
