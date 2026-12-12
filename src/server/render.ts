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
  return `<div class="site-head"><div class="wrap"><div class="nav">
  <a class="brand" href="/"><span class="mark">k</span>krillo</a>
  <nav class="nav-links" aria-label="Main">
    <a href="/#checks">What we check</a>
    <a href="/sample">Sample report</a>
    <a href="/#monitoring">Monitoring</a>
  </nav>
  <div class="nav-cta">
    <a class="signin" href="/#monitoring">Join waitlist</a>
    <a class="btn btn-pill" href="/#audit">Run free audit <span class="arrow">&rarr;</span></a>
  </div>
</div></div></div>`;
}

export function footer(): string {
  return `<footer class="site-foot"><div class="wrap">
  <div class="foot">
    <div class="foot-col">
      <a class="brand" href="/"><span class="mark">k</span>krillo</a>
      <p class="foot-brand" style="margin-top:16px">Website audits that rank every problem by what it costs you, including whether AI answer engines can read and cite you.</p>
    </div>
    <div class="foot-col"><h4>Product</h4>
      <a href="/#audit">Run an audit</a><a href="/sample">Sample report</a><a href="/#monitoring">Monitoring</a>
    </div>
    <div class="foot-col"><h4>Checks</h4>
      <a href="/#checks">AI visibility</a><a href="/#checks">Search</a><a href="/#checks">Speed</a><a href="/#checks">Trust</a>
    </div>
    <div class="foot-col"><h4>Company</h4>
      <a href="/privacy">Privacy</a><a href="mailto:hello@krillo.tech">hello@krillo.tech</a>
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

function pillarClass(score: number): string {
  return score >= 75 ? 'good' : score >= 45 ? 'mid' : 'bad';
}

function examplePanel(sample: AuditResult | null): string {
  if (!sample) {
    return `<div class="panel"><div class="panel-head"><div><div class="lbl">Leak score</div><div class="score">--<small>/100</small></div></div>
      <div class="panel-right"><div class="host">waiting for a real audit</div></div></div>
      <p style="margin-top:18px;font-size:14px;color:var(--ink-2)">Run an audit above and the result appears here.</p></div>`;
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
      <div class="panel-right"><div class="lbl">What the crawl returned</div>
        <div class="host">${sample.findings.length} findings</div>
        <div class="sub">${sample.facts.pagesCrawled} pages &middot; 38 checks</div></div>
    </div>
    <div class="ev-grid"><div class="pillars">${pillars}</div><div class="fixcol">${fixes}</div></div>
    <div class="panel-note">Live audit, not a mockup</div>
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

const PROOF = ['ChatGPT', 'Claude', 'Perplexity', 'Google', 'Bing', 'PageSpeed Insights'];

const STEPS = [
  { n: '01', h: 'Paste your address', p: 'No account, no email, no card. One field and a button, and the crawl starts on our side.', img: '/img/shot-score.png', alt: 'A Krillo report header showing a leak score of 81 out of 100 with four pillar readings' },
  { n: '02', h: 'We crawl and measure', p: 'Up to ten pages, every asset weighed, every AI crawler requested for real. About forty seconds.', img: '/img/shot-fix1.png', alt: 'A Krillo finding card with the measured evidence and the fix' },
  { n: '03', h: 'Fix in order', p: 'Each finding carries the evidence, why it costs you money, the exact code and how long it takes.', img: '/img/shot-code.png', alt: 'A copy-paste code block inside a Krillo finding' },
];

const FEATURES = [
  { tag: 'AI visibility', photo: true, h: 'Most sites cannot be quoted by an assistant, and never find out.', p: 'We ask robots.txt per crawler, then request your homepage as GPTBot and as ClaudeBot and compare it with a browser. If a firewall answers them with an error or a challenge, you see it here: that is the failure no analytics dashboard shows. Then the parts that make a page quotable: Organization schema, page-level schema, llms.txt, and whether the words exist in the HTML at all.', img: '/img/photo-ai.webp', alt: 'A hand holding a phone showing a conversation with an assistant', bullets: ['Per-crawler robots rules', 'Real GPTBot and ClaudeBot requests', 'Organization and FAQ schema', 'Content that only exists after JavaScript'] },
  { tag: 'Search', photo: false, h: 'Four tags decide whether Google shows the page at all.', p: 'Titles, descriptions, canonicals and H1s, checked across every page we crawl rather than the home page alone. Then the things that quietly waste your crawl: duplicate titles, broken internal links, an empty sitemap, a redirect chain, an http copy of the site still answering 200.', img: '/img/shot-card-search.png', alt: 'A search finding in a real Krillo report, with the measured evidence and the fix', bullets: ['Duplicate and missing titles', 'Canonical and indexability', 'Broken internal links', 'Sitemap and robots.txt'] },
  { tag: 'Speed', photo: false, h: 'Every asset weighed, not guessed.', p: 'We fetch your page as a browser, then measure what it actually loads: total weight, the heaviest files by name, how many files block the first paint, which images ship at desktop size to a phone, which text assets are uncompressed, and which static files have no cache.', img: '/img/shot-card-speed.png', alt: 'A speed finding in a real Krillo report showing how the numbers were measured', bullets: ['Page weight and heaviest files', 'Render-blocking scripts and CSS', 'Image size, format and dimensions', 'Compression and cache headers'] },
  { tag: 'Trust', photo: false, h: 'The signals that decide whether a stranger types a card number.', p: 'HTTPS enforced with no http copy, HSTS and CSP present, no mixed content, no readable .env or .git directory, cookies with the right flags, a contact route and a privacy page that exists. Small things individually; together they are the difference between a browser warning and a checkout.', img: '/img/shot-card-trust.png', alt: 'A trust finding in a real Krillo report, with the measured evidence and the fix', bullets: ['HTTPS and HSTS', 'CSP and frame protection', 'Exposed config files', 'Contact and privacy'] },
];

const FAQ = [
  { q: 'What exactly does Krillo check?', a: 'Four things: whether AI crawlers can read and quote you, whether Google can rank each page, what the page actually loads on a phone, and the security and trust signals that decide whether a visitor buys. Thirty-eight checks in total, each with the evidence behind it.' },
  { q: 'Does it crawl my whole site?', a: 'It reads your sitemap and crawls up to ten pages across different paths, then checks the whole site for robots.txt, sitemap health and cross-page problems like duplicate titles. A full crawl of every URL is what the monitoring plan adds later.' },
  { q: 'Do I need an account or a card?', a: 'No. Paste a domain and the audit runs. No signup, no email, no payment. Reports stay live for six hours so you can share the link.' },
  { q: 'Can it see my real Core Web Vitals?', a: 'When a PageSpeed Insights key is configured, yes: LCP, INP and CLS from real Chrome users. Without it, every speed number comes from what your page actually serves, measured directly, and the report says which one it is using.' },
  { q: 'What do you store?', a: 'The address you submitted, the findings we produced and the time, so a report link keeps working for six hours. If you join the waitlist, your email and the site you named. Nothing else, and no third-party trackers.' },
  { q: 'Will it fix the site for me?', a: 'No. It tells you what to change, in what order, with the exact code or server setting for each one. The three at the top are usually under an hour of work in total.' },
];

function featureRow(f: typeof FEATURES[number], i: number): string {
  const flip = i % 2 === 1 ? ' flip' : '';
  const fig = f.photo
    ? `<figure class="feature-shot photo"><img src="${f.img}" alt="${f.alt}" loading="lazy" decoding="async"></figure>`
    : `<figure class="feature-shot"><img src="${f.img}" alt="${f.alt}" loading="lazy" decoding="async"><figcaption>From a real Krillo report</figcaption></figure>`;
  return `<div class="feature${flip}">
    <div class="feature-copy">
      <div class="lbl">${f.tag}</div>
      <h3>${f.h}</h3>
      <p>${f.p}</p>
      <ul class="checks">${f.bullets.map((b) => `<li>${b}</li>`).join('')}</ul>
    </div>
    ${fig}
  </div>`;
}

export function pageHome(sample: AuditResult | null): string {
  const cards = CHECKS.map((c) => `<div class="cell"><div class="num">${c.n}</div><h3>${c.h}</h3><p>${c.p}</p>
    <ul>${c.items.map((i) => `<li>${i}</li>`).join('')}</ul></div>`).join('');

  const steps = STEPS.map((s) => `<div class="step-card">
    <div class="step-num">${s.n}</div>
    <h3>${s.h}</h3>
    <p>${s.p}</p>
  </div>`).join('');

  const faq = FAQ.map((f) => `<details class="faq-item"><summary>${f.q}<span class="caret">&rsaquo;</span></summary><p>${f.a}</p></details>`).join('');

  const body = `${header()}
<main>
<section class="hero" id="audit">
  <div class="hero-inner">
    <h1>Your site is leaking customers.<span class="serif">Find where.</span></h1>
    <p class="lede">Krillo crawls the site, weighs every file, asks the AI crawlers for real, and ranks what it finds by what each one costs you.</p>
    ${auditForm()}
  </div>
  <figure class="hero-shot"><img src="/img/hero-desk.webp" alt="A laptop on a sunlit wooden desk showing an analytics dashboard, a mug of coffee beside it" width="2000" height="1126" fetchpriority="high" decoding="async"></figure>
</section>

<section class="audit-band">
  <div class="wrap">
    <div class="audit-head">
      <div class="lbl">A real audit of ${sample ? esc(sample.host) : 'www.krillo.tech'} &middot; ${sample ? sample.facts.pagesCrawled : 5} pages</div>
    </div>
    ${examplePanel(sample)}
  </div>
</section>

<section class="proof"><div class="wrap">
  <div class="proof-row">${PROOF.map((p) => `<span>${p}</span>`).join('')}</div>
  <p class="proof-note">Every audit is a real crawl, not a mockup: up to ten pages, every asset weighed, GPTBot and ClaudeBot requested for real.</p>
</div></section>

<section class="band tint" id="checks"><div class="wrap">
  <div class="band-head center">
    <div class="lbl">What we measure</div>
    <h2 class="h2" style="margin-top:16px">Four questions decide<br>whether the site <span class="serif">earns</span>.</h2>
    <p class="sub">No 200-item checklist. Every check either costs you money or it is not on the report.</p>
  </div>
  <div class="grid3 four">${cards}</div>
</div></section>

<section class="band"><div class="wrap">
  <div class="band-head">
    <div class="lbl">How it works</div>
    <h2 class="h2" style="margin-top:16px">Forty seconds from a URL<br>to a <span class="serif">plan</span>.</h2>
  </div>
  <div class="steps3">${steps}</div>
  <figure class="wide-shot"><img src="/img/shot-fix1.png" alt="A finding card from a real Krillo report, showing the measured evidence and the fix" loading="lazy" decoding="async"><div class="shot-cap">A finding from a real Krillo report</div></figure>
</div></section>

<section class="band features"><div class="wrap">
  <div class="band-head">
    <div class="lbl">Inside the report</div>
    <h2 class="h2" style="margin-top:16px">What you actually <span class="serif">get</span>.</h2>
  </div>
  ${FEATURES.map(featureRow).join('')}
</div></section>

<section class="band sample-band"><div class="wrap sample-inner">
  <figure class="sample-shot"><img src="/img/photo-report.webp" alt="An audit report printed and open on a wooden desk, with a score and rows of findings" loading="lazy" decoding="async"></figure>
  <div>
    <div class="lbl">Sample report</div>
    <h2 class="h2" style="margin-top:14px">Read a whole report<br>before you run <span class="serif">one</span>.</h2>
    <p class="sub">A real audit of krillo.tech, unedited: the score, the ranked fixes, the code, and the findings underneath.</p>
    <p style="margin-top:28px"><a class="btn" href="/sample">Open the sample report <span class="arrow">&rarr;</span></a></p>
  </div>
</div></section>

<section class="band wait" id="monitoring"><div class="wrap wait-grid">
  <div>
    <div class="lbl">Weekly monitoring</div>
    <h2 style="margin-top:16px">Know before your <span class="serif">traffic</span> does.</h2>
    <p>Krillo re-scans your site every Monday, watches the checks that matter most, and emails you only when something breaks. Free while in beta.</p>
    <form class="wl-form" id="wl-form" novalidate>
      <label class="field" for="wl-email"><input id="wl-email" name="email" type="email" placeholder="you@company.com" autocomplete="email" aria-label="Email address"></label>
      <label class="field" for="wl-site"><input id="wl-site" name="site" type="text" placeholder="yoursite.com" inputmode="url" autocapitalize="none" aria-label="Site to watch"></label>
      <select id="wl-intent" name="intent" aria-label="What you want watched">
        <option value="monitor">Monitor my site</option>
        <option value="clients">Audit my clients' sites</option>
        <option value="ai">Get cited by AI</option>
      </select>
      <button class="btn" type="submit">Join the waitlist <span class="arrow">&rarr;</span></button>
    </form>
    <div class="err" id="wl-err" role="alert"></div>
    <div class="wl-ok" id="wl-ok" role="status">
      <div class="big">You are on the list.</div>
      <p>We will email you before the first Monday scan runs, and nothing before that.</p>
      <div class="pos" id="wl-pos"></div>
    </div>
  </div>
  <figure class="wait-photo"><img src="/img/photo-dawn.webp" alt="Morning light across a wooden desk with an open notebook, a mug and a plant" loading="lazy" decoding="async"></figure>
</div></section>

<section class="band" id="faq"><div class="wrap faq-wrap">
  <div class="band-head"><div class="lbl">Questions</div><h2 class="h2" style="margin-top:16px">Straight <span class="serif">answers</span>.</h2></div>
  <div class="faq-list">${faq}</div>
</div></section>

<section class="closing"><div class="wrap center">
  <h2 class="closing-h">Run the audit.<br>Fix three things.<br><span class="serif">Watch the score move.</span></h2>
  <p class="sub" style="margin-top:24px">Free, no signup, and the report stays live for six hours so you can send it to whoever has to do the work.</p>
  <p style="margin-top:32px"><a class="btn lg on-dark" href="/#audit">Audit my site <span class="arrow">&rarr;</span></a></p>
</div></section>
</main>
${footer()}`;

  return layout({
    title: 'Krillo — find what your site is leaking',
    description: 'Krillo audits your site for the three things that cost you money: pages AI assistants cannot cite, pages Google will not rank, and pages visitors abandon. Free, 40 seconds, no signup.',
    canonical: SITE + '/',
    body,
    preload: ['/fonts/inter-tight-500.woff2', '/fonts/instrument-serif-400-italic.woff2'],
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
    preload: ['/fonts/inter-tight-500.woff2'],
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
