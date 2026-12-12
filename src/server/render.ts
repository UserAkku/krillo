import type { AuditResult, Finding } from '../engine/types';

export interface LayoutOpts {
  title: string;
  description: string;
  canonical?: string;
  body: string;
  bodyClass?: string;
  jsonLd?: string;
  preload?: string[];
  robots?: string;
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
<meta name="theme-color" content="#E7F664">
${o.robots ? `<meta name="robots" content="${esc(o.robots)}">` : '<meta name="robots" content="index,follow,max-image-preview:large">'}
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

export function sticker(): string {
  const letters = ['K', 'R', 'I', 'L', 'L', 'O'];
  return `<span class="sticker" aria-hidden="true">${letters.map((l) => `<span>${l}</span>`).join('')}</span>`;
}

export function header(active?: string): string {
  return `<header class="site-head"><div class="wrap"><div class="nav">
  <a class="brand" href="/" aria-label="Krillo home">${sticker()}</a>
  <nav class="nav-links" aria-label="Main">
    <a href="/#checks"${active === 'checks' ? ' aria-current="page"' : ''}>What we check</a>
    <a href="/sample"${active === 'sample' ? ' aria-current="page"' : ''}>Sample report</a>
    <a href="/#monitoring">Monitoring</a>
    <a href="/#faq">FAQ</a>
  </nav>
  <div class="nav-cta">
    <a class="signin" href="/sample">Sample report</a>
    <a class="btn sm" href="/#audit">Run free audit</a>
  </div>
</div></div></header>`;
}

export function footer(): string {
  return `<footer class="site-foot"><div class="wrap">
  <div class="foot">
    <div class="foot-col">
      <a class="brand" href="/" aria-label="Krillo home">${sticker()}</a>
      <p class="foot-brand">Website audits, with the evidence and the fix.</p>
    </div>
    <div class="foot-col"><h4>Product</h4>
      <a href="/#audit">Run an audit</a><a href="/sample">Sample report</a><a href="/#monitoring">Monitoring</a><a href="/#pricing">Pricing</a>
    </div>
    <div class="foot-col"><h4>Checks</h4>
      <a href="/#checks">AI visibility</a><a href="/#checks">Search</a><a href="/#checks">Speed</a><a href="/#checks">Trust</a>
    </div>
    <div class="foot-col"><h4>Company</h4>
      <a href="/privacy">Privacy</a><a href="/#faq">FAQ</a><a href="mailto:hello@krillo.tech">hello@krillo.tech</a>
    </div>
  </div>
  <div class="foot-bottom"><span>&copy; 2026 Krillo</span><span>Built in India</span></div>
</div></footer>`;
}

function auditForm(id = 'audit'): string {
  return `<form class="scan" id="${id}-form" novalidate>
    <div class="action">
      <span class="prefix" aria-hidden="true">https://</span>
      <input id="${id}-url" name="url" type="text" inputmode="url" autocomplete="url" autocapitalize="none" spellcheck="false" placeholder="yourdomain.com" aria-label="Your website address">
      <button class="go" type="submit" aria-label="Run the audit">&rarr;</button>
    </div>
  </form>
  <div class="err" id="${id}-err" role="alert"></div>`;
}

function scoreCard(sample: AuditResult | null): string {
  const score = sample ? sample.score : 81;
  const host = sample ? sample.host : 'www.krillo.tech';
  const pages = sample ? sample.facts.pagesCrawled : 5;
  const count = sample ? sample.findings.length : 10;
  const sorted = sample ? [...sample.pillars].sort((a, b) => a.score - b.score) : [];
  const weak = sorted.slice(0, 2);
  const tones = ['pink', 'green'];
  const minis = weak.map((p, i) => `<div class="mini ${tones[i % 2]}">
      <div class="lbl">${esc(p.label)}</div>
      <div class="n">${p.score}<small>/100</small></div>
    </div>`).join('');
  return `<div class="score-cluster">
    <div class="score-card">
      <div class="score-top"><span class="lbl">Overall score</span><span class="score-host">${esc(host)}</span></div>
      <div class="score-row"><span class="score-num">${score}</span><span class="score-unit">/100</span></div>
      <div class="score-bar"><i style="width:${Math.max(4, Math.min(100, score))}%"></i></div>
      <div class="score-foot">${count} findings &middot; ${pages} pages crawled &middot; real audit</div>
    </div>
    <div class="mini-row">${minis}</div>
    <div class="score-link"><a class="lbl" href="/sample">Read this report &rarr;</a></div>
  </div>`;
}

const CHECKS = [
  {
    n: '01',
    tone: 'blue',
    h: 'Can AI cite you?',
    p: 'Whether assistants can reach your pages and quote them.',
    items: ['per-crawler robots rules', 'GPTBot and ClaudeBot tested', 'Organization schema'],
  },
  {
    n: '02',
    tone: 'pink',
    h: 'Will Google rank you?',
    p: 'A real crawl of ten pages, and what quietly removes them.',
    items: ['titles and duplicates', 'canonicals and H1s', 'broken internal links'],
  },
  {
    n: '03',
    tone: 'green',
    h: 'Will a phone stay?',
    p: 'Every file weighed, nothing guessed.',
    items: ['page weight', 'render blocking', 'image size and format'],
  },
  {
    n: '04',
    tone: 'yellow',
    h: 'Does it look safe?',
    p: 'The signals that decide whether a stranger pays.',
    items: ['HTTPS and HSTS', 'exposed .env or .git', 'contact and privacy'],
  },
];

const STEPS = [
  { n: '01', tone: 'blue', h: 'Paste your address', p: 'One field, and the crawl starts.' },
  { n: '02', tone: 'pink', h: 'We crawl and measure', p: 'Ten pages, every asset weighed, every AI crawler asked.' },
  { n: '03', tone: 'green', h: 'Fix in order', p: 'Each finding carries the evidence and the exact fix.' },
];

const FAQ = [
  { q: 'What exactly does Krillo check?', a: 'Thirty-eight checks across four areas: AI visibility, search, speed and trust. Each one carries its evidence.' },
  { q: 'Does it crawl my whole site?', a: 'Ten pages across different paths, plus robots.txt and sitemap for the whole domain.' },
  { q: 'Do I need an account or a card?', a: 'No. Paste a domain and it runs. Reports stay live for six hours.' },
  { q: 'Can it see my real Core Web Vitals?', a: 'When a PageSpeed key is set, yes. Otherwise every speed number is measured from your files, and the report says which.' },
  { q: 'What do you store?', a: 'The address, the findings and the time, for six hours. A waitlist email if you give one. Nothing else.' },
  { q: 'Will it fix the site for me?', a: 'No. It tells you what to change and in what order. The top three are usually under an hour.' },
];

function findingRow(f: Finding): string {
  const why = f.why.split('. ')[0].replace(/\.$/, '');
  return `<div class="finding">
    <span class="sev ${f.severity}">${f.severity}</span>
    <div><div class="t">${esc(f.title)}</div><div class="why">${esc(why)}.</div></div>
    <span class="mins">${f.effortMinutes} min</span>
  </div>`;
}

function reportPreview(sample: AuditResult | null): string {
  if (!sample) return '';
  const pillars = sample.pillars.map((p) => `<div><div class="k">${esc(p.label)}</div><div class="v">${p.score}</div></div>`).join('');
  return `<div class="preview">
    <div class="preview-bar"><span class="lbl">Krillo report &middot; ${esc(sample.host)}</span><span class="lbl">${sample.findings.length} findings &middot; ${sample.facts.pagesCrawled} pages</span></div>
    <div class="preview-body">
      <div class="rep-score">
        <div class="lbl">Overall score</div>
        <div class="score-row"><span class="score-num">${sample.score}</span><span class="score-unit">/100</span></div>
        <div class="host">${esc(sample.host)}</div>
        <div class="rep-pillars">${pillars}</div>
      </div>
      <div class="rep-finds">
        <div class="lbl" style="margin-bottom:2px">Top three fixes, in order</div>
        ${sample.top.slice(0, 3).map(findingRow).join('')}
      </div>
    </div>
  </div>`;
}

export function pageHome(sample: AuditResult | null): string {
  const checks = CHECKS.map((c) => `<div class="card c-${c.tone}">
    <div class="num">${c.n}</div>
    <h3 class="card-title">${c.h}</h3>
    <p>${c.p}</p>
    <ul>${c.items.map((i) => `<li>${i}</li>`).join('')}</ul>
  </div>`).join('');

  const steps = STEPS.map((s) => `<div class="card c-${s.tone}">
    <div class="num">${s.n}</div>
    <h3 class="card-title">${s.h}</h3>
    <p>${s.p}</p>
  </div>`).join('');

  const faq = FAQ.map((f) => `<details class="faq-item"><summary>${f.q}<span class="caret">&rsaquo;</span></summary><p>${f.a}</p></details>`).join('');

  const body = `${header()}
<main>
<section class="hero" id="audit">
  <div class="wrap">
    <div class="hero-grid">
      <div class="hero-head">
        <span class="pill"><span class="dot"></span>Free website audit &middot; no signup</span>
        <h1 class="d1">Destroy your<br>website's hidden<br>bugs.</h1>
      </div>
      ${scoreCard(sample)}
      <div class="hero-form">
        <p class="lede">Krillo finds what your site leaks, in forty seconds.</p>
        ${auditForm()}
        <div class="trust-row">
          <span><span class="tick">&#10003;</span>38 checks</span>
          <span><span class="tick">&#10003;</span>40 seconds</span>
          <span><span class="tick">&#10003;</span>No signup</span>
        </div>
      </div>
    </div>
  </div>
</section>

<section class="band" id="process">
  <div class="wrap">
    <div class="band-head">
      <span class="lbl">Process</span>
      <h2 class="d2">How it works.</h2>
    </div>
    <div class="steps3">${steps}</div>
  </div>
</section>

<section class="band" id="checks">
  <div class="wrap">
    <div class="band-head">
      <span class="lbl">What we check</span>
      <h2 class="d2">Four questions.<br>One report.</h2>
      <p class="sub">Every check either costs you money or it is not here.</p>
    </div>
    <div class="checks4">${checks}</div>
  </div>
</section>

<section class="band" id="report">
  <div class="wrap">
    <div class="band-head">
      <span class="lbl">Inside the report</span>
      <h2 class="d2">This is the whole product.</h2>
      <p class="sub">A real audit of ${sample ? esc(sample.host) : 'krillo.tech'}, unedited.</p>
    </div>
    ${reportPreview(sample)}
    <p style="margin-top:var(--s5)"><a class="btn" href="/sample">Open the full sample report <span class="arrow">&rarr;</span></a></p>
  </div>
</section>

<section class="band wait" id="monitoring">
  <div class="wrap">
    <div class="wait-grid">
      <div>
        <span class="lbl">Weekly monitoring</span>
        <h2 class="d2" style="margin-top:var(--s3)">Know before your traffic does.</h2>
        <p class="lede" style="margin-top:var(--s4);max-width:48ch">Every Monday. One email, only when something breaks.</p>
        <form class="wl-form" id="wl-form" novalidate>
          <label class="field" for="wl-email"><input id="wl-email" name="email" type="email" placeholder="you@company.com" autocomplete="email" aria-label="Email address"></label>
          <label class="field" for="wl-site"><input id="wl-site" name="site" type="text" placeholder="yoursite.com" inputmode="url" autocapitalize="none" aria-label="Site to watch"></label>
          <label class="field wide" for="wl-intent"><select id="wl-intent" name="intent" aria-label="What you want watched">
            <option value="monitor">Monitor my site</option>
            <option value="clients">Audit my clients' sites</option>
            <option value="ai">Get cited by AI</option>
          </select></label>
          <button class="btn" type="submit">Join the waitlist <span class="arrow">&rarr;</span></button>
        </form>
        <div class="err" id="wl-err" role="alert"></div>
        <div class="wl-ok" id="wl-ok" role="status">
          <div class="big">You are on the list.</div>
          <p>One email before the first Monday scan.</p>
          <div class="pos" id="wl-pos"></div>
        </div>
      </div>
      <aside class="wait-aside">
        <h3>What Monday sends you</h3>
        <ul>
          <li>A re-scan of the same pages</li>
          <li>An alert only when a check flips</li>
          <li>One email a week, silence otherwise</li>
        </ul>
      </aside>
    </div>
  </div>
</section>

<section class="band" id="faq">
  <div class="wrap">
    <div class="band-head">
      <span class="lbl">Questions</span>
      <h2 class="d2">Straight answers.</h2>
    </div>
    <div class="faq-list">${faq}</div>
  </div>
</section>

<section class="closing" id="pricing">
  <div class="wrap closing-inner">
    <span class="lbl">Pricing</span>
    <h2 class="d2">Free to run.<br>Free to fix.<br>Pay to watch.</h2>
    <p class="lede" style="max-width:52ch">Free to audit. Monitoring is free while in beta.</p>
    <div style="display:flex;gap:var(--s3);flex-wrap:wrap">
      <a class="btn lg" href="/#audit">Audit my site <span class="arrow">&rarr;</span></a>
      <a class="btn lg ghost" href="/sample">See a real report</a>
    </div>
  </div>
</section>
</main>
${footer()}`;

  return layout({
    title: 'Krillo | Website Audit Tool',
    description: 'Mission-critical website audits with exact fixes. Krillo crawls your site, weighs every file, asks the AI crawlers for real, and ranks every finding by what it costs you.',
    canonical: SITE + '/',
    body,
    preload: ['/fonts/anton-400.woff2', '/fonts/playfair-400.woff2'],
    jsonLd: JSON.stringify({
      '@context': 'https://schema.org',
      '@graph': [
        { '@type': 'Organization', name: 'Krillo', url: SITE, logo: SITE + '/og.png',
          description: 'Website audits that rank every problem by what it costs you, including whether AI answer engines can read and cite your site.',
          email: 'hello@krillo.tech' },
        { '@type': 'WebSite', name: 'Krillo', url: SITE },
        { '@type': 'SoftwareApplication', name: 'Krillo', applicationCategory: 'BusinessApplication', operatingSystem: 'Web',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          description: 'Site-wide audit covering AI visibility, search, speed and trust, with prioritised fixes.' },
        { '@type': 'FAQPage', mainEntity: FAQ.map((f) => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) },
      ],
    }),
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
    <div class="rep-actions no-print">
      <button class="btn sm ghost" id="btn-print" type="button">Save as PDF</button>
      <a class="btn sm" href="/#audit">Audit another site <span class="arrow">&rarr;</span></a>
    </div>
  </div>
</div></div>
<div class="wrap"><div class="rep-body" id="rep-body">
  <div class="rep-progress">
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
    robots: 'noindex,follow',
    preload: ['/fonts/anton-400.woff2'],
  });
}

export function pagePrivacy(): string {
  const body = `${header()}<main><section class="band"><div class="wrap" style="max-width:760px">
  <span class="lbl">Privacy</span>
  <h2 class="d2" style="margin-top:var(--s3)">What Krillo stores.</h2>
  <p class="lede" style="margin-top:var(--s4)">An audit needs no account and sets no advertising cookies. We keep the address you submitted, the findings we produced from it, and the time, so a report link keeps working for six hours.</p>
  <p class="lede">If you join the waitlist we store the email address you typed, the site you named and what you asked us to watch. Nothing else. Ask us to delete it at <a href="mailto:hello@krillo.tech" style="text-decoration:underline">hello@krillo.tech</a> and it goes.</p>
  <p class="lede">We do not sell data, we do not run third-party trackers, and we do not put a pixel in the report you share.</p>
</div></section></main>${footer()}`;
  return layout({ title: 'Privacy — Krillo', description: 'What Krillo stores when you run an audit or join the waitlist.', canonical: SITE + '/privacy', body });
}

export function page404(): string {
  const body = `${header()}<main><section class="band"><div class="wrap nf">
  <span class="lbl">404</span>
  <h2 class="d2">That page is not here.</h2>
  <p class="lede">The report link may have expired. Audits stay live for six hours.</p>
  <a class="btn" href="/">Run a new audit <span class="arrow">&rarr;</span></a>
</div></section></main>${footer()}`;
  return layout({ title: 'Not found — Krillo', description: 'That page does not exist.', body });
}
