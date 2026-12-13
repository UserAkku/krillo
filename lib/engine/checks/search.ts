import type { Ctx, Page } from '../context';
import { parseSitemapXml } from '../files';
import { resolveUrl, sameHost } from '../html';
import { failed, notApplicable, notMeasured, pass, type EvidenceRef, type Recorder } from '../record';
import { fileUnreadable, homeChallenged, homeUnreadable, listPaths, readablePages } from './gates';

export async function searchChecks(ctx: Ctx, r: Recorder): Promise<void> {
  const { ev } = r;
  const pages = readablePages(ctx);
  const homeGap = homeUnreadable(ctx);
  const noPages = () => notMeasured(homeGap ?? 'No page could be read.', ev.status(ctx.home.artefact));

  // Meta tags are keyed the way the parser keys them: name, then property, then itemprop.
  const attrValue = (t: Page['parsed']['tags'][number], name: string, attr: string) =>
    name === 'meta' && (attr === 'name' || attr === 'property')
      ? (t.attrs.name || t.attrs.property || t.attrs.itemprop || '').toLowerCase()
      : (t.attrs[attr] || '').toLowerCase();
  const tagOf = (p: Page, name: string, attr?: [string, string]) =>
    p.parsed.tags.find((t) => t.name === name && (!attr || attrValue(t, name, attr[0]) === attr[1]));
  const cite = (p: Page, name: string, attr?: [string, string], absent?: string): EvidenceRef | null => {
    const tag = tagOf(p, name, attr);
    if (tag) return ev.offset(p.artefact, tag.index);
    return ev.derived(p.artefact, `${name} element in ${p.path}`, `${p.path}: ${absent ?? `no <${name}> element`} in ${p.htmlBytes} bytes of HTML`);
  };
  const titleOf = (p: Page) => cite(p, 'title');

  await r.check('search.missing-title', () => {
    if (!pages.length) return noPages();
    const missing = pages.filter((p) => !p.parsed.title);
    if (!missing.length) return pass({ pages: pages.length, missing: [] }, ...pages.slice(0, 5).map(titleOf));
    return failed(
      { pages: pages.length, missing: missing.map((p) => p.path) },
      {
        severity: 'critical',
        title: `${missing.length} page${missing.length > 1 ? 's' : ''} with no title tag`,
        evidence: `No <title> found on: ${listPaths(missing)}.`,
        why: 'The title is the clickable headline in Google and the label an AI assistant reads first. Without it the search engine invents one from your body copy.',
        fix: ['Give every page a unique title of 50 to 60 characters: what it sells, then who it is for.', 'Put the brand at the end, not the start.'],
        code: { lang: 'html', body: '<title>Handmade leather bags for daily carry | Your Brand</title>' },
        effortMinutes: 15,
        impact: 5,
        confidence: 1,
        pages: missing.map((p) => p.path),
      },
      ...missing.slice(0, 5).map(titleOf),
    );
  });

  await r.check('search.title-too-long', () => {
    if (!pages.length) return noPages();
    const titled = pages.filter((p) => p.parsed.title);
    if (!titled.length) return notApplicable('No crawled page has a title, which the "every page has a title" check reports.');
    const long = titled.filter((p) => p.parsed.title.length > 65);
    const value = { titles: titled.map((p) => ({ path: p.path, length: p.parsed.title.length })) };
    if (!long.length) return pass(value, ...titled.slice(0, 5).map(titleOf));
    return failed(
      value,
      {
        severity: 'medium',
        title: `${long.length} title${long.length > 1 ? 's are' : ' is'} long enough to be cut off in Google`,
        evidence: long.slice(0, 3).map((p) => `"${p.parsed.title}" is ${p.parsed.title.length} characters`).join('; ') + '. Google shows roughly 60.',
        why: 'The part that gets cut is usually the part that says what you sell, so the result reads like a half sentence.',
        fix: ['Trim to 60 characters, front-loading the product and the benefit.'],
        effortMinutes: 10,
        impact: 2,
        confidence: 0.95,
        pages: long.map((p) => p.path),
      },
      ...long.slice(0, 5).map(titleOf),
    );
  });

  await r.check('search.duplicate-titles', () => {
    if (!pages.length) return noPages();
    if (pages.length < 2) return notApplicable('Only one page could be read, so there is nothing to compare its title with.');
    const titleMap = new Map<string, Page[]>();
    for (const p of pages) {
      if (!p.parsed.title) continue;
      const key = p.parsed.title.toLowerCase().trim();
      titleMap.set(key, [...(titleMap.get(key) ?? []), p]);
    }
    const dups = [...titleMap.entries()].filter(([, ps]) => ps.length > 1);
    if (!dups.length) return pass({ pages: pages.length, duplicates: [] }, ...pages.slice(0, 5).map(titleOf));
    return failed(
      { pages: pages.length, duplicates: dups.map(([t, ps]) => ({ title: t, paths: ps.map((p) => p.path) })) },
      {
        severity: 'high',
        title: `${dups.length} title${dups.length > 1 ? 's are' : ' is'} shared by several pages`,
        evidence: dups.slice(0, 3).map(([t, ps]) => `"${t}" appears on ${ps.length} pages`).join('; ') + '.',
        why: 'Identical titles make pages compete with each other in search, and Google often picks the wrong one to show.',
        fix: ['Write a distinct title for each page that names the specific thing on it.'],
        effortMinutes: 20,
        impact: 4,
        confidence: 0.95,
        pages: dups.flatMap(([, ps]) => ps.map((p) => p.path)).slice(0, 8),
      },
      ...dups.slice(0, 2).flatMap(([, ps]) => ps.slice(0, 3).map(titleOf)),
    );
  });

  const descOf = (p: Page) => cite(p, 'meta', ['name', 'description'], 'no meta description');
  await r.check('search.missing-description', () => {
    if (!pages.length) return noPages();
    const missing = pages.filter((p) => !p.parsed.meta['description']);
    if (!missing.length) return pass({ pages: pages.length, missing: [] }, ...pages.slice(0, 5).map(descOf));
    return failed(
      { pages: pages.length, missing: missing.map((p) => p.path) },
      {
        severity: 'medium',
        title: `${missing.length} page${missing.length > 1 ? 's have' : ' has'} no meta description`,
        evidence: `No meta description on: ${listPaths(missing)}.`,
        why: 'Google writes its own snippet when you leave this blank, and it usually picks something odd like a cookie notice. The description is also what most AI tools show under a citation.',
        fix: ['Write 140 to 155 characters that say what the page offers and what to do next.'],
        code: { lang: 'html', body: '<meta name="description" content="Full-grain leather bags, hand-stitched in Jaipur, shipped across India in 3 days.">' },
        effortMinutes: 20,
        impact: 3,
        confidence: 1,
        pages: missing.map((p) => p.path),
      },
      ...missing.slice(0, 5).map(descOf),
    );
  });

  const canonOf = (p: Page) => cite(p, 'link', ['rel', 'canonical'], 'no rel="canonical" link');
  await r.check('search.missing-canonical', () => {
    if (!pages.length) return noPages();
    const missing = pages.filter((p) => !tagOf(p, 'link', ['rel', 'canonical']));
    if (!missing.length) return pass({ pages: pages.length, missing: [] }, ...pages.slice(0, 5).map(canonOf));
    return failed(
      { pages: pages.length, missing: missing.map((p) => p.path) },
      {
        severity: 'medium',
        title: `${missing.length} page${missing.length > 1 ? 's have' : ' has'} no canonical tag`,
        evidence: `No rel="canonical" on: ${listPaths(missing)}.`,
        why: 'Without a canonical, tracking parameters and www/non-www variants get indexed as separate pages and split whatever ranking you have.',
        fix: ['Add a self-referencing canonical to every page, using the absolute URL you want indexed.'],
        code: { lang: 'html', body: '<link rel="canonical" href="https://yourdomain.com/exact-path" />' },
        effortMinutes: 20,
        impact: 3,
        confidence: 0.9,
        pages: missing.map((p) => p.path),
      },
      ...missing.slice(0, 5).map(canonOf),
    );
  });

  await r.check('search.h1-problem', () => {
    if (!pages.length) return noPages();
    const h1s = (p: Page) => p.parsed.tags.filter((t) => t.name === 'h1');
    const citeH1 = (p: Page) => {
      const list = h1s(p);
      if (list.length === 1) return ev.offset(p.artefact, list[0].index);
      return ev.derived(p.artefact, `h1 elements in ${p.path}`, `${p.path}: ${list.length} H1 elements in the served HTML`);
    };
    const bad = pages.filter((p) => h1s(p).length !== 1);
    const value = { counts: pages.map((p) => ({ path: p.path, h1: h1s(p).length })) };
    if (!bad.length) return pass(value, ...pages.slice(0, 5).map(citeH1));
    const multiple = bad.filter((p) => h1s(p).length > 1);
    return failed(
      value,
      {
        severity: 'medium',
        title: multiple.length
          ? `${multiple.length} page${multiple.length > 1 ? 's have' : ' has'} more than one H1`
          : `${bad.length} page${bad.length > 1 ? 's have' : ' has'} no H1 heading`,
        evidence: bad.slice(0, 3).map((p) => `${p.path}: ${h1s(p).length} H1 tags`).join('; ') + '.',
        why: 'The H1 is the page topic signal. Several H1s dilute it; none leaves the engine guessing which heading matters.',
        fix: ['Use exactly one H1 per page, matching the page intent, and demote the rest to H2.'],
        effortMinutes: 15,
        impact: 2,
        confidence: 0.9,
        pages: bad.map((p) => p.path),
      },
      ...bad.slice(0, 5).map(citeH1),
    );
  });

  await r.check('search.no-robots', () => {
    const gap = fileUnreadable(`${ctx.origin}/robots.txt`, ctx.robots.status, r.store.get(ctx.robots.artefact)?.error);
    if (gap) return notMeasured(gap, ev.status(ctx.robots.artefact));
    if (ctx.robots.found) return pass({ found: true }, ev.status(ctx.robots.artefact), ev.line(ctx.robots.artefact, /\S/));
    return failed(
      { found: false, status: ctx.robots.status },
      {
        severity: 'medium',
        title: 'No robots.txt',
        evidence: `A request to ${ctx.origin}/robots.txt returns HTTP ${ctx.robots.status}.`,
        why: 'robots.txt is where you tell crawlers what to skip and where your sitemap lives. Without it, crawlers wander into cart, search and account URLs.',
        fix: ['Publish a robots.txt that points at your sitemap and blocks the private paths.'],
        code: { lang: 'txt', file: '/robots.txt', body: `User-agent: *\nDisallow: /cart/\nDisallow: /account/\nDisallow: /search/\n\nSitemap: ${ctx.origin}/sitemap.xml\n` },
        effortMinutes: 5,
        impact: 3,
        confidence: 1,
      },
      ev.status(ctx.robots.artefact),
    );
  });

  const sitemapRefs = ctx.sitemap.artefacts;
  const sitemapArtefacts = sitemapRefs.map((ref) => r.store.get(ref)).filter((a): a is NonNullable<typeof a> => !!a);
  const sitemapUnreadable = sitemapArtefacts.length > 0 && sitemapArtefacts.every((a) => a.statusCode === 0 || a.statusCode >= 500 || a.statusCode === 401 || a.statusCode === 403 || a.statusCode === 429);
  await r.check('search.no-sitemap', () => {
    const statusEvidence = sitemapRefs.slice(0, 4).map((ref) => ev.status(ref));
    if (ctx.sitemap.found) return pass({ found: true, url: ctx.sitemap.url, urls: ctx.sitemap.urls.length }, ...statusEvidence, ev.line(sitemapRefs[0], /<loc>/i));
    if (sitemapUnreadable) {
      return notMeasured('Every sitemap request failed or was refused, so we cannot say whether a sitemap exists. This check could not run.', ...statusEvidence);
    }
    // A sitemap that answers but lists nothing is reported by search.empty-sitemap, not here.
    if (sitemapArtefacts.some((a) => a.statusCode === 200 && /<(urlset|sitemapindex)/i.test(a.body))) {
      return pass({ found: true, urls: 0 }, ...statusEvidence);
    }
    return failed(
      { found: false, tried: sitemapArtefacts.map((a) => ({ url: a.url, status: a.statusCode })) },
      {
        severity: 'high',
        title: 'No readable sitemap',
        evidence: `Neither robots.txt nor ${ctx.origin}/sitemap.xml produced a usable sitemap (HTTP ${ctx.sitemap.status}).`,
        why: 'A sitemap is how a new page gets found in hours instead of weeks, and it is the first thing an audit tool reads to know what you publish.',
        fix: ['Generate a sitemap that lists every public URL with a lastmod date, and declare it in robots.txt.'],
        code: { lang: 'txt', file: '/robots.txt', body: `Sitemap: ${ctx.origin}/sitemap.xml` },
        effortMinutes: 20,
        impact: 4,
        confidence: 1,
      },
      ...statusEvidence,
    );
  });

  await r.check('search.empty-sitemap', () => {
    if (ctx.sitemap.found) {
      return pass({ urls: ctx.sitemap.urls.length }, ev.derived(sitemapRefs[0], 'loc entries in the sitemap', `${ctx.sitemap.url}: ${ctx.sitemap.urls.length} page URLs listed`), ev.line(sitemapRefs[0], /<loc>/i));
    }
    const empty = sitemapArtefacts.find((a) => a.statusCode === 200 && /<(urlset|sitemapindex)/i.test(a.body) && parseSitemapXml(a.body).urls.length === 0);
    if (!empty && sitemapUnreadable) return notMeasured('Every sitemap request failed or was refused, so we cannot say whether a sitemap lists anything.', ...sitemapRefs.slice(0, 3).map((ref) => ev.status(ref)));
    if (!empty) return notApplicable('No sitemap answered, which the "a sitemap can be read" check reports.');
    return failed(
      { urls: 0, url: empty.url },
      {
        severity: 'high',
        title: 'Your sitemap lists no pages',
        evidence: `${empty.url} responded but contained no <loc> URLs.`,
        why: 'An empty sitemap tells crawlers you have nothing to index.',
        fix: ['Check that the sitemap generator is reading the right content source and republish it.'],
        effortMinutes: 20,
        impact: 4,
        confidence: 1,
      },
      ev.status(empty.ref),
      ev.line(empty.ref, /<(urlset|sitemapindex)/i),
    );
  });

  const internal: Array<{ url: string; index: number }> = [];
  for (const t of ctx.home.parsed.tags) {
    if (t.name !== 'a' || !t.attrs.href) continue;
    const abs = resolveUrl(t.attrs.href, ctx.origin);
    if (abs && sameHost(abs, ctx.origin) && !internal.some((l) => l.url === abs)) internal.push({ url: abs, index: t.index });
  }
  await r.check('search.few-internal-links', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    const evidence = [
      ev.derived(ctx.home.artefact, 'distinct same-host anchor hrefs in the homepage HTML', `${internal.length} distinct internal links in the homepage HTML`),
      ...internal.slice(0, 3).map((l) => ev.offset(ctx.home.artefact, l.index)),
    ];
    if (internal.length >= 5) return pass({ internalLinks: internal.length }, ...evidence);
    return failed(
      { internalLinks: internal.length },
      {
        severity: 'medium',
        title: `Your homepage links to only ${internal.length} of your own pages`,
        evidence: `We found ${internal.length} distinct internal links on the homepage.`,
        why: 'Internal links are how ranking and crawler attention move through a site. A homepage that links nowhere leaves your other pages stranded.',
        fix: ['Link your main sections from the homepage and from each page to related pages.'],
        effortMinutes: 30,
        impact: 3,
        confidence: 0.9,
      },
      ...evidence,
    );
  });

  await r.check('search.broken-links', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    if (!ctx.links.length) return notApplicable('The homepage has no internal links to follow.');
    const answered = ctx.links.filter((l) => l.status !== 0);
    const unanswered = ctx.links.filter(l => l.status === 0);
    const gap = unanswered.length
      ? `${unanswered.length} internal link${unanswered.length === 1 ? '' : 's'} did not answer: ${unanswered.map(l => l.url).join(', ')}.`
      : '';
    const broken = answered.filter((l) => l.status >= 400);
    const value = { followed: ctx.links.length, noResponse: ctx.links.length - answered.length, broken: broken.map((b) => ({ url: b.url, status: b.status })) };
    if (!broken.length && gap) return notMeasured(gap, ...unanswered.slice(0, 3).map(l => ev.status(l.artefact)));
    if (!broken.length) return pass(value, ...answered.slice(0, 4).map((l) => ev.status(l.artefact)));
    return failed(
      value,
      {
        severity: 'high',
        title: `${broken.length} internal link${broken.length > 1 ? 's are' : ' is'} broken`,
        evidence: broken.slice(0, 4).map((b) => `${new URL(b.url).pathname} returns ${b.status}`).join('; ') + '.' + (gap ? ' ' + gap : ''),
        why: 'A dead internal link wastes the crawler budget and drops a visitor on an error page. It is the cheapest fix on this list.',
        fix: ['Point each broken link at the live URL, or remove it.', 'Re-run the audit to confirm every link answers 200.'],
        effortMinutes: 20,
        impact: 3,
        confidence: 0.95,
        pages: broken.map((b) => new URL(b.url).pathname),
      },
      ...broken.slice(0, 5).map((l) => ev.status(l.artefact)),
    );
  });

  await r.check('search.weak-open-graph', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    const ogImage = ctx.home.parsed.meta['og:image'];
    const ogTitle = ctx.home.parsed.meta['og:title'];
    const evidence = [
      cite(ctx.home, 'meta', ['property', 'og:title'], 'no og:title meta tag'),
      cite(ctx.home, 'meta', ['property', 'og:image'], 'no og:image meta tag'),
    ];
    if (ogImage && ogTitle) return pass({ ogTitle: true, ogImage: true }, ...evidence);
    return failed(
      { ogTitle: !!ogTitle, ogImage: !!ogImage },
      {
        severity: 'medium',
        title: !ogImage ? 'No social preview image on the homepage' : 'Incomplete social preview tags',
        evidence: !ogImage
          ? 'og:image is missing, so every share on WhatsApp, LinkedIn, Slack or X shows a bare link or a random image.'
          : 'og:title is missing (og:image present).',
        why: 'Shared links are how a small brand gets passed around. A blank card cuts clicks on every share.',
        fix: ['Add og:title, og:description and a 1200x630 og:image to the site layout.', 'Use a real screenshot or product photo, not a logo on white.'],
        code: {
          lang: 'html',
          body: `<meta property="og:title" content="Your page title" />\n<meta property="og:description" content="One line that makes someone click." />\n<meta property="og:image" content="${ctx.origin}/og.png" />\n<meta name="twitter:card" content="summary_large_image" />`,
        },
        effortMinutes: 20,
        impact: 3,
        confidence: 0.95,
      },
      ...evidence,
    );
  });

  await r.check('search.redirect-chain', () => {
    if (ctx.home.status === 0) return notMeasured(homeGap ?? 'The homepage did not answer.', ev.status(ctx.home.artefact));
    const hops = ctx.home.redirects;
    const chain = [...hops, ctx.home.finalUrl];
    const evidence = [ev.derived(ctx.home.artefact, 'redirect hops followed for the homepage', `${hops.length} redirect${hops.length === 1 ? '' : 's'}: ${chain.join(' -> ')}`), ev.status(ctx.home.artefact)];
    if (hops.length <= 1) return pass({ redirects: hops.length, chain }, ...evidence);
    return failed(
      { redirects: hops.length, chain },
      {
        severity: 'medium',
        title: `Your homepage takes ${hops.length} redirects before it loads`,
        evidence: `Chain: ${chain.join(' -> ')}.`,
        why: 'Every hop adds latency before the first byte and leaks a little ranking signal. One redirect is normal, three is a misconfiguration.',
        fix: ['Point the first URL straight at the final one, in a single 301.'],
        effortMinutes: 15,
        impact: 2,
        confidence: 0.9,
      },
      ...evidence,
    );
  });

  await r.check('search.http-served', () => {
    const status = ctx.httpRedirect;
    if (status === 0) return notMeasured(`Our request for http://${ctx.host}/ got no response (${r.store.get(ctx.httpArtefact)?.error ?? 'the connection failed'}), so we cannot say how plain http is handled.`, ev.status(ctx.httpArtefact));
    const evidence = [ev.status(ctx.httpArtefact), status >= 300 && status < 400 ? ev.header(ctx.httpArtefact, 'location') : null];
    if (status >= 400 && status < 600) {
      if (homeGap && status === ctx.home.status && homeChallenged(ctx)) {
        return notMeasured(homeGap, ev.status(ctx.home.artefact), ...evidence);
      }
      return failed({ status }, {
        severity: 'high',
        title: `The plain http URL returns HTTP ${status} instead of redirecting`,
        evidence: `http://${ctx.host}/ returned HTTP ${status} without redirecting or serving the page.`,
        why: 'Visitors and crawlers landing on this URL get an error.',
        fix: ['Redirect the plain http URL to its https equivalent with a 301 or 308.'],
        effortMinutes: 15,
        impact: 4,
        confidence: 0.95,
      }, ...evidence);
    }
    if (status !== 200) return pass({ status }, ...evidence);
    return failed(
      { status },
      {
        severity: 'high',
        title: 'The site answers on plain http:// instead of redirecting',
        evidence: `http://${ctx.host}/ returned HTTP 200 rather than a redirect to https.`,
        why: 'Two copies of every page compete in search, and visitors on the insecure version see a browser warning.',
        fix: ['Force a 301 from http to https at the edge or the web server.'],
        effortMinutes: 15,
        impact: 4,
        confidence: 0.9,
      },
      ...evidence,
    );
  });

  await r.check('search.no-lang', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    const evidence = cite(ctx.home, 'html', undefined, 'no <html> element');
    if (ctx.home.parsed.lang) return pass({ lang: ctx.home.parsed.lang }, evidence);
    return failed(
      { lang: null },
      {
        severity: 'low',
        title: 'The html tag has no lang attribute',
        evidence: '<html> is missing a lang attribute.',
        why: 'Screen readers and translation tools use it to pick pronunciation, and search engines use it for language targeting.',
        fix: ['Set lang on the html element, for example lang="en" or lang="hi".'],
        code: { lang: 'html', body: '<html lang="en">' },
        effortMinutes: 2,
        impact: 1,
        confidence: 1,
      },
      evidence,
    );
  });

  await r.check('search.no-viewport', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    const evidence = cite(ctx.home, 'meta', ['name', 'viewport'], 'no meta viewport tag');
    if (ctx.home.parsed.meta['viewport']) return pass({ viewport: ctx.home.parsed.meta['viewport'] }, evidence);
    return failed(
      { viewport: null },
      {
        severity: 'high',
        title: 'No mobile viewport tag',
        evidence: 'The homepage has no <meta name="viewport">, so phones render the desktop layout zoomed out.',
        why: 'Google indexes the mobile version of your site first, and a zoomed-out page is a bad first impression and a ranking problem.',
        fix: ['Add the standard viewport meta tag to the head.'],
        code: { lang: 'html', body: '<meta name="viewport" content="width=device-width, initial-scale=1" />' },
        effortMinutes: 5,
        impact: 4,
        confidence: 1,
      },
      evidence,
    );
  });
}
