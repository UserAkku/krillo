import type { AuditResult, Finding } from '../engine/types';

export interface LayoutOpts {
  title: string;
  description: string;
  canonical?: string;
  body: string;
  bodyClass?: string;
  jsonLd?: string;
  preload?: string[];
}

const SITE = 'https://krillo.tech';

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

export function layout(o: LayoutOpts): string {
  const preload = (o.preload ?? []).map((p) => `<link rel="preload" as="font" type="font/woff2" href="${p}" crossorigin>`).join('');
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
${o.canonical ? `<link rel="canonical" href="${o.canonical}">` : ''}
<meta name="theme-color" content="#D9562A">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Krillo">
<meta property="og:title" content="${esc(o.title)}">
<meta property="og:description" content="${esc(o.description)}">
<meta property="og:url" content="${o.canonical ?? SITE}">
<meta property="og:image" content="${SITE}/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${esc(o.title)}">
<meta name="twitter:description" content="${esc(o.description)}">
<meta name="twitter:image" content="${SITE}/og.png">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
${preload}
<link rel="stylesheet" href="/styles.css">
${o.jsonLd ? `<script type="application/ld+json">${o.jsonLd}</script>` : ''}
</head>
<body${o.bodyClass ? ` class="${o.bodyClass}"` : ''}>
${o.body}
<script src="/app.js" defer></script>
</body>
</html>`;
}

export function header(active?: string): string {
  return `<header class="site-head"><div class="wrap nav">
  <a class="brand" href="/"><span class="mark">k</span>krillo</a>
  <nav class="nav-links" aria-label="Main">
    <a href="/#checks"${active === 'checks' ? ' aria-current="page"' : ''}>What we check</a>
    <a href="/sample"${active === 'sample' ? ' aria-current="page"' : ''}>Sample report</a>
    <a href="/#monitoring"${active === 'monitoring' ? ' aria-current="page"' : ''}>Monitoring</a>
  </nav>
  <div class="nav-cta">
    <a class="btn ghost sm hide-xs" href="/#monitoring">Join waitlist</a>
    <a class="btn sm" href="/#audit">Run free audit</a>
  </div>
</div></header>`;
}

export function footer(): string {
  return `<footer class="site-foot"><div class="wrap foot">
  <span class="mono">&copy; 2026 Krillo</span>
  <span><a class="mono" href="mailto:hello@krillo.tech">hello@krillo.tech</a> &nbsp;&middot;&nbsp; <a class="mono" href="/privacy">Privacy</a></span>
</div></footer>`;
}

function auditForm(id = 'audit'): string {
  return `<form id="${id}-form" novalidate>
    <label class="lbl action-label" for="${id}-url">Your website</label>
    <div class="action">
      <span class="prefix" aria-hidden="true">https://</span>
      <input id="${id}-url" name="url" type="text" inputmode="url" autocomplete="url" autocapitalize="none" spellcheck="false" placeholder="yourdomain.com" aria-label="Your website address">
      <button class="btn" type="submit">Run the audit</button>
    </div>
  </form>
  <div class="err" id="${id}-err" role="alert"></div>
  <div class="meta"><span>No signup</span><span>~40s scan</span><span>Free</span></div>`;
}

function pillarClass(score: number): string {
  return score >= 75 ? 'good' : score >= 45 ? 'mid' : 'bad';
}

function examplePanel(sample: AuditResult | null): string {
  if (!sample) {
    return `<div class="panel"><div class="panel-head"><div><div class="lbl">Leak score</div><div class="score">--<small>/100</small></div></div>
      <div class="panel-right"><div class="host">waiting for a real audit</div></div></div>
      <p style="margin-top:16px;font-size:13px;opacity:.6">Run an audit above and the result appears here.</p></div>`;
  }
  const top = sample.top.slice(0, 3);
  const fixes = top.map((f, i) => `<div class="fix"><span class="rank">${String(i + 1).padStart(2, '0')}</span>
    <div><b>${esc(f.title)}</b><span class="d">${esc(f.why.split('. ')[0])}.</span></div>
    <span class="tag">${f.effortMinutes} MIN</span></div>`).join('');
  const pillars = sample.pillars.map((p) => `<div class="pillar"><div class="lbl">${p.label}</div>
    <div class="v ${pillarClass(p.score)}">${p.score}</div></div>`).join('');
  return `<div class="panel">
    <div class="panel-head">
      <div><div class="lbl">Leak score</div><div class="score">${sample.score}<small>/100</small></div></div>
      <div class="panel-right"><div class="lbl">A real audit of</div><div class="host">${esc(sample.host)}</div>
        <div class="sub">${sample.facts.pagesCrawled} pages &middot; ${sample.findings.length} findings</div></div>
    </div>
    <div class="ev-grid"><div>${pillars}</div><div class="fixcol">${fixes}</div></div>
    <div class="panel-note">Live example, not a mockup</div>
  </div>`;
}

const CHECKS = [
  {
    n: '01',
    h: 'Can AI cite you?',
    p: 'Whether ChatGPT, Claude, Perplexity and Google\u2019s AI crawlers can reach your pages, and whether the pages are shaped so an answer engine can quote them.',
    items: ['robots rules per AI crawler', 'firewall response to bots', 'Organization schema', 'FAQ and Product schema', 'llms.txt', 'JavaScript-only content'],
  },
  {
    n: '02',
    h: 'Will Google rank you?',
    p: 'A real crawl of up to ten of your pages: the things that quietly remove a page from results, and the links that waste the crawl.',
    items: ['titles and duplicates', 'meta descriptions', 'canonicals', 'H1 structure', 'broken internal links', 'sitemap and robots'],
  },
  {
    n: '03',
    h: 'Will a phone stay?',
    p: 'Measured, not guessed: the exact files your page ships, what blocks the first paint, and what a 4G phone pays for before it sees anything.',
    items: ['total page weight', 'heaviest files', 'render blocking', 'image size and format', 'compression', 'third parties'],
  },
  {
    n: '04',
    h: 'Does it look safe?',
    p: 'The signals that decide whether a stranger enters a card number, plus the misconfigurations that leak your own files.',
    items: ['https enforcement', 'HSTS and CSP', 'exposed .env or .git', 'mixed content', 'contact and privacy', 'a clear next step'],
  },
];

export function pageHome(sample: AuditResult | null): string {
  const cards = CHECKS.map((c) => `<div class="cell"><div class="n">${c.n}</div><h3>${c.h}</h3><p>${c.p}</p>
    <ul>${c.items.map((i) => `<li>${i}</li>`).join('')}</ul></div>`).join('');

  const body = `${header()}
<main>
<section class="wrap hero" id="audit">
  <div class="hero-copy">
    <span class="eyebrow mono"><i class="dot"></i>Site audit for people who don't do SEO</span>
    <h1>Your site is leaking customers. <em>Find where.</em></h1>
    <p class="lede">Three things cost you money: pages AI assistants cannot cite, pages Google will not rank, pages visitors abandon. Krillo measures all three and hands you the fix.</p>
    ${auditForm()}
  </div>
  <div class="evidence">
    <div class="evidence-top">
      <span class="lbl">The report you get</span>
      <span class="lbl evidence-note">${sample ? 'A real audit of ' + esc(sample.host) + ' &middot; ' + sample.facts.pagesCrawled + ' pages' : 'Run one above to see it'}</span>
    </div>
    ${examplePanel(sample)}
  </div>
</section>

<section class="band" id="checks"><div class="wrap">
  <div class="lbl">What we actually measure</div>
  <h2 class="h2" style="margin-top:10px">Four questions decide whether the site earns.</h2>
  <p class="sub">No 200-item checklist. Every check here either costs you money or it is not on the report.</p>
  <div class="grid3 four">${cards}</div>
</div></section>

<section class="band ink wait" id="monitoring"><div class="wrap wait-grid">
  <div>
    <div class="lbl">Weekly monitoring</div>
    <h2 style="margin-top:10px">Know before your traffic does.</h2>
    <p>Krillo re-scans your site every Monday, watches the checks that matter most, and emails you only when something breaks. Free while it is in beta.</p>
    <p class="mono" style="font-size:11.5px;opacity:.45;margin-top:16px;letter-spacing:.08em;text-transform:uppercase">${sample ? sample.findings.length + ' checks ran on the last example audit' : 'Monitoring opens in beta'}</p>
  </div>
  <div>
    <form class="wl-form" id="wl-form" novalidate>
      <label class="field" for="wl-email"><input id="wl-email" name="email" type="email" placeholder="you@company.com" autocomplete="email" aria-label="Email address"></label>
      <label class="field" for="wl-site"><input id="wl-site" name="site" type="text" placeholder="yoursite.com" inputmode="url" autocapitalize="none" aria-label="Site to watch"></label>
      <select id="wl-intent" name="intent" aria-label="What you want watched">
        <option value="monitor">Monitor my site</option>
        <option value="clients">Audit my clients' sites</option>
        <option value="ai">Get cited by AI</option>
      </select>
      <button class="btn on-ink" type="submit" style="flex:1 1 100%">Join the waitlist</button>
    </form>
    <div class="err" id="wl-err" role="alert"></div>
    <div class="wl-ok" id="wl-ok" role="status">
      <div class="big">You are on the list.</div>
      <p>We will email you before the first Monday scan runs, and nothing before that.</p>
      <div class="pos" id="wl-pos"></div>
    </div>
  </div>
</div></section>
</main>
${footer()}`;

  return layout({
    title: 'Krillo — find what your site is leaking',
    description: 'Krillo audits your site for the three things that cost you money: pages AI assistants cannot cite, pages Google will not rank, and pages visitors abandon. Free, 40 seconds, no signup.',
    canonical: SITE + '/',
    body,
    jsonLd: JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': 'Organization',
          name: 'Krillo',
          url: SITE,
          logo: SITE + '/og.png',
          description: 'Website audits that rank every problem by what it costs you, including whether AI answer engines can read and cite your site.',
          email: 'hello@krillo.tech',
        },
        {
          '@type': 'WebSite',
          name: 'Krillo',
          url: SITE,
        },
        {
          '@type': 'SoftwareApplication',
          name: 'Krillo',
          applicationCategory: 'BusinessApplication',
          operatingSystem: 'Web',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          description: 'Site-wide audit covering AI visibility, search, speed and trust, with prioritised fixes.',
        },
        {
          '@type': 'FAQPage',
          mainEntity: [
            { '@type': 'Question', name: 'What does Krillo check?', acceptedAnswer: { '@type': 'Answer', text: 'Krillo crawls up to ten pages and checks AI crawler access, structured data, titles and canonicals, page weight and blocking assets, and the security and trust signals that decide whether a visitor buys.' } },
            { '@type': 'Question', name: 'Does Krillo cost anything?', acceptedAnswer: { '@type': 'Answer', text: 'No. The audit is free and needs no account. Weekly monitoring is free while it is in beta.' } },
            { '@type': 'Question', name: 'How long does an audit take?', acceptedAnswer: { '@type': 'Answer', text: 'About 40 seconds for a site of up to ten pages.' } },
          ],
        },
      ],
    }),
    preload: ['/fonts/clash-600.woff2', '/fonts/switzer-400.woff2'],
  });
}

export function pageReportShell(opts: { id?: string; host?: string }): string {
  const body = `${header()}
<main>
<div class="report-head"><div class="wrap">
  <div class="rep-top">
    <div>
      <div class="lbl">Krillo report</div>
      <h1 class="rep-host" id="rep-host">${opts.host ? esc(opts.host) : 'Auditing...'}</h1>
      <div class="rep-meta" id="rep-meta"><span>starting</span></div>
    </div>
    <div class="no-print" style="display:flex;gap:8px;flex-wrap:wrap">
      <button class="btn sm on-ink" id="btn-print" type="button">Save as PDF</button>
      <a class="btn sm" href="/#audit">Audit another site</a>
    </div>
  </div>
  <div class="rep-body" id="rep-body">
    <div class="prog-wrap">
      <div class="bar"><i id="prog-bar"></i></div>
      <div class="steps" id="prog-steps">
        <div class="step active"><span class="mk"></span>Fetching your homepage</div>
      </div>
    </div>
  </div>
</div></div>
<div id="report"></div>
</main>
${footer()}
<script id="report-seed" type="application/json">${JSON.stringify({ id: opts.id ?? null, host: opts.host ?? null })}</script>`;
  return layout({
    title: opts.host ? `Audit report for ${opts.host} — Krillo` : 'Audit report — Krillo',
    description: 'A Krillo audit: what is leaking, what it costs, and the fixes ranked by impact.',
    canonical: SITE + '/r',
    body,
    preload: ['/fonts/clash-600.woff2', '/fonts/switzer-400.woff2'],
  });
}

export function pagePrivacy(): string {
  const body = `${header()}<main><section class="band"><div class="wrap" style="max-width:760px">
  <div class="lbl">Privacy</div>
  <h2 class="h2" style="margin-top:10px">What Krillo stores</h2>
  <p class="sub">An audit needs no account and sets no advertising cookies. We keep the address you submitted, the findings we produced from it, and the time, so a report link keeps working for six hours.</p>
  <p class="sub">If you join the waitlist we store the email address you typed, the site you named and what you asked us to watch. Nothing else. Ask us to delete it at <a href="mailto:hello@krillo.tech" style="text-decoration:underline">hello@krillo.tech</a> and it goes.</p>
  <p class="sub">We do not sell data, we do not run third-party trackers, and we do not put a pixel in the report you share.</p>
</div></section></main>${footer()}`;
  return layout({ title: 'Privacy — Krillo', description: 'What Krillo stores when you run an audit or join the waitlist.', canonical: SITE + '/privacy', body });
}

export function page404(): string {
  const body = `${header()}<main><section class="band"><div class="wrap center" style="padding-block:40px">
  <div class="lbl">404</div>
  <h2 class="h2" style="margin:12px auto 0">That page is not here.</h2>
  <p class="sub" style="margin:12px auto 0">The report link may have expired. Audits stay live for six hours.</p>
  <p style="margin-top:22px"><a class="btn" href="/">Run a new audit</a></p>
</div></section></main>${footer()}`;
  return layout({ title: 'Not found — Krillo', description: 'That page does not exist.', body });
}
