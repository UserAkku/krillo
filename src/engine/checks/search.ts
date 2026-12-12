import type { Ctx, Page } from '../context';
import type { Finding } from '../types';
import { head, mapLimit } from '../net';
import { resolveUrl, sameHost } from '../html';

function listPaths(pages: Page[], max = 4): string {
  return pages.slice(0, max).map((p) => p.path).join(', ') + (pages.length > max ? ` and ${pages.length - max} more` : '');
}

export async function searchChecks(ctx: Ctx): Promise<Finding[]> {
  const out: Finding[] = [];
  const pages = ctx.pages;

  const missingTitle = pages.filter((p) => !p.parsed.title);
  if (missingTitle.length) {
    out.push({
      id: 'search.missing-title',
      pillar: 'search',
      severity: 'critical',
      title: `${missingTitle.length} page${missingTitle.length > 1 ? 's' : ''} with no title tag`,
      evidence: `No <title> found on: ${listPaths(missingTitle)}.`,
      why: 'The title is the clickable headline in Google and the label an AI assistant reads first. Without it the search engine invents one from your body copy.',
      fix: ['Give every page a unique title of 50 to 60 characters: what it sells, then who it is for.', 'Put the brand at the end, not the start.'],
      code: { lang: 'html', body: '<title>Handmade leather bags for daily carry | Your Brand</title>' },
      effortMinutes: 15,
      impact: 5,
      confidence: 1,
      pages: missingTitle.map((p) => p.path),
    });
  }

  const longTitles = pages.filter((p) => p.parsed.title && p.parsed.title.length > 65);
  if (longTitles.length) {
    out.push({
      id: 'search.title-too-long',
      pillar: 'search',
      severity: 'medium',
      title: `${longTitles.length} title${longTitles.length > 1 ? 's are' : ' is'} long enough to be cut off in Google`,
      evidence: longTitles.slice(0, 3).map((p) => `"${p.parsed.title}" is ${p.parsed.title.length} characters`).join('; ') + '. Google shows roughly 60.',
      why: 'The part that gets cut is usually the part that says what you sell, so the result reads like a half sentence.',
      fix: ['Trim to 60 characters, front-loading the product and the benefit.'],
      effortMinutes: 10,
      impact: 2,
      confidence: 0.95,
      pages: longTitles.map((p) => p.path),
    });
  }

  const titleMap = new Map<string, Page[]>();
  for (const p of pages) {
    if (!p.parsed.title) continue;
    const key = p.parsed.title.toLowerCase().trim();
    titleMap.set(key, [...(titleMap.get(key) ?? []), p]);
  }
  const dupTitles = [...titleMap.entries()].filter(([, ps]) => ps.length > 1);
  if (dupTitles.length) {
    out.push({
      id: 'search.duplicate-titles',
      pillar: 'search',
      severity: 'high',
      title: `${dupTitles.length} title${dupTitles.length > 1 ? 's are' : ' is'} shared by several pages`,
      evidence: dupTitles.slice(0, 3).map(([t, ps]) => `"${t}" appears on ${ps.length} pages`).join('; ') + '.',
      why: 'Identical titles make pages compete with each other in search, and Google often picks the wrong one to show.',
      fix: ['Write a distinct title for each page that names the specific thing on it.'],
      effortMinutes: 20,
      impact: 4,
      confidence: 0.95,
      pages: dupTitles.flatMap(([, ps]) => ps.map((p) => p.path)).slice(0, 8),
    });
  }

  const missingDesc = pages.filter((p) => !p.parsed.meta['description']);
  if (missingDesc.length) {
    out.push({
      id: 'search.missing-description',
      pillar: 'search',
      severity: 'medium',
      title: `${missingDesc.length} page${missingDesc.length > 1 ? 's have' : ' has'} no meta description`,
      evidence: `No meta description on: ${listPaths(missingDesc)}.`,
      why: 'Google writes its own snippet when you leave this blank, and it usually picks something odd like a cookie notice. The description is also what most AI tools show under a citation.',
      fix: ['Write 140 to 155 characters that say what the page offers and what to do next.'],
      code: { lang: 'html', body: '<meta name="description" content="Full-grain leather bags, hand-stitched in Jaipur, shipped across India in 3 days.">' },
      effortMinutes: 20,
      impact: 3,
      confidence: 1,
      pages: missingDesc.map((p) => p.path),
    });
  }

  const canonicals = pages.filter((p) => !p.parsed.tags.some((t) => t.name === 'link' && (t.attrs.rel || '').toLowerCase() === 'canonical'));
  if (canonicals.length && pages.length > 1) {
    out.push({
      id: 'search.missing-canonical',
      pillar: 'search',
      severity: 'medium',
      title: `${canonicals.length} page${canonicals.length > 1 ? 's have' : ' has'} no canonical tag`,
      evidence: `No rel="canonical" on: ${listPaths(canonicals)}.`,
      why: 'Without a canonical, tracking parameters and www/non-www variants get indexed as separate pages and split whatever ranking you have.',
      fix: ['Add a self-referencing canonical to every page, using the absolute URL you want indexed.'],
      code: { lang: 'html', body: '<link rel="canonical" href="https://yourdomain.com/exact-path" />' },
      effortMinutes: 20,
      impact: 3,
      confidence: 0.9,
      pages: canonicals.map((p) => p.path),
    });
  }

  const badH1 = pages.filter((p) => {
    const h1s = p.parsed.tags.filter((t) => t.name === 'h1');
    return h1s.length !== 1;
  });
  if (badH1.length) {
    const multiple = badH1.filter((p) => p.parsed.tags.filter((t) => t.name === 'h1').length > 1);
    out.push({
      id: 'search.h1-problem',
      pillar: 'search',
      severity: 'medium',
      title: multiple.length
        ? `${multiple.length} page${multiple.length > 1 ? 's have' : ' has'} more than one H1`
        : `${badH1.length} page${badH1.length > 1 ? 's have' : ' has'} no H1 heading`,
      evidence: badH1.slice(0, 3).map((p) => `${p.path}: ${p.parsed.tags.filter((t) => t.name === 'h1').length} H1 tags`).join('; ') + '.',
      why: 'The H1 is the page topic signal. Several H1s dilute it; none leaves the engine guessing which heading matters.',
      fix: ['Use exactly one H1 per page, matching the page intent, and demote the rest to H2.'],
      effortMinutes: 15,
      impact: 2,
      confidence: 0.9,
      pages: badH1.map((p) => p.path),
    });
  }

  if (!ctx.robots.found) {
    out.push({
      id: 'search.no-robots',
      pillar: 'search',
      severity: 'medium',
      title: 'No robots.txt',
      evidence: `A request to ${ctx.origin}/robots.txt returns HTTP ${ctx.robots.status}.`,
      why: 'robots.txt is where you tell crawlers what to skip and where your sitemap lives. Without it, crawlers wander into cart, search and account URLs.',
      fix: ['Publish a robots.txt that points at your sitemap and blocks the private paths.'],
      code: { lang: 'txt', file: '/robots.txt', body: `User-agent: *\nDisallow: /cart/\nDisallow: /account/\nDisallow: /search/\n\nSitemap: ${ctx.origin}/sitemap.xml\n` },
      effortMinutes: 5,
      impact: 3,
      confidence: 1,
    });
  }

  if (!ctx.sitemap.found) {
    out.push({
      id: 'search.no-sitemap',
      pillar: 'search',
      severity: 'high',
      title: 'No readable sitemap',
      evidence: `Neither robots.txt nor ${ctx.origin}/sitemap.xml produced a usable sitemap (HTTP ${ctx.sitemap.status}).`,
      why: 'A sitemap is how a new page gets found in hours instead of weeks, and it is the first thing an audit tool reads to know what you publish.',
      fix: ['Generate a sitemap that lists every public URL with a lastmod date, and declare it in robots.txt.'],
      code: { lang: 'txt', file: '/robots.txt', body: `Sitemap: ${ctx.origin}/sitemap.xml` },
      effortMinutes: 20,
      impact: 4,
      confidence: 1,
    });
  } else if (ctx.sitemap.urls.length === 0) {
    out.push({
      id: 'search.empty-sitemap',
      pillar: 'search',
      severity: 'high',
      title: 'Your sitemap lists no pages',
      evidence: `${ctx.sitemap.url} responded but contained no <loc> URLs.`,
      why: 'An empty sitemap tells crawlers you have nothing to index.',
      fix: ['Check that the sitemap generator is reading the right content source and republish it.'],
      effortMinutes: 20,
      impact: 4,
      confidence: 1,
    });
  }

  const internalLinks: string[] = [];
  for (const t of ctx.home.parsed.tags) {
    if (t.name !== 'a' || !t.attrs.href) continue;
    const abs = resolveUrl(t.attrs.href, ctx.origin);
    if (abs && sameHost(abs, ctx.origin) && !internalLinks.includes(abs)) internalLinks.push(abs);
  }
  if (internalLinks.length < 5) {
    out.push({
      id: 'search.few-internal-links',
      pillar: 'search',
      severity: 'medium',
      title: `Your homepage links to only ${internalLinks.length} of your own pages`,
      evidence: `We found ${internalLinks.length} distinct internal links on the homepage.`,
      why: 'Internal links are how ranking and crawler attention move through a site. A homepage that links nowhere leaves your other pages stranded.',
      fix: ['Link your main sections from the homepage and from each page to related pages.'],
      effortMinutes: 30,
      impact: 3,
      confidence: 0.9,
    });
  }

  const sample = internalLinks.slice(0, 14);
  const linkResults = await mapLimit(sample, 6, async (u) => ({ u, r: await head(u, 8000) }));
  const broken = linkResults.filter((x) => x.r.status >= 400 || x.r.status === 0);
  if (broken.length) {
    out.push({
      id: 'search.broken-links',
      pillar: 'search',
      severity: 'high',
      title: `${broken.length} internal link${broken.length > 1 ? 's are' : ' is'} broken`,
      evidence: broken.slice(0, 4).map((b) => `${new URL(b.u).pathname} returns ${b.r.status || 'no response'}`).join('; ') + '.',
      why: 'A dead internal link wastes the crawler budget and drops a visitor on an error page. It is the cheapest fix on this list.',
      fix: ['Point each broken link at the live URL, or remove it.', 'Re-run the audit to confirm every link answers 200.'],
      effortMinutes: 20,
      impact: 3,
      confidence: 0.95,
      pages: broken.map((b) => new URL(b.u).pathname),
    });
  }

  const ogImage = ctx.home.parsed.meta['og:image'];
  const ogTitle = ctx.home.parsed.meta['og:title'];
  if (!ogImage || !ogTitle) {
    out.push({
      id: 'search.weak-open-graph',
      pillar: 'search',
      severity: 'medium',
      title: !ogImage ? 'No social preview image on the homepage' : 'Incomplete social preview tags',
      evidence: !ogImage
        ? 'og:image is missing, so every share on WhatsApp, LinkedIn, Slack or X shows a bare link or a random image.'
        : `og:title is missing (og:image present).`,
      why: 'Shared links are how a small brand gets passed around. A blank card cuts clicks on every share.',
      fix: ['Add og:title, og:description and a 1200x630 og:image to the site layout.', 'Use a real screenshot or product photo, not a logo on white.'],
      code: {
        lang: 'html',
        body: `<meta property="og:title" content="Your page title" />\n<meta property="og:description" content="One line that makes someone click." />\n<meta property="og:image" content="${ctx.origin}/og.png" />\n<meta name="twitter:card" content="summary_large_image" />`,
      },
      effortMinutes: 20,
      impact: 3,
      confidence: 0.95,
    });
  }

  if (ctx.home.redirects.length > 1) {
    out.push({
      id: 'search.redirect-chain',
      pillar: 'search',
      severity: 'medium',
      title: `Your homepage takes ${ctx.home.redirects.length} redirects before it loads`,
      evidence: `Chain: ${ctx.home.redirects.map((r) => new URL(r).pathname || '/').join(' -> ')} -> ${new URL(ctx.home.finalUrl).pathname || '/'}.`,
      why: 'Every hop adds latency before the first byte and leaks a little ranking signal. One redirect is normal, three is a misconfiguration.',
      fix: ['Point the first URL straight at the final one, in a single 301.'],
      effortMinutes: 15,
      impact: 2,
      confidence: 0.9,
    });
  }

  if (ctx.httpRedirect === 200) {
    out.push({
      id: 'search.http-served',
      pillar: 'search',
      severity: 'high',
      title: 'The site answers on plain http:// instead of redirecting',
      evidence: `http://${ctx.host}/ returned HTTP 200 rather than a redirect to https.`,
      why: 'Two copies of every page compete in search, and visitors on the insecure version see a browser warning.',
      fix: ['Force a 301 from http to https at the edge or the web server.'],
      effortMinutes: 15,
      impact: 4,
      confidence: 0.9,
    });
  }

  if (!ctx.home.parsed.lang) {
    out.push({
      id: 'search.no-lang',
      pillar: 'search',
      severity: 'low',
      title: 'The html tag has no lang attribute',
      evidence: '<html> is missing a lang attribute.',
      why: 'Screen readers and translation tools use it to pick pronunciation, and search engines use it for language targeting.',
      fix: ['Set lang on the html element, for example lang="en" or lang="hi".'],
      code: { lang: 'html', body: '<html lang="en">' },
      effortMinutes: 2,
      impact: 1,
      confidence: 1,
    });
  }

  if (!ctx.home.parsed.meta['viewport']) {
    out.push({
      id: 'search.no-viewport',
      pillar: 'search',
      severity: 'high',
      title: 'No mobile viewport tag',
      evidence: 'The homepage has no <meta name="viewport">, so phones render the desktop layout zoomed out.',
      why: 'Google indexes the mobile version of your site first, and a zoomed-out page is a bad first impression and a ranking problem.',
      fix: ['Add the standard viewport meta tag to the head.'],
      code: { lang: 'html', body: '<meta name="viewport" content="width=device-width, initial-scale=1" />' },
      effortMinutes: 5,
      impact: 4,
      confidence: 1,
    });
  }

  return out;
}
