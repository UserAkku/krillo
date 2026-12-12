import type { Ctx } from '../context';
import type { Finding } from '../types';
import { AI_AGENTS, isAllowed } from '../files';
import { jsonLdNodes, jsonLdTypes } from '../html';

const AI_BOT_WHY: Record<string, string> = {
  GPTBot: 'ChatGPT uses GPTBot to read the web. If it cannot read your pages, your business cannot be quoted when someone asks ChatGPT about what you sell.',
  'OAI-SearchBot': 'OAI-SearchBot is what ChatGPT Search uses to find and cite pages. Blocking it keeps you out of ChatGPT search results.',
  ClaudeBot: 'Claude reads sites with ClaudeBot. Blocking it means Claude answers about your category cannot come from your pages.',
  PerplexityBot: 'Perplexity cites the pages it can read. Blocking PerplexityBot removes you from those citations and their links.',
  'Google-Extended': 'Google-Extended controls whether Google uses your content for Gemini and AI features. Blocking it keeps you out of AI answers built on Google.',
  CCBot: 'Common Crawl feeds many open AI models and research datasets. Blocking CCBot keeps your content out of that training and retrieval data.',
  'Applebot-Extended': 'Applebot-Extended controls whether Apple uses your content for Apple Intelligence answers.',
};

export function aiChecks(ctx: Ctx): Finding[] {
  const out: Finding[] = [];
  const groups = ctx.robots.groups;
  const homePath = '/';

  const allBlocked = ctx.robots.found && !isAllowed(groups, '*', homePath) && !isAllowed(groups, 'Googlebot', homePath);
  if (allBlocked) {
    out.push({
      id: 'ai.robots-blocks-all',
      pillar: 'ai',
      severity: 'critical',
      title: 'robots.txt blocks every crawler from your whole site',
      evidence: `Your robots.txt answers with "Disallow: /" for all user agents, so no search engine and no AI crawler may read any page.`,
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
    });
  }

  const blockedBots: string[] = [];
  for (const agent of AI_AGENTS) {
    if (!ctx.robots.found) break;
    if (!isAllowed(groups, agent.id, homePath)) blockedBots.push(agent.id);
  }
  const coreBlocked = blockedBots.filter((b) => ['GPTBot', 'OAI-SearchBot', 'ClaudeBot', 'PerplexityBot'].includes(b));
  if (coreBlocked.length) {
    const labels = coreBlocked.map((b) => AI_BOT_WHY[b] ? `${b}` : b).join(', ');
    out.push({
      id: 'ai.robots-blocks-ai-bots',
      pillar: 'ai',
      severity: coreBlocked.length >= 2 ? 'critical' : 'high',
      title: `${coreBlocked.length === 1 ? 'An AI crawler is' : coreBlocked.length + ' AI crawlers are'} shut out by robots.txt`,
      evidence: `robots.txt disallows ${labels}. AI answer engines honour these rules, so they will not read the pages they are blocked from.`,
      why: `${AI_BOT_WHY[coreBlocked[0]] ?? ''} People increasingly ask an assistant before they search, and a site that cannot be read cannot be recommended.`,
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
    });
  }

  const challenged = ctx.aiProbes.filter((p) => !p.ok);
  if (challenged.length && !allBlocked) {
    const detail = challenged.map((p) => `${p.agent}: HTTP ${p.status}, ${p.bytes} bytes vs ${ctx.home.htmlBytes} for a browser`).join('; ');
    out.push({
      id: 'ai.firewall-blocks-ai',
      pillar: 'ai',
      severity: 'critical',
      title: 'Your firewall answers AI crawlers with an error or a challenge',
      evidence: `Requesting your homepage as those bots returns ${detail}. robots.txt allows them, so the block is happening in the CDN or bot protection layer, not in robots.txt.`,
      why: 'A WAF rule or bot-fight setting can quietly cancel every AI citation you would otherwise get, and nothing in your analytics will show it as an error.',
      fix: [
        'Open the bot protection settings of your CDN or host (Cloudflare: Security > Bots, or a WAF rule matching user agent).',
        'Allow verified AI crawlers by user agent: GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot.',
        'If you use a managed bot challenge, add those user agents to the skip list.',
        'Re-run the audit to confirm each bot now gets a 200 with the full page.',
      ],
      effortMinutes: 15,
      impact: 5,
      confidence: 0.95,
      docs: 'https://developers.cloudflare.com/bots/',
    });
  }

  if (ctx.home.words < 300 && ctx.home.ok) {
    out.push({
      id: 'ai.content-not-in-html',
      pillar: 'ai',
      severity: 'critical',
      title: `Your homepage ships ${ctx.home.words} words of readable text`,
      evidence: `The HTML we received contains ${ctx.home.words} words of visible text and ${ctx.home.parsed.tags.filter((t) => t.name === 'script').length} script tags. The content appears to be drawn by JavaScript after load.`,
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
    });
  }

  const allTypes = new Set<string>();
  const nodes: any[] = [];
  for (const p of ctx.pages) {
    const types = jsonLdTypes(p.parsed.jsonld);
    types.forEach((t) => allTypes.add(t));
    nodes.push(...jsonLdNodes(p.parsed.jsonld));
  }
  const hasOrg = ['Organization', 'LocalBusiness', 'Corporation', 'Store', 'OnlineStore', 'ProfessionalService'].some((t) => allTypes.has(t));
  if (!hasOrg) {
    out.push({
      id: 'ai.no-organization-schema',
      pillar: 'ai',
      severity: 'high',
      title: 'No Organization schema, so machines have no facts about your business',
      evidence: `None of the ${ctx.pages.length} pages crawled carries Organization or LocalBusiness structured data (JSON-LD types found: ${[...allTypes].slice(0, 6).join(', ') || 'none'}).`,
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
    });
  } else {
    const org = nodes.find((n) => typeof n?.['@type'] === 'string' && /Organization|LocalBusiness|Store/.test(n['@type']));
    const sameAs = org?.sameAs;
    if (!sameAs || (Array.isArray(sameAs) ? sameAs.length === 0 : !sameAs)) {
      out.push({
        id: 'ai.schema-no-sameas',
        pillar: 'ai',
        severity: 'medium',
        title: 'Your Organization schema has no sameAs links',
        evidence: 'Organization schema is present but lists no sameAs profiles, which is how machines tie your site to your other accounts.',
        why: 'sameAs is the cheapest way to stop a search engine treating your brand and your social profiles as unrelated entities.',
        fix: ['Add a sameAs array with your LinkedIn, X, Instagram, GitHub or Crunchbase URLs to the Organization block.'],
        code: { lang: 'json', body: `"sameAs": [\n  "https://www.linkedin.com/company/your-handle",\n  "https://x.com/your-handle"\n]` },
        effortMinutes: 5,
        impact: 3,
        confidence: 0.9,
      });
    }
  }

  const contentTypes = ['FAQPage', 'Article', 'BlogPosting', 'Product', 'HowTo', 'Recipe', 'Service', 'Offer'];
  const hasContentSchema = contentTypes.some((t) => allTypes.has(t));
  if (!hasContentSchema) {
    out.push({
      id: 'ai.no-content-schema',
      pillar: 'ai',
      severity: 'medium',
      title: 'No page-level schema: nothing marks your pages as answers, products or articles',
      evidence: `Across ${ctx.pages.length} pages, none carries FAQPage, Article, Product or HowTo markup.`,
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
    });
  }

  const avgWords = ctx.pages.length ? Math.round(ctx.pages.reduce((s, p) => s + p.words, 0) / ctx.pages.length) : 0;
  if (avgWords < 300 && ctx.pages.length > 0 && !(ctx.home.words < 300)) {
    out.push({
      id: 'ai.thin-content',
      pillar: 'ai',
      severity: 'medium',
      title: `Pages average ${avgWords} words, so there is little for an engine to quote`,
      evidence: `Across ${ctx.pages.length} crawled pages the average is ${avgWords} words of visible text.`,
      why: 'AI answers quote a sentence or two that answers the question outright. Thin pages give an engine nothing to lift, so the answer comes from a competitor with a fuller page.',
      fix: [
        'Give each important page a direct answer in the first 100 words.',
        'Add the specifics people ask about: prices, delivery, sizes, timelines, locations.',
      ],
      effortMinutes: 60,
      impact: 3,
      confidence: 0.75,
    });
  }

  if (!ctx.llms.found) {
    out.push({
      id: 'ai.no-llms-txt',
      pillar: 'ai',
      severity: 'low',
      title: 'No llms.txt',
      evidence: `A request to ${ctx.origin}/llms.txt returns HTTP ${ctx.llms.status}.`,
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
    });
  }

  const noindexPages = ctx.pages.filter((p) => /noindex/i.test(p.parsed.meta['robots'] || ''));
  if (noindexPages.length) {
    out.push({
      id: 'ai.noindex-pages',
      pillar: 'ai',
      severity: 'high',
      title: `${noindexPages.length} of ${ctx.pages.length} pages tell every crawler to stay out`,
      evidence: `These pages carry a robots meta tag with noindex: ${noindexPages.slice(0, 4).map((p) => p.path).join(', ')}.`,
      why: 'noindex removes a page from Google and from AI answers. It is often left behind from a staging deploy.',
      fix: ['Remove the noindex meta tag from pages that should be found, and keep it only on thank-you and account pages.'],
      effortMinutes: 10,
      impact: 4,
      confidence: 0.95,
      pages: noindexPages.map((p) => p.path),
    });
  }

  return out;
}
