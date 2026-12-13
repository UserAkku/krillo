import type { Ctx } from '../context';
import { AI_AGENTS, isAllowed } from '../files';
import { decodeEntities, jsonLdNodes, jsonLdTypes, parseJsonLd } from '../html';
import { failed, notApplicable, notMeasured, pass, type EvidenceRef, type Recorder } from '../record';
import { robotsUnreadable, fileUnreadable, homeUnreadable, readablePages } from './gates';

const AI_BOT_WHY: Record<string, string> = {
  GPTBot: 'ChatGPT uses GPTBot to read the web. If it cannot read your pages, your business cannot be quoted when someone asks ChatGPT about what you sell.',
  'OAI-SearchBot': 'OAI-SearchBot is what ChatGPT Search uses to find and cite pages. Blocking it keeps you out of ChatGPT search results.',
  ClaudeBot: 'Claude reads sites with ClaudeBot. Blocking it means Claude answers about your category cannot come from your pages.',
  PerplexityBot: 'Perplexity cites the pages it can read. Blocking PerplexityBot removes you from those citations and their links.',
};

const CORE_BOTS = ['GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot'];
const ORG_TYPES = ['Organization', 'LocalBusiness', 'Corporation', 'Store', 'OnlineStore', 'ProfessionalService'];
const CONTENT_TYPES = ['FAQPage', 'Article', 'BlogPosting', 'Product', 'HowTo', 'Recipe', 'Service', 'Offer'];

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** The robots.txt lines that decide an agent's access: its own group if it has one, otherwise the wildcard. */
function robotsLinesFor(r: Recorder, ref: string, agent: string): Array<EvidenceRef | null> {
  const own = r.ev.line(ref, new RegExp(`^[ \\t]*user-agent:[ \\t]*${escapeRe(agent)}[ \\t]*$`, 'im'));
  if (own) return [own];
  return [r.ev.line(ref, /^[ \t]*user-agent:[ \t]*\*[ \t]*$/im), r.ev.line(ref, /^[ \t]*disallow:[ \t]*\/[ \t]*$/im)];
}

export async function aiChecks(ctx: Ctx, r: Recorder): Promise<void> {
  const { ev } = r;
  const robots = ctx.robots;
  const groups = robots.groups;
  const homePath = '/';
  const homeGap = homeUnreadable(ctx);
  const pages = readablePages(ctx);
  const robotsGap = robotsUnreadable(ctx);

  const allBlocked = robots.found && !isAllowed(groups, '*', homePath) && !isAllowed(groups, 'Googlebot', homePath);

  await r.check('ai.robots-blocks-all', () => {
    if (robotsGap) return notMeasured(robotsGap, ev.status(robots.artefact));
    if (!robots.found) return pass({ robotsFound: false }, ev.status(robots.artefact));
    if (!allBlocked) return pass({ robotsFound: true, blocksAll: false }, ev.status(robots.artefact), ev.line(robots.artefact, /^[ \t]*user-agent:[ \t]*\*[ \t]*$/im));
    return failed(
      { robotsFound: true, blocksAll: true },
      {
        severity: 'critical',
        title: 'robots.txt blocks every crawler from your whole site',
        evidence: 'Your robots.txt answers with "Disallow: /" for all user agents, so no search engine and no AI crawler may read any page.',
        why: 'A blanket disallow removes you from Google and from every AI answer engine at once. Nothing else on this report matters until this is lifted.',
        fix: [
          'Open robots.txt at the root of the site.',
          'Remove the "Disallow: /" line for the wildcard user agent, or scope it to a private path such as /admin/.',
          'Re-check that robots.txt still lists your sitemap.',
        ],
        code: { lang: 'txt', file: '/robots.txt', body: 'User-agent: *\nDisallow: /admin/\nDisallow: /cart/\n\nSitemap: ' + ctx.origin + '/sitemap.xml' },
        effortMinutes: 5,
        impact: 5,
        confidence: 1,
        docs: 'https://developers.google.com/search/docs/crawling-indexing/robots/intro',
      },
      ev.line(robots.artefact, /^[ \t]*user-agent:[ \t]*\*[ \t]*$/im),
      ev.line(robots.artefact, /^[ \t]*disallow:[ \t]*\/[ \t]*$/im),
    );
  });

  await r.check('ai.robots-blocks-ai-bots', () => {
    if (robotsGap) return notMeasured(robotsGap, ev.status(robots.artefact));
    if (!robots.found) return pass({ robotsFound: false, blocked: [] }, ev.status(robots.artefact));
    const blocked = AI_AGENTS.map((a) => a.id as string).filter((id) => !isAllowed(groups, id, homePath));
    const core = blocked.filter((b) => CORE_BOTS.includes(b));
    if (!core.length) {
      return pass({ robotsFound: true, blocked }, ev.status(robots.artefact), ...CORE_BOTS.slice(0, 2).flatMap((b) => robotsLinesFor(r, robots.artefact, b)));
    }
    return failed(
      { robotsFound: true, blocked, coreBlocked: core },
      {
        severity: core.length >= 2 ? 'critical' : 'high',
        title: `${core.length === 1 ? 'An AI crawler is' : core.length + ' AI crawlers are'} shut out by robots.txt`,
        evidence: `robots.txt disallows ${core.join(', ')}. AI answer engines honour these rules, so they will not read the pages they are blocked from.`,
        why: `${AI_BOT_WHY[core[0]] ?? ''} People increasingly ask an assistant before they search, and a site that cannot be read cannot be recommended.`,
        fix: [
          'Add an explicit allow block for the AI crawlers you want citations from.',
          'Keep the wildcard rules for everything else.',
          'Verify with the crawler documentation for each bot, then re-run this audit.',
        ],
        code: {
          lang: 'txt',
          file: '/robots.txt',
          body: 'User-agent: GPTBot\nAllow: /\n\nUser-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: ClaudeBot\nAllow: /\n\nUser-agent: PerplexityBot\nAllow: /\n',
        },
        effortMinutes: 5,
        impact: 5,
        confidence: 1,
        docs: 'https://platform.openai.com/docs/gptbot',
      },
      ...core.flatMap((b) => robotsLinesFor(r, robots.artefact, b)),
    );
  });

  await r.check('ai.firewall-blocks-ai', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    const probeEvidence = [ev.status(ctx.home.artefact), ...ctx.aiProbes.map((p) => ev.status(p.artefact))];
    const unanswered = ctx.aiProbes.filter((p) => p.status === 0);
    const gap = unanswered.length ? `No response for ${unanswered.map(p => p.agent).join(', ')}.` : '';
    const refused = ctx.aiProbes.filter(p => p.status !== 0 && p.status !== 200);
    const thin = ctx.aiProbes.filter(p => p.status === 200 && p.bytes <= ctx.home.htmlBytes * 0.25);
    const value = { browserBytes: ctx.home.htmlBytes, probes: ctx.aiProbes.map((p) => ({ agent: p.agent, status: p.status, bytes: p.bytes })) };
    if (!refused.length && !thin.length) {
      return gap ? notMeasured(gap, ...probeEvidence) : pass(value, ...probeEvidence);
    }
    const evidence = [
      ...refused.map(p => `${p.agent} received HTTP ${p.status}.`),
      ...thin.map(p => `${p.agent} received HTTP 200 with ${p.bytes} bytes. A browser received ${ctx.home.htmlBytes} bytes.`),
      gap,
    ].join(' ').trim();
    if (!refused.length) {
      return failed(value, {
        severity: 'medium',
        title: 'AI crawlers are served a much smaller page than a browser',
        evidence,
        why: 'The smaller response may omit content that a browser receives. Size alone cannot tell us what is missing.',
        fix: ['Compare the HTML returned for each user agent and check that the main content is present.'],
        effortMinutes: 15,
        impact: 3,
        confidence: 0.95,
      }, ...probeEvidence);
    }
    return failed(
      value,
      {
        severity: 'critical',
        title: 'AI crawler requests may be refused or challenged',
        evidence,
        why: 'The crawler did not receive HTTP 200. The status alone cannot identify the cause.',
        fix: [
          'Check the response and server logs for each affected user agent.',
          'Review redirects and bot protection settings before changing access rules.',
          'Re-run the audit to confirm each bot now gets a 200 with the full page.',
        ],
        effortMinutes: 15,
        impact: 5,
        confidence: 0.95,
        docs: 'https://developers.cloudflare.com/bots/',
      },
      ...probeEvidence,
    );
  });

  await r.check('ai.content-not-in-html', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    const scripts = ctx.home.parsed.tags.filter((t) => t.name === 'script').length;
    const words = ctx.home.words;
    const evidence = [
      ev.derived(ctx.home.artefact, 'visible words in the served HTML, scripts and styles removed', `${words} words of visible text in ${ctx.home.htmlBytes} bytes of HTML, with ${scripts} script tags`),
      ev.line(ctx.home.artefact, /<body[\s>]/i),
    ];
    if (words >= 300) return pass({ words, scripts }, ...evidence);
    return failed(
      { words, scripts },
      {
        severity: 'critical',
        title: `Your homepage ships ${words} words of readable text`,
        evidence: `The HTML we received contains ${words} words of visible text and ${scripts} script tags. The content appears to be drawn by JavaScript after load.`,
        why: 'AI crawlers read the HTML they are served, and most do not run your JavaScript. A page that renders in the browser but arrives empty is invisible to them, and to most link previews.',
        fix: [
          'Render the main copy on the server so it is present in the first HTML response.',
          'In Next.js use server components or getStaticProps/getServerSideProps for the text; in any SPA, pre-render the marketing pages.',
          'Check with curl: the HTML should already contain your headline and paragraphs.',
        ],
        code: { lang: 'bash', body: `curl -s ${ctx.origin}/ | grep -c "your headline text"` },
        effortMinutes: 120,
        impact: 5,
        confidence: 0.8,
        docs: 'https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics',
      },
      ...evidence,
    );
  });

  const allTypes = new Set<string>();
  const nodes: any[] = [];
  const typesByPage = pages.map((p) => {
    const parsed = parseJsonLd(p.parsed.jsonld);
    const types = jsonLdTypes(parsed);
    types.forEach((t) => allTypes.add(t));
    nodes.push(...jsonLdNodes(parsed));
    return { page: p, types, total: parsed.total, failed: parsed.failed };
  });
  const invalid = typesByPage.filter(p => p.failed);
  const schemaGap = (what: string) => {
    const count = invalid.reduce((sum, p) => sum + p.failed, 0);
    const paths = invalid.map(p => p.page.path).join(', ');
    return notMeasured(
      `${count} JSON-LD ${count === 1 ? 'block' : 'blocks'} on ${invalid.length} ${invalid.length === 1 ? 'page' : 'pages'} ${count === 1 ? 'is' : 'are'} not valid JSON, so we cannot tell whether ${what} is present. Pages: ${paths}.`,
      ...invalid.map(({ page, total, failed }) => ev.derived(page.artefact, 'JSON-LD parsing', `${page.path}: ${failed} of ${total} failed to parse`)),
    );
  };
  const typeLine = (types: string[]) => {
    const re = new RegExp(`"@type"\\s*:\\s*(\\[[^\\]]*)?"(${types.map(escapeRe).join('|')})"`);
    for (const { page, types: found } of typesByPage) {
      if (found.some((t) => types.includes(t))) {
        const hit = ev.line(page.artefact, re);
        if (hit) return hit;
      }
    }
    return null;
  };
  const noneFound = (what: string) =>
    typesByPage.slice(0, 5).map(({ page, types }) =>
      ev.derived(page.artefact, `JSON-LD blocks parsed from ${page.path}`, `${page.path}: ${page.parsed.jsonld.length} JSON-LD block${page.parsed.jsonld.length === 1 ? '' : 's'}, types ${types.join(', ') || 'none'}; no ${what}`),
    );

  const hasOrg = ORG_TYPES.some((t) => allTypes.has(t));
  await r.check('ai.no-organization-schema', () => {
    if (!pages.length) return notMeasured(homeGap ?? 'No page could be read.', ev.status(ctx.home.artefact));
    if (hasOrg) return pass({ types: [...allTypes] }, typeLine(ORG_TYPES));
    if (invalid.length) return schemaGap('Organization or LocalBusiness markup');
    return failed(
      { types: [...allTypes] },
      {
        severity: 'high',
        title: 'No Organization schema, so machines have no facts about your business',
        evidence: `None of the ${pages.length} pages crawled carries Organization or LocalBusiness structured data (JSON-LD types found: ${[...allTypes].slice(0, 6).join(', ') || 'none'}).`,
        why: 'Search engines and AI assistants use Organization schema to confirm who you are, what you are called and where you are. Without it they guess, and often attribute your content to a competitor or a directory.',
        fix: [
          'Add one JSON-LD block to the site layout so it appears on every page.',
          'Fill name, url, logo, description, sameAs (your social and profile links) and address if you serve customers locally.',
          'Validate with the Rich Results test.',
        ],
        code: {
          lang: 'html',
          file: '<head> of your layout',
          body: `<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Organization",
  "name": "Your Business Name",
  "url": "${ctx.origin}",
  "logo": "${ctx.origin}/logo.png",
  "description": "One sentence on what you sell and to whom.",
  "sameAs": [
    "https://www.linkedin.com/company/your-handle",
    "https://x.com/your-handle"
  ]
}
</script>`,
        },
        effortMinutes: 20,
        impact: 4,
        confidence: 0.9,
        docs: 'https://schema.org/Organization',
      },
      ...noneFound('Organization or LocalBusiness node'),
    );
  });

  await r.check('ai.schema-no-sameas', () => {
    if (!pages.length) return notMeasured(homeGap ?? 'No page could be read.', ev.status(ctx.home.artefact));
    if (!hasOrg && invalid.length) return schemaGap('Organization or LocalBusiness markup');
    if (!hasOrg) return notApplicable('No Organization structured data was found, so there is no sameAs property to check.');
    const org = nodes.find((n) => {
      const t = n?.['@type'];
      const list = Array.isArray(t) ? t : [t];
      return list.some((x) => typeof x === 'string' && /Organization|LocalBusiness|Store|Corporation|ProfessionalService/.test(x));
    });
    const sameAs = org?.sameAs;
    const count = Array.isArray(sameAs) ? sameAs.length : sameAs ? 1 : 0;
    const sameAsLine = typesByPage.map(({ page }) => ev.line(page.artefact, /"sameAs"/)).find(Boolean) ?? null;
    if (count > 0) return pass({ sameAs: count }, sameAsLine ?? typeLine(ORG_TYPES));
    return failed(
      { sameAs: 0 },
      {
        severity: 'medium',
        title: 'Your Organization schema has no sameAs links',
        evidence: 'Organization schema is present but lists no sameAs profiles, which is how machines tie your site to your other accounts.',
        why: 'sameAs is the cheapest way to stop a search engine treating your brand and your social profiles as unrelated entities.',
        fix: ['Add a sameAs array with your LinkedIn, X, Instagram, GitHub or Crunchbase URLs to the Organization block.'],
        code: { lang: 'json', body: `"sameAs": [\n  "https://www.linkedin.com/company/your-handle",\n  "https://x.com/your-handle"\n]` },
        effortMinutes: 5,
        impact: 3,
        confidence: 0.9,
      },
      typeLine(ORG_TYPES),
    );
  });

  await r.check('ai.no-content-schema', () => {
    if (!pages.length) return notMeasured(homeGap ?? 'No page could be read.', ev.status(ctx.home.artefact));
    const found = CONTENT_TYPES.filter((t) => allTypes.has(t));
    if (found.length) return pass({ types: found }, typeLine(CONTENT_TYPES));
    if (invalid.length) return schemaGap('page-level content markup');
    return failed(
      { types: [] },
      {
        severity: 'medium',
        title: 'No page-level schema: nothing marks your pages as answers, products or articles',
        evidence: `Across ${pages.length} pages, none carries FAQPage, Article, Product or HowTo markup.`,
        why: 'Answer engines lift the passage that is clearly marked as the answer. FAQ and Article markup is the difference between being quoted with a link and being ignored.',
        fix: [
          'Add FAQPage markup to any page that answers questions, and Product or Offer markup to every product page.',
          'Keep the marked-up text identical to the visible text.',
        ],
        code: {
          lang: 'html',
          body: `<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [{
    "@type": "Question",
    "name": "How long does delivery take?",
    "acceptedAnswer": { "@type": "Answer", "text": "Two to four working days across India." }
  }]
}
</script>`,
        },
        effortMinutes: 30,
        impact: 4,
        confidence: 0.85,
        docs: 'https://developers.google.com/search/docs/appearance/structured-data/faqpage',
      },
      ...noneFound('FAQPage, Article, Product or HowTo node'),
    );
  });

  await r.check('ai.thin-content', () => {
    if (!pages.length) return notMeasured(homeGap ?? 'No page could be read.', ev.status(ctx.home.artefact));
    if (!homeGap && ctx.home.words < 300) {
      return notApplicable('The homepage itself ships under 300 words, which the "homepage text is in the HTML" check already reports.');
    }
    const avgWords = Math.round(pages.reduce((s, p) => s + p.words, 0) / pages.length);
    const evidence = pages.slice(0, 5).map((p) => ev.derived(p.artefact, `visible words in ${p.path}`, `${p.path}: ${p.words} words of visible text`));
    const value = { averageWords: avgWords, pages: pages.length };
    if (avgWords >= 300) return pass(value, ...evidence);
    return failed(
      value,
      {
        severity: 'medium',
        title: `Pages average ${avgWords} words, so there is little for an engine to quote`,
        evidence: `Across ${pages.length} crawled pages the average is ${avgWords} words of visible text.`,
        why: 'AI answers quote a sentence or two that answers the question outright. Thin pages give an engine nothing to lift, so the answer comes from a competitor with a fuller page.',
        fix: ['Give each important page a direct answer in the first 100 words.', 'Add the specifics people ask about: prices, delivery, sizes, timelines, locations.'],
        effortMinutes: 60,
        impact: 3,
        confidence: 0.75,
      },
      ...evidence,
    );
  });

  await r.check('ai.no-llms-txt', () => {
    const gap = fileUnreadable(`${ctx.origin}/llms.txt`, ctx.llms.status, r.store.get(ctx.llms.artefact)?.error);
    if (gap) return notMeasured(gap, ev.status(ctx.llms.artefact));
    if (ctx.llms.found) return pass({ found: true, bytes: ctx.llms.bytes }, ev.status(ctx.llms.artefact), ev.line(ctx.llms.artefact, /\S/));
    return failed(
      { found: false, status: ctx.llms.status },
      {
        severity: 'low',
        title: 'No llms.txt',
        evidence: `A request to ${ctx.origin}/llms.txt returns HTTP ${ctx.llms.status}${ctx.llms.status === 200 ? ' but not a plain-text file' : ''}.`,
        why: 'llms.txt is an emerging convention that gives AI tools a short map of your site and what matters. It is cheap to add and harmless if a crawler ignores it.',
        fix: ['Publish a plain-text llms.txt at the site root that links your key pages with one line each.'],
        code: {
          lang: 'txt',
          file: '/llms.txt',
          body: `# Your Business\n\n> One sentence on what you do.\n\n## Main pages\n- [Products](${ctx.origin}/products): What we sell and prices\n- [About](${ctx.origin}/about): Who we are\n- [Contact](${ctx.origin}/contact): How to reach us\n`,
        },
        effortMinutes: 15,
        impact: 2,
        confidence: 0.6,
        docs: 'https://llmstxt.org/',
      },
      ev.status(ctx.llms.artefact),
    );
  });

  await r.check('ai.noindex-pages', () => {
    if (!pages.length) return notMeasured(homeGap ?? 'No page could be read.', ev.status(ctx.home.artefact));
    const noindex = pages.filter((p) => /noindex/i.test(p.parsed.meta['robots'] || ''));
    const cite = (p: (typeof pages)[number]) => {
      const tag = p.parsed.tags.find((t) =>
        t.name === 'meta' && (t.attrs.name || t.attrs.property || t.attrs.itemprop || '').toLowerCase() === 'robots' &&
        (!noindex.length || /noindex/i.test(decodeEntities(t.attrs.content || ''))));
      return tag ? ev.offset(p.artefact, tag.index) : ev.derived(p.artefact, `robots meta tag in ${p.path}`, `${p.path}: no robots meta tag`);
    };
    if (!noindex.length) return pass({ noindex: [] , pages: pages.length }, ...pages.slice(0, 5).map(cite));
    return failed(
      { noindex: noindex.map((p) => p.path), pages: pages.length },
      {
        severity: 'high',
        title: `${noindex.length} of ${pages.length} pages tell every crawler to stay out`,
        evidence: `These pages carry a robots meta tag with noindex: ${noindex.slice(0, 4).map((p) => p.path).join(', ')}.`,
        why: 'noindex removes a page from Google and from AI answers. It is often left behind from a staging deploy.',
        fix: ['Remove the noindex meta tag from pages that should be found, and keep it only on thank-you and account pages.'],
        effortMinutes: 10,
        impact: 4,
        confidence: 0.95,
        pages: noindex.map((p) => p.path),
      },
      ...noindex.slice(0, 5).map(cite),
    );
  });
}
