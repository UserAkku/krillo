// src/engine/net.ts
var UA_CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
function normalizeInput(input) {
  let s = (input || "").trim();
  s = s.replace(/^[a-z]+:\/\//i, "");
  s = s.split(/\s+/)[0];
  s = s.replace(/\/+$/, "");
  if (!s || !s.includes(".")) throw new Error("That does not look like a domain");
  return "https://" + s;
}
function headersToObject(h) {
  const out = {};
  h.forEach((v, k) => {
    out[k.toLowerCase()] = v;
  });
  return out;
}
async function timedFetch(url, init, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } finally {
    clearTimeout(timer);
  }
}
async function fetchDoc(url, opts = {}) {
  const timeoutMs = opts.timeoutMs ?? 2e4;
  const maxBytes = opts.maxBytes ?? 3e6;
  const ua = opts.ua ?? UA_CHROME;
  const redirects = [];
  let current = url;
  const started = Date.now();
  try {
    for (let hop = 0; hop < 6; hop++) {
      const res = await timedFetch(current, {
        method: "GET",
        redirect: opts.traceRedirects === false ? "follow" : "manual",
        headers: {
          "user-agent": ua,
          accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
          "accept-language": "en-US,en;q=0.9"
        }
      }, timeoutMs);
      const headers = headersToObject(res.headers);
      if (res.status >= 300 && res.status < 400 && headers.location) {
        if (opts.stopOnRedirect) {
          try {
            await res.body?.cancel();
          } catch {
          }
          return { url, finalUrl: current, status: res.status, ok: false, headers, body: "", bytes: 0, ms: Date.now() - started, redirects, contentType: headers["content-type"] || "" };
        }
        redirects.push(current);
        current = new URL(headers.location, current).toString();
        continue;
      }
      const contentType = headers["content-type"] || "";
      const buf = await res.arrayBuffer();
      const bytes = buf.byteLength;
      const slice = bytes > maxBytes ? buf.slice(0, maxBytes) : buf;
      let body = "";
      if (/text|html|xml|json/i.test(contentType) || !contentType) {
        body = new TextDecoder("utf-8", { fatal: false }).decode(slice);
      }
      return {
        url,
        finalUrl: current,
        status: res.status,
        ok: res.status >= 200 && res.status < 300,
        headers,
        body,
        bytes,
        ms: Date.now() - started,
        redirects,
        contentType
      };
    }
    return { url, finalUrl: current, status: 508, ok: false, headers: {}, body: "", bytes: 0, ms: Date.now() - started, redirects, contentType: "", error: "Too many redirects" };
  } catch (err) {
    return {
      url,
      finalUrl: current,
      status: 0,
      ok: false,
      headers: {},
      body: "",
      bytes: 0,
      ms: Date.now() - started,
      redirects,
      contentType: "",
      error: err instanceof Error ? err.message : String(err)
    };
  }
}
async function head(url, timeoutMs = 12e3, opts = {}) {
  const started = Date.now();
  const reqHeaders = { "user-agent": UA_CHROME };
  if (opts.compressed) reqHeaders["accept-encoding"] = "gzip, br, zstd";
  else reqHeaders.range = "bytes=0-0";
  try {
    const res = await timedFetch(url, { method: "GET", headers: reqHeaders, redirect: "follow" }, timeoutMs);
    const h = headersToObject(res.headers);
    const range = h["content-range"] || "";
    const total = range.includes("/") ? parseInt(range.split("/")[1], 10) : parseInt(h["content-length"] || "0", 10);
    try {
      await res.body?.cancel();
    } catch {
    }
    return {
      url,
      status: res.status,
      contentType: h["content-type"] || "",
      contentLength: Number.isFinite(total) ? total : 0,
      cacheControl: h["cache-control"] || "",
      encoding: h["content-encoding"] || "",
      ms: Date.now() - started
    };
  } catch (err) {
    return { url, status: 0, contentType: "", contentLength: 0, cacheControl: "", encoding: "", ms: Date.now() - started, error: err instanceof Error ? err.message : String(err) };
  }
}
async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let cursor = 0;
  const workers = new Array(Math.min(limit, items.length)).fill(0).map(async () => {
    while (cursor < items.length) {
      const i = cursor++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

// src/engine/html.ts
var TAG_RE = /<([a-zA-Z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
var ATTR_RE = /([a-zA-Z_:@][-a-zA-Z0-9_:.]*)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/g;
function parseTags(html2) {
  const out = [];
  TAG_RE.lastIndex = 0;
  let m;
  while (m = TAG_RE.exec(html2)) {
    const name = m[1].toLowerCase();
    if (name === "!doctype") continue;
    const attrs = {};
    const raw = m[2] || "";
    ATTR_RE.lastIndex = 0;
    let a;
    while (a = ATTR_RE.exec(raw)) {
      const key = a[1].toLowerCase();
      let val = a[2] ?? "";
      if (val.startsWith('"') || val.startsWith("'")) val = val.slice(1, -1);
      if (!(key in attrs)) attrs[key] = val;
    }
    out.push({ name, attrs, index: m.index });
  }
  return out;
}
var ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  "#39": "'",
  "#x27": "'",
  "#x2F": "/",
  "#8217": "\u2019",
  "#8216": "\u2018",
  "#8220": "\u201C",
  "#8221": "\u201D",
  "#8211": "\u2013",
  "#8212": "\u2014",
  hellip: "\u2026",
  rsquo: "\u2019",
  lsquo: "\u2018",
  ldquo: "\u201C",
  rdquo: "\u201D",
  ndash: "\u2013",
  mdash: "\u2014",
  middot: "\xB7",
  copy: "\xA9",
  reg: "\xAE",
  trade: "\u2122"
};
function decodeEntities(s) {
  return s.replace(/&(#?[a-zA-Z0-9]+);/g, (full, name) => {
    const hit = ENTITIES[name] ?? ENTITIES[name.toLowerCase()];
    if (hit) return hit;
    if (name.startsWith("#x") || name.startsWith("#X")) {
      const code = parseInt(name.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    if (name.startsWith("#")) {
      const code = parseInt(name.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    return full;
  });
}
function htmlToText(html2) {
  const stripped = html2.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ").replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ").replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, " ").replace(/<!--[\s\S]*?-->/g, " ").replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, " ").replace(/<[^>]+>/g, " ");
  return decodeEntities(stripped).replace(/\s+/g, " ").trim();
}
function parseHtml(html2) {
  const tags = parseTags(html2);
  let title = "";
  const tMatch = html2.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (tMatch) title = decodeEntities(tMatch[1]).replace(/\s+/g, " ").trim();
  const meta = {};
  for (const t of tags) {
    if (t.name !== "meta") continue;
    const key = (t.attrs.name || t.attrs.property || t.attrs.itemprop || "").toLowerCase();
    if (key && t.attrs.content !== void 0 && !(key in meta)) meta[key] = decodeEntities(t.attrs.content).trim();
  }
  const jsonld = [];
  const ldRe = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ld;
  while (ld = ldRe.exec(html2)) jsonld.push(ld[1]);
  const htmlTag = tags.find((t) => t.name === "html");
  return {
    tags,
    title,
    text: htmlToText(html2),
    jsonld,
    meta,
    lang: htmlTag?.attrs.lang || "",
    htmlBytes: new TextEncoder().encode(html2).length
  };
}
function resolveUrl(href, base) {
  if (!href) return null;
  const h = href.trim();
  if (!h || h.startsWith("#") || h.startsWith("data:") || h.startsWith("javascript:") || h.startsWith("mailto:") || h.startsWith("tel:")) return null;
  try {
    return new URL(h, base).toString();
  } catch {
    return null;
  }
}
function sameHost(a, b) {
  try {
    const ha = new URL(a).hostname.replace(/^www\./, "");
    const hb = new URL(b).hostname.replace(/^www\./, "");
    return ha === hb;
  } catch {
    return false;
  }
}
function words(text) {
  if (!text) return 0;
  return text.split(/\s+/).filter((w) => w.length > 1).length;
}
function jsonLdTypes(blocks) {
  const types = [];
  const walk = (node) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node !== "object") return;
    const t = node["@type"];
    if (typeof t === "string") types.push(t);
    if (Array.isArray(t)) t.forEach((x) => typeof x === "string" && types.push(x));
    for (const key of ["@graph", "mainEntity", "itemListElement", "hasPart"]) {
      if (node[key]) walk(node[key]);
    }
  };
  for (const b of blocks) {
    try {
      walk(JSON.parse(b.trim()));
    } catch {
    }
  }
  return types;
}
function jsonLdNodes(blocks) {
  const out = [];
  const walk = (node) => {
    if (!node) return;
    if (Array.isArray(node)) {
      node.forEach(walk);
      return;
    }
    if (typeof node !== "object") return;
    out.push(node);
    for (const key of ["@graph", "mainEntity"]) if (node[key]) walk(node[key]);
  };
  for (const b of blocks) {
    try {
      walk(JSON.parse(b.trim()));
    } catch {
    }
  }
  return out;
}

// src/engine/files.ts
function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  let current = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (field === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (field === "sitemap") {
      sitemaps.push(value);
      continue;
    }
    if (!current) continue;
    if (field === "disallow" || field === "allow") {
      current.rules.push({ type: field, path: value });
    } else if (field === "crawl-delay") {
      current.crawlDelay = parseFloat(value);
    }
  }
  return { groups, sitemaps };
}
function groupsFor(groups, agent) {
  const a = agent.toLowerCase();
  let best = null;
  let wildcard = null;
  for (const g of groups) {
    for (const ua of g.agents) {
      if (ua === a) best = g;
      else if (ua === "*" && !wildcard) wildcard = g;
    }
  }
  const chosen = best ?? wildcard;
  return chosen ? chosen.rules : [];
}
function isAllowed(groups, agent, path) {
  const rules = groupsFor(groups, agent);
  if (!rules.length) return true;
  let decision = true;
  let bestLen = -1;
  for (const r of rules) {
    if (r.path === "") continue;
    const p = r.path.replace(/\*.*$/, "");
    if (path.startsWith(p)) {
      if (p.length > bestLen) {
        bestLen = p.length;
        decision = r.type === "allow";
      } else if (p.length === bestLen && r.type === "allow") {
        decision = true;
      }
    }
  }
  return decision;
}
var AI_AGENTS = [
  { id: "GPTBot", label: "ChatGPT (GPTBot)" },
  { id: "OAI-SearchBot", label: "ChatGPT Search (OAI-SearchBot)" },
  { id: "ClaudeBot", label: "Claude (ClaudeBot)" },
  { id: "PerplexityBot", label: "Perplexity (PerplexityBot)" },
  { id: "Google-Extended", label: "Gemini (Google-Extended)" },
  { id: "CCBot", label: "Common Crawl (CCBot)" },
  { id: "Applebot-Extended", label: "Apple Intelligence (Applebot-Extended)" }
];
function parseSitemapXml(xml) {
  const urls = [];
  const lastmods = [];
  const locRe = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let m;
  while (m = locRe.exec(xml)) urls.push(m[1].trim());
  const lmRe = /<lastmod>\s*([^<\s]+)\s*<\/lastmod>/gi;
  while (m = lmRe.exec(xml)) lastmods.push(m[1].trim());
  const isIndex = /<sitemapindex/i.test(xml);
  return { urls, lastmods, isIndex };
}

// src/engine/psi.ts
async function runPsi(url, opts = {}) {
  const timeoutMs = opts.timeoutMs ?? 45e3;
  if (!opts.key) return { source: "lab", error: "no-api-key" };
  const params = new URLSearchParams({ url, strategy: "mobile", category: "performance" });
  if (opts.key) params.set("key", opts.key);
  const endpoint = `https://www.googleapis.com/pagespeedonline/v5/runPagespeed?${params.toString()}`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(endpoint, { signal: ctrl.signal, headers: { accept: "application/json" } });
    if (!res.ok) {
      const text = await res.text().catch(() => "");
      return { source: "lab", error: `PageSpeed ${res.status} ${text.slice(0, 120)}` };
    }
    const data = await res.json();
    const audits = data?.lighthouseResult?.audits ?? {};
    const num = (k) => typeof audits?.[k]?.numericValue === "number" ? audits[k].numericValue : void 0;
    const field = data?.loadingExperience;
    const fieldMetric = (k) => field?.metrics?.[k]?.percentile;
    const hasField = !!field?.metrics && Object.keys(field.metrics).length > 0;
    const out = {
      source: hasField ? "field" : "lab",
      perfScore: typeof data?.lighthouseResult?.categories?.performance?.score === "number" ? Math.round(data.lighthouseResult.categories.performance.score * 100) : void 0
    };
    if (hasField) {
      out.lcp = fieldMetric("LARGEST_CONTENTFUL_PAINT_MS");
      out.inp = fieldMetric("INTERACTION_TO_NEXT_PAINT_MS");
      out.cls = typeof fieldMetric("CUMULATIVE_LAYOUT_SHIFT_SCORE") === "number" ? fieldMetric("CUMULATIVE_LAYOUT_SHIFT_SCORE") / 100 : void 0;
      out.fcp = fieldMetric("FIRST_CONTENTFUL_PAINT_MS");
      out.sampleSize = field?.metrics?.LARGEST_CONTENTFUL_PAINT_MS?.distributions?.[0]?.max;
    }
    if (out.lcp === void 0) out.lcp = num("largest-contentful-paint");
    if (out.fcp === void 0) out.fcp = num("first-contentful-paint");
    if (out.cls === void 0) out.cls = num("cumulative-layout-shift");
    if (out.tbt === void 0) out.tbt = num("total-blocking-time");
    if (out.si === void 0) out.si = num("speed-index");
    if (out.inp === void 0) out.inp = void 0;
    return out;
  } catch (err) {
    return { source: "lab", error: err instanceof Error ? err.message : String(err) };
  } finally {
    clearTimeout(timer);
  }
}

// src/engine/context.ts
var GPTBOT_UA = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; GPTBot/1.2; +https://openai.com/gptbot";
var CLAUDE_UA = "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ClaudeBot/1.0; +claudebot@anthropic.com";
function toPage(res, parsed) {
  let path = "/";
  try {
    path = new URL(res.finalUrl).pathname;
  } catch {
  }
  return {
    url: res.url,
    path,
    status: res.status,
    ok: res.ok,
    headers: res.headers,
    parsed,
    htmlBytes: res.bytes,
    ms: res.ms,
    error: res.error,
    words: words(parsed.text),
    redirects: res.redirects
  };
}
function detectTech(home, headers, extra) {
  const out = /* @__PURE__ */ new Set();
  const html2 = home.parsed ? "" : "";
  const joined = (home.parsed?.tags ?? []).map((t) => t.attrs.src || t.attrs.href || "").join(" ");
  const checks = [
    ["Next.js", /\/_next\//.test(joined) || /__NEXT_DATA__/.test(joined)],
    ["WordPress", /wp-content|wp-includes/.test(joined)],
    ["Shopify", /cdn\.shopify\.com|myshopify/.test(joined)],
    ["Webflow", /webflow\.(com|io)/.test(joined)],
    ["Framer", /framerusercontent|framer\.com/.test(joined)],
    ["Wix", /wixstatic|wix\.com/.test(joined)],
    ["Squarespace", /squarespace/.test(joined)],
    ["HubSpot", /hs-scripts|hubspot/.test(joined)],
    ["React", /react/.test(joined)],
    ["Cloudflare", !!headers["cf-ray"]],
    ["Vercel", !!headers["x-vercel-id"] || !!headers["server"]?.includes("Vercel")],
    ["Netlify", !!headers["x-nf-request-id"] || /netlify/.test(headers["server"] || "")],
    ["nginx", /nginx/.test(headers["server"] || "")],
    ["Apache", /apache/.test(headers["server"] || "")],
    ["PHP", /php/.test(headers["x-powered-by"] || "")],
    ["Google Analytics", /gtag|googletagmanager/.test(joined)],
    ["Cloudinary", /cloudinary/.test(joined)]
  ];
  for (const [name, hit] of checks) if (hit) out.add(name);
  for (const e of extra) out.add(e);
  return [...out];
}
function pickPages(urls, host, limit) {
  const clean = [];
  const seen = /* @__PURE__ */ new Set();
  for (const u of urls) {
    if (!sameHost(u, "https://" + host)) continue;
    if (/\.(pdf|jpe?g|png|gif|svg|zip|mp4|mp3|webp|avif|docx?|xlsx?|pptx?|xml|json|txt|css|js)$/i.test(u)) continue;
    let key = u;
    try {
      const p = new URL(u);
      p.hash = "";
      p.search = "";
      key = p.toString().replace(/\/$/, "");
    } catch {
      continue;
    }
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(key);
  }
  if (clean.length <= limit) return clean;
  const step = clean.length / limit;
  const out = [];
  for (let i = 0; i < limit; i++) out.push(clean[Math.floor(i * step)]);
  return out;
}
function assetKind(url, tagName) {
  const u = url.toLowerCase().split("?")[0];
  if (tagName === "script" || u.endsWith(".js") || u.endsWith(".mjs")) return "script";
  if (tagName === "style" || u.endsWith(".css")) return "style";
  if (/\.(woff2?|ttf|otf|eot)$/.test(u)) return "font";
  if (/\.(png|jpe?g|gif|webp|avif|svg|ico|bmp)$/.test(u)) return "image";
  return "other";
}
function extOf(url) {
  const u = url.toLowerCase().split("?")[0];
  const m = u.match(/\.([a-z0-9]{2,5})$/);
  return m ? m[1] : "";
}
async function buildContext(input, opts = {}) {
  const t0 = Date.now();
  const marks = {};
  const rawProgress = opts.onProgress ?? (() => {
  });
  const onProgress = (step, pct) => {
    marks[step] = Date.now() - t0;
    rawProgress(step, pct);
  };
  const done = () => {
    marks.total = Date.now() - t0;
    console.log("[krillo-timing] " + JSON.stringify(marks));
  };
  const maxPages = opts.maxPages ?? 10;
  const target = normalizeInput(input);
  const origin = new URL(target).origin;
  const host = new URL(target).hostname;
  const psiPromise = opts.skipPsi ? Promise.resolve({ m: { source: "lab" }, ms: 0 }) : (() => {
    const t02 = Date.now();
    return runPsi(origin, { key: opts.psiKey }).then((m) => ({ m, ms: Date.now() - t02 }));
  })();
  onProgress("Fetching your homepage", 8);
  const homeRes = await fetchDoc(origin + "/", { timeoutMs: 2e4 });
  const home = toPage(homeRes, parseHtml(homeRes.body));
  const finalOrigin = homeRes.finalUrl ? new URL(homeRes.finalUrl).origin : origin;
  const finalHost = new URL(finalOrigin).hostname;
  onProgress("Reading robots.txt and crawler rules", 18);
  const [robotsRes, llmsRes, httpRes] = await Promise.all([
    fetchDoc(finalOrigin + "/robots.txt", { timeoutMs: 1e4, maxBytes: 3e5 }),
    fetchDoc(finalOrigin + "/llms.txt", { timeoutMs: 8e3, maxBytes: 2e5 }),
    fetchDoc("http://" + finalHost + "/", { timeoutMs: 1e4, maxBytes: 2e3, stopOnRedirect: true })
  ]);
  const robotsParsed = parseRobots(robotsRes.ok ? robotsRes.body : "");
  const robots = {
    found: robotsRes.ok && robotsRes.body.trim().length > 0,
    status: robotsRes.status,
    text: robotsRes.body,
    groups: robotsParsed.groups,
    sitemaps: robotsParsed.sitemaps
  };
  const llms = {
    found: llmsRes.ok && /text\/plain|markdown|text\/x-markdown/i.test(llmsRes.contentType) && llmsRes.body.trim().length > 40,
    bytes: llmsRes.bytes,
    status: llmsRes.status
  };
  onProgress("Checking how AI crawlers are treated", 26);
  const [gptProbe, claudeProbe] = await Promise.all([
    fetchDoc(finalOrigin + "/", { ua: GPTBOT_UA, timeoutMs: 15e3, maxBytes: 4e5 }),
    fetchDoc(finalOrigin + "/", { ua: CLAUDE_UA, timeoutMs: 15e3, maxBytes: 4e5 })
  ]);
  const baseline = Math.max(homeRes.bytes, 1);
  const aiProbes = [
    { agent: "GPTBot", status: gptProbe.status, bytes: gptProbe.bytes, ok: gptProbe.ok && gptProbe.bytes > baseline * 0.25 },
    { agent: "ClaudeBot", status: claudeProbe.status, bytes: claudeProbe.bytes, ok: claudeProbe.ok && claudeProbe.bytes > baseline * 0.25 }
  ];
  onProgress("Finding every page you publish", 34);
  const sitemapCandidates = robots.sitemaps.length ? robots.sitemaps.slice(0, 2) : [finalOrigin + "/sitemap.xml", finalOrigin + "/sitemap_index.xml"];
  let sitemap = { found: false, url: sitemapCandidates[0], status: 0, urls: [], lastmod: null, isIndex: false };
  let lastSitemapStatus = 0;
  for (const candidate of sitemapCandidates) {
    const res = await fetchDoc(candidate, { timeoutMs: 12e3, maxBytes: 2e6 });
    lastSitemapStatus = res.status;
    if (!res.ok || !res.body.includes("<")) continue;
    const parsed = parseSitemapXml(res.body);
    if (!parsed.urls.length) continue;
    let urls = parsed.urls;
    let lastmods = parsed.lastmods;
    let isIndex = parsed.isIndex;
    if (isIndex) {
      const children = urls.filter((u) => /\.xml/i.test(u)).slice(0, 3);
      const childBodies = await mapLimit(children, 3, (u) => fetchDoc(u, { timeoutMs: 12e3, maxBytes: 2e6 }));
      const all = [];
      for (const cb of childBodies) {
        if (!cb.ok) continue;
        const cp = parseSitemapXml(cb.body);
        all.push(...cp.urls.filter((u) => !/\.xml$/i.test(u)));
        lastmods = lastmods.concat(cp.lastmods);
      }
      if (all.length) urls = all;
    }
    sitemap = {
      found: true,
      url: candidate,
      status: res.status,
      urls: urls.filter((u) => /^https?:\/\//i.test(u)),
      lastmod: lastmods.sort().slice(-1)[0] ?? null,
      isIndex
    };
    break;
  }
  if (!sitemap.found) sitemap = { ...sitemap, status: lastSitemapStatus };
  onProgress("Crawling your pages", 46);
  const candidates = pickPages(sitemap.urls, finalHost, maxPages - 1);
  const extraPages = candidates.filter((u) => u !== finalOrigin + "/" && u !== finalOrigin);
  const pageResults = await mapLimit(extraPages.slice(0, maxPages - 1), 6, async (u) => {
    const res = await fetchDoc(u, { timeoutMs: 15e3, maxBytes: 15e5 });
    return toPage(res, parseHtml(res.body));
  });
  const pages = [home, ...pageResults.filter((p) => p.ok)];
  onProgress("Weighing what loads on your homepage", 62);
  const homeTags = home.parsed.tags;
  const headEnd = homeRes.body.search(/<\/head>/i);
  const seenAssets = /* @__PURE__ */ new Set();
  const assetRefs = [];
  const addAsset = (raw, tagName) => {
    const abs = resolveUrl(raw, finalOrigin);
    if (!abs || seenAssets.has(abs)) return;
    if (/\.(woff2?|ttf|otf)$/.test(abs) === false && tagName === "link" && !/stylesheet|preload/.test(abs)) {
    }
    seenAssets.add(abs);
    assetRefs.push({ url: abs, kind: assetKind(abs, tagName) });
  };
  for (const t of homeTags) {
    if (t.name === "script" && t.attrs.src) addAsset(t.attrs.src, "script");
    if (t.name === "link") {
      const rel = (t.attrs.rel || "").toLowerCase();
      const as = (t.attrs.as || "").toLowerCase();
      if (rel.includes("stylesheet") && t.attrs.href) addAsset(t.attrs.href, "style");
      if (rel.includes("preload") && (as === "font" || as === "image") && t.attrs.href) addAsset(t.attrs.href, as === "font" ? "font" : "image");
    }
    if (t.name === "img") {
      const src = t.attrs.src || (t.attrs.srcset || "").split(",")[0]?.trim().split(" ")[0];
      if (src) addAsset(src, "image");
    }
  }
  const chosen = assetRefs.slice(0, 28);
  const assetHeads = await mapLimit(chosen, 10, async (a) => {
    const textAsset = a.kind === "script" || a.kind === "style";
    const h = await head(a.url, 1e4, { compressed: textAsset });
    return {
      url: a.url,
      kind: a.kind,
      bytes: h.contentLength,
      status: h.status,
      cacheControl: h.cacheControl,
      encoding: h.encoding,
      contentType: h.contentType,
      thirdParty: !sameHost(a.url, finalOrigin),
      ext: extOf(a.url)
    };
  });
  onProgress("Checking for exposed files and headers", 76);
  const probePaths = ["/.env", "/.git/config", "/package.json", "/.DS_Store"];
  const probeResults = await mapLimit(probePaths, 4, async (p) => {
    const r = await head(finalOrigin + p, 8e3);
    return [p, { status: r.status, contentType: r.contentType }];
  });
  const probes = {};
  for (const [p, v] of probeResults) probes[p] = v;
  onProgress("Collecting real-user speed data", 88);
  const psiOut = await psiPromise;
  const tech = detectTech(home, home.headers, []);
  done();
  return {
    input,
    origin: finalOrigin,
    host: finalHost,
    home,
    pages,
    robots,
    sitemap,
    assets: assetHeads,
    llms,
    aiProbes,
    probes,
    httpRedirect: httpRes.status,
    psi: psiOut.m,
    psiMs: psiOut.ms,
    tech
  };
}

// src/engine/checks/ai.ts
var AI_BOT_WHY = {
  GPTBot: "ChatGPT uses GPTBot to read the web. If it cannot read your pages, your business cannot be quoted when someone asks ChatGPT about what you sell.",
  "OAI-SearchBot": "OAI-SearchBot is what ChatGPT Search uses to find and cite pages. Blocking it keeps you out of ChatGPT search results.",
  ClaudeBot: "Claude reads sites with ClaudeBot. Blocking it means Claude answers about your category cannot come from your pages.",
  PerplexityBot: "Perplexity cites the pages it can read. Blocking PerplexityBot removes you from those citations and their links.",
  "Google-Extended": "Google-Extended controls whether Google uses your content for Gemini and AI features. Blocking it keeps you out of AI answers built on Google.",
  CCBot: "Common Crawl feeds many open AI models and research datasets. Blocking CCBot keeps your content out of that training and retrieval data.",
  "Applebot-Extended": "Applebot-Extended controls whether Apple uses your content for Apple Intelligence answers."
};
function aiChecks(ctx) {
  const out = [];
  const groups = ctx.robots.groups;
  const homePath = "/";
  const allBlocked = ctx.robots.found && !isAllowed(groups, "*", homePath) && !isAllowed(groups, "Googlebot", homePath);
  if (allBlocked) {
    out.push({
      id: "ai.robots-blocks-all",
      pillar: "ai",
      severity: "critical",
      title: "robots.txt blocks every crawler from your whole site",
      evidence: `Your robots.txt answers with "Disallow: /" for all user agents, so no search engine and no AI crawler may read any page.`,
      why: "A blanket disallow removes you from Google and from every AI answer engine at once. Nothing else on this report matters until this is lifted.",
      fix: [
        "Open robots.txt at the root of the site.",
        'Remove the "Disallow: /" line for the wildcard user agent, or scope it to a private path such as /admin/.',
        "Re-check that robots.txt still lists your sitemap."
      ],
      code: { lang: "txt", file: "/robots.txt", body: "User-agent: *\nDisallow: /admin/\nDisallow: /cart/\n\nSitemap: " + ctx.origin + "/sitemap.xml" },
      effortMinutes: 5,
      impact: 5,
      confidence: 1,
      docs: "https://developers.google.com/search/docs/crawling-indexing/robots/intro"
    });
  }
  const blockedBots = [];
  for (const agent of AI_AGENTS) {
    if (!ctx.robots.found) break;
    if (!isAllowed(groups, agent.id, homePath)) blockedBots.push(agent.id);
  }
  const coreBlocked = blockedBots.filter((b) => ["GPTBot", "OAI-SearchBot", "ClaudeBot", "PerplexityBot"].includes(b));
  if (coreBlocked.length) {
    const labels = coreBlocked.map((b) => AI_BOT_WHY[b] ? `${b}` : b).join(", ");
    out.push({
      id: "ai.robots-blocks-ai-bots",
      pillar: "ai",
      severity: coreBlocked.length >= 2 ? "critical" : "high",
      title: `${coreBlocked.length === 1 ? "An AI crawler is" : coreBlocked.length + " AI crawlers are"} shut out by robots.txt`,
      evidence: `robots.txt disallows ${labels}. AI answer engines honour these rules, so they will not read the pages they are blocked from.`,
      why: `${AI_BOT_WHY[coreBlocked[0]] ?? ""} People increasingly ask an assistant before they search, and a site that cannot be read cannot be recommended.`,
      fix: [
        "Add an explicit allow block for the AI crawlers you want citations from.",
        "Keep the wildcard rules for everything else.",
        "Verify with the crawler documentation for each bot, then re-run this audit."
      ],
      code: {
        lang: "txt",
        file: "/robots.txt",
        body: "User-agent: GPTBot\nAllow: /\n\nUser-agent: OAI-SearchBot\nAllow: /\n\nUser-agent: ClaudeBot\nAllow: /\n\nUser-agent: PerplexityBot\nAllow: /\n"
      },
      effortMinutes: 5,
      impact: 5,
      confidence: 1,
      docs: "https://platform.openai.com/docs/gptbot"
    });
  }
  const challenged = ctx.aiProbes.filter((p) => !p.ok);
  if (challenged.length && !allBlocked) {
    const detail = challenged.map((p) => `${p.agent}: HTTP ${p.status}, ${p.bytes} bytes vs ${ctx.home.htmlBytes} for a browser`).join("; ");
    out.push({
      id: "ai.firewall-blocks-ai",
      pillar: "ai",
      severity: "critical",
      title: "Your firewall answers AI crawlers with an error or a challenge",
      evidence: `Requesting your homepage as those bots returns ${detail}. robots.txt allows them, so the block is happening in the CDN or bot protection layer, not in robots.txt.`,
      why: "A WAF rule or bot-fight setting can quietly cancel every AI citation you would otherwise get, and nothing in your analytics will show it as an error.",
      fix: [
        "Open the bot protection settings of your CDN or host (Cloudflare: Security > Bots, or a WAF rule matching user agent).",
        "Allow verified AI crawlers by user agent: GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot.",
        "If you use a managed bot challenge, add those user agents to the skip list.",
        "Re-run the audit to confirm each bot now gets a 200 with the full page."
      ],
      effortMinutes: 15,
      impact: 5,
      confidence: 0.95,
      docs: "https://developers.cloudflare.com/bots/"
    });
  }
  if (ctx.home.words < 300 && ctx.home.ok) {
    out.push({
      id: "ai.content-not-in-html",
      pillar: "ai",
      severity: "critical",
      title: `Your homepage ships ${ctx.home.words} words of readable text`,
      evidence: `The HTML we received contains ${ctx.home.words} words of visible text and ${ctx.home.parsed.tags.filter((t) => t.name === "script").length} script tags. The content appears to be drawn by JavaScript after load.`,
      why: "AI crawlers read the HTML they are served, and most do not run your JavaScript. A page that renders in the browser but arrives empty is invisible to them, and to most link previews.",
      fix: [
        "Render the main copy on the server so it is present in the first HTML response.",
        "In Next.js use server components or getStaticProps/getServerSideProps for the text; in any SPA, pre-render the marketing pages.",
        "Check with curl: the HTML should already contain your headline and paragraphs."
      ],
      code: { lang: "bash", body: `curl -s ${ctx.origin}/ | grep -c "your headline text"` },
      effortMinutes: 120,
      impact: 5,
      confidence: 0.8,
      docs: "https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics"
    });
  }
  const allTypes = /* @__PURE__ */ new Set();
  const nodes = [];
  for (const p of ctx.pages) {
    const types = jsonLdTypes(p.parsed.jsonld);
    types.forEach((t) => allTypes.add(t));
    nodes.push(...jsonLdNodes(p.parsed.jsonld));
  }
  const hasOrg = ["Organization", "LocalBusiness", "Corporation", "Store", "OnlineStore", "ProfessionalService"].some((t) => allTypes.has(t));
  if (!hasOrg) {
    out.push({
      id: "ai.no-organization-schema",
      pillar: "ai",
      severity: "high",
      title: "No Organization schema, so machines have no facts about your business",
      evidence: `None of the ${ctx.pages.length} pages crawled carries Organization or LocalBusiness structured data (JSON-LD types found: ${[...allTypes].slice(0, 6).join(", ") || "none"}).`,
      why: "Search engines and AI assistants use Organization schema to confirm who you are, what you are called and where you are. Without it they guess, and often attribute your content to a competitor or a directory.",
      fix: [
        "Add one JSON-LD block to the site layout so it appears on every page.",
        "Fill name, url, logo, description, sameAs (your social and profile links) and address if you serve customers locally.",
        "Validate with the Rich Results test."
      ],
      code: {
        lang: "html",
        file: "<head> of your layout",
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
</script>`
      },
      effortMinutes: 20,
      impact: 4,
      confidence: 0.9,
      docs: "https://schema.org/Organization"
    });
  } else {
    const org = nodes.find((n) => typeof n?.["@type"] === "string" && /Organization|LocalBusiness|Store/.test(n["@type"]));
    const sameAs = org?.sameAs;
    if (!sameAs || (Array.isArray(sameAs) ? sameAs.length === 0 : !sameAs)) {
      out.push({
        id: "ai.schema-no-sameas",
        pillar: "ai",
        severity: "medium",
        title: "Your Organization schema has no sameAs links",
        evidence: "Organization schema is present but lists no sameAs profiles, which is how machines tie your site to your other accounts.",
        why: "sameAs is the cheapest way to stop a search engine treating your brand and your social profiles as unrelated entities.",
        fix: ["Add a sameAs array with your LinkedIn, X, Instagram, GitHub or Crunchbase URLs to the Organization block."],
        code: { lang: "json", body: `"sameAs": [
  "https://www.linkedin.com/company/your-handle",
  "https://x.com/your-handle"
]` },
        effortMinutes: 5,
        impact: 3,
        confidence: 0.9
      });
    }
  }
  const contentTypes = ["FAQPage", "Article", "BlogPosting", "Product", "HowTo", "Recipe", "Service", "Offer"];
  const hasContentSchema = contentTypes.some((t) => allTypes.has(t));
  if (!hasContentSchema) {
    out.push({
      id: "ai.no-content-schema",
      pillar: "ai",
      severity: "medium",
      title: "No page-level schema: nothing marks your pages as answers, products or articles",
      evidence: `Across ${ctx.pages.length} pages, none carries FAQPage, Article, Product or HowTo markup.`,
      why: "Answer engines lift the passage that is clearly marked as the answer. FAQ and Article markup is the difference between being quoted with a link and being ignored.",
      fix: [
        "Add FAQPage markup to any page that answers questions, and Product or Offer markup to every product page.",
        "Keep the marked-up text identical to the visible text."
      ],
      code: {
        lang: "html",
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
</script>`
      },
      effortMinutes: 30,
      impact: 4,
      confidence: 0.85,
      docs: "https://developers.google.com/search/docs/appearance/structured-data/faqpage"
    });
  }
  const avgWords = ctx.pages.length ? Math.round(ctx.pages.reduce((s, p) => s + p.words, 0) / ctx.pages.length) : 0;
  if (avgWords < 300 && ctx.pages.length > 0 && !(ctx.home.words < 300)) {
    out.push({
      id: "ai.thin-content",
      pillar: "ai",
      severity: "medium",
      title: `Pages average ${avgWords} words, so there is little for an engine to quote`,
      evidence: `Across ${ctx.pages.length} crawled pages the average is ${avgWords} words of visible text.`,
      why: "AI answers quote a sentence or two that answers the question outright. Thin pages give an engine nothing to lift, so the answer comes from a competitor with a fuller page.",
      fix: [
        "Give each important page a direct answer in the first 100 words.",
        "Add the specifics people ask about: prices, delivery, sizes, timelines, locations."
      ],
      effortMinutes: 60,
      impact: 3,
      confidence: 0.75
    });
  }
  if (!ctx.llms.found) {
    out.push({
      id: "ai.no-llms-txt",
      pillar: "ai",
      severity: "low",
      title: "No llms.txt",
      evidence: `A request to ${ctx.origin}/llms.txt returns HTTP ${ctx.llms.status}.`,
      why: "llms.txt is an emerging convention that gives AI tools a short map of your site and what matters. It is cheap to add and harmless if a crawler ignores it.",
      fix: ["Publish a plain-text llms.txt at the site root that links your key pages with one line each."],
      code: {
        lang: "txt",
        file: "/llms.txt",
        body: `# Your Business

> One sentence on what you do.

## Main pages
- [Products](${ctx.origin}/products): What we sell and prices
- [About](${ctx.origin}/about): Who we are
- [Contact](${ctx.origin}/contact): How to reach us
`
      },
      effortMinutes: 15,
      impact: 2,
      confidence: 0.6,
      docs: "https://llmstxt.org/"
    });
  }
  const noindexPages = ctx.pages.filter((p) => /noindex/i.test(p.parsed.meta["robots"] || ""));
  if (noindexPages.length) {
    out.push({
      id: "ai.noindex-pages",
      pillar: "ai",
      severity: "high",
      title: `${noindexPages.length} of ${ctx.pages.length} pages tell every crawler to stay out`,
      evidence: `These pages carry a robots meta tag with noindex: ${noindexPages.slice(0, 4).map((p) => p.path).join(", ")}.`,
      why: "noindex removes a page from Google and from AI answers. It is often left behind from a staging deploy.",
      fix: ["Remove the noindex meta tag from pages that should be found, and keep it only on thank-you and account pages."],
      effortMinutes: 10,
      impact: 4,
      confidence: 0.95,
      pages: noindexPages.map((p) => p.path)
    });
  }
  return out;
}

// src/engine/checks/search.ts
function listPaths(pages, max = 4) {
  return pages.slice(0, max).map((p) => p.path).join(", ") + (pages.length > max ? ` and ${pages.length - max} more` : "");
}
async function searchChecks(ctx) {
  const out = [];
  const pages = ctx.pages;
  const missingTitle = pages.filter((p) => !p.parsed.title);
  if (missingTitle.length) {
    out.push({
      id: "search.missing-title",
      pillar: "search",
      severity: "critical",
      title: `${missingTitle.length} page${missingTitle.length > 1 ? "s" : ""} with no title tag`,
      evidence: `No <title> found on: ${listPaths(missingTitle)}.`,
      why: "The title is the clickable headline in Google and the label an AI assistant reads first. Without it the search engine invents one from your body copy.",
      fix: ["Give every page a unique title of 50 to 60 characters: what it sells, then who it is for.", "Put the brand at the end, not the start."],
      code: { lang: "html", body: "<title>Handmade leather bags for daily carry | Your Brand</title>" },
      effortMinutes: 15,
      impact: 5,
      confidence: 1,
      pages: missingTitle.map((p) => p.path)
    });
  }
  const longTitles = pages.filter((p) => p.parsed.title && p.parsed.title.length > 65);
  if (longTitles.length) {
    out.push({
      id: "search.title-too-long",
      pillar: "search",
      severity: "medium",
      title: `${longTitles.length} title${longTitles.length > 1 ? "s are" : " is"} long enough to be cut off in Google`,
      evidence: longTitles.slice(0, 3).map((p) => `"${p.parsed.title}" is ${p.parsed.title.length} characters`).join("; ") + ". Google shows roughly 60.",
      why: "The part that gets cut is usually the part that says what you sell, so the result reads like a half sentence.",
      fix: ["Trim to 60 characters, front-loading the product and the benefit."],
      effortMinutes: 10,
      impact: 2,
      confidence: 0.95,
      pages: longTitles.map((p) => p.path)
    });
  }
  const titleMap = /* @__PURE__ */ new Map();
  for (const p of pages) {
    if (!p.parsed.title) continue;
    const key = p.parsed.title.toLowerCase().trim();
    titleMap.set(key, [...titleMap.get(key) ?? [], p]);
  }
  const dupTitles = [...titleMap.entries()].filter(([, ps]) => ps.length > 1);
  if (dupTitles.length) {
    out.push({
      id: "search.duplicate-titles",
      pillar: "search",
      severity: "high",
      title: `${dupTitles.length} title${dupTitles.length > 1 ? "s are" : " is"} shared by several pages`,
      evidence: dupTitles.slice(0, 3).map(([t, ps]) => `"${t}" appears on ${ps.length} pages`).join("; ") + ".",
      why: "Identical titles make pages compete with each other in search, and Google often picks the wrong one to show.",
      fix: ["Write a distinct title for each page that names the specific thing on it."],
      effortMinutes: 20,
      impact: 4,
      confidence: 0.95,
      pages: dupTitles.flatMap(([, ps]) => ps.map((p) => p.path)).slice(0, 8)
    });
  }
  const missingDesc = pages.filter((p) => !p.parsed.meta["description"]);
  if (missingDesc.length) {
    out.push({
      id: "search.missing-description",
      pillar: "search",
      severity: "medium",
      title: `${missingDesc.length} page${missingDesc.length > 1 ? "s have" : " has"} no meta description`,
      evidence: `No meta description on: ${listPaths(missingDesc)}.`,
      why: "Google writes its own snippet when you leave this blank, and it usually picks something odd like a cookie notice. The description is also what most AI tools show under a citation.",
      fix: ["Write 140 to 155 characters that say what the page offers and what to do next."],
      code: { lang: "html", body: '<meta name="description" content="Full-grain leather bags, hand-stitched in Jaipur, shipped across India in 3 days.">' },
      effortMinutes: 20,
      impact: 3,
      confidence: 1,
      pages: missingDesc.map((p) => p.path)
    });
  }
  const canonicals = pages.filter((p) => !p.parsed.tags.some((t) => t.name === "link" && (t.attrs.rel || "").toLowerCase() === "canonical"));
  if (canonicals.length && pages.length > 1) {
    out.push({
      id: "search.missing-canonical",
      pillar: "search",
      severity: "medium",
      title: `${canonicals.length} page${canonicals.length > 1 ? "s have" : " has"} no canonical tag`,
      evidence: `No rel="canonical" on: ${listPaths(canonicals)}.`,
      why: "Without a canonical, tracking parameters and www/non-www variants get indexed as separate pages and split whatever ranking you have.",
      fix: ["Add a self-referencing canonical to every page, using the absolute URL you want indexed."],
      code: { lang: "html", body: '<link rel="canonical" href="https://yourdomain.com/exact-path" />' },
      effortMinutes: 20,
      impact: 3,
      confidence: 0.9,
      pages: canonicals.map((p) => p.path)
    });
  }
  const badH1 = pages.filter((p) => {
    const h1s = p.parsed.tags.filter((t) => t.name === "h1");
    return h1s.length !== 1;
  });
  if (badH1.length) {
    const multiple = badH1.filter((p) => p.parsed.tags.filter((t) => t.name === "h1").length > 1);
    out.push({
      id: "search.h1-problem",
      pillar: "search",
      severity: "medium",
      title: multiple.length ? `${multiple.length} page${multiple.length > 1 ? "s have" : " has"} more than one H1` : `${badH1.length} page${badH1.length > 1 ? "s have" : " has"} no H1 heading`,
      evidence: badH1.slice(0, 3).map((p) => `${p.path}: ${p.parsed.tags.filter((t) => t.name === "h1").length} H1 tags`).join("; ") + ".",
      why: "The H1 is the page topic signal. Several H1s dilute it; none leaves the engine guessing which heading matters.",
      fix: ["Use exactly one H1 per page, matching the page intent, and demote the rest to H2."],
      effortMinutes: 15,
      impact: 2,
      confidence: 0.9,
      pages: badH1.map((p) => p.path)
    });
  }
  if (!ctx.robots.found) {
    out.push({
      id: "search.no-robots",
      pillar: "search",
      severity: "medium",
      title: "No robots.txt",
      evidence: `A request to ${ctx.origin}/robots.txt returns HTTP ${ctx.robots.status}.`,
      why: "robots.txt is where you tell crawlers what to skip and where your sitemap lives. Without it, crawlers wander into cart, search and account URLs.",
      fix: ["Publish a robots.txt that points at your sitemap and blocks the private paths."],
      code: { lang: "txt", file: "/robots.txt", body: `User-agent: *
Disallow: /cart/
Disallow: /account/
Disallow: /search/

Sitemap: ${ctx.origin}/sitemap.xml
` },
      effortMinutes: 5,
      impact: 3,
      confidence: 1
    });
  }
  if (!ctx.sitemap.found) {
    out.push({
      id: "search.no-sitemap",
      pillar: "search",
      severity: "high",
      title: "No readable sitemap",
      evidence: `Neither robots.txt nor ${ctx.origin}/sitemap.xml produced a usable sitemap (HTTP ${ctx.sitemap.status}).`,
      why: "A sitemap is how a new page gets found in hours instead of weeks, and it is the first thing an audit tool reads to know what you publish.",
      fix: ["Generate a sitemap that lists every public URL with a lastmod date, and declare it in robots.txt."],
      code: { lang: "txt", file: "/robots.txt", body: `Sitemap: ${ctx.origin}/sitemap.xml` },
      effortMinutes: 20,
      impact: 4,
      confidence: 1
    });
  } else if (ctx.sitemap.urls.length === 0) {
    out.push({
      id: "search.empty-sitemap",
      pillar: "search",
      severity: "high",
      title: "Your sitemap lists no pages",
      evidence: `${ctx.sitemap.url} responded but contained no <loc> URLs.`,
      why: "An empty sitemap tells crawlers you have nothing to index.",
      fix: ["Check that the sitemap generator is reading the right content source and republish it."],
      effortMinutes: 20,
      impact: 4,
      confidence: 1
    });
  }
  const internalLinks = [];
  for (const t of ctx.home.parsed.tags) {
    if (t.name !== "a" || !t.attrs.href) continue;
    const abs = resolveUrl(t.attrs.href, ctx.origin);
    if (abs && sameHost(abs, ctx.origin) && !internalLinks.includes(abs)) internalLinks.push(abs);
  }
  if (internalLinks.length < 5) {
    out.push({
      id: "search.few-internal-links",
      pillar: "search",
      severity: "medium",
      title: `Your homepage links to only ${internalLinks.length} of your own pages`,
      evidence: `We found ${internalLinks.length} distinct internal links on the homepage.`,
      why: "Internal links are how ranking and crawler attention move through a site. A homepage that links nowhere leaves your other pages stranded.",
      fix: ["Link your main sections from the homepage and from each page to related pages."],
      effortMinutes: 30,
      impact: 3,
      confidence: 0.9
    });
  }
  const sample2 = internalLinks.slice(0, 14);
  const linkResults = await mapLimit(sample2, 8, async (u) => ({ u, r: await head(u, 8e3) }));
  const broken = linkResults.filter((x) => x.r.status >= 400 || x.r.status === 0);
  if (broken.length) {
    out.push({
      id: "search.broken-links",
      pillar: "search",
      severity: "high",
      title: `${broken.length} internal link${broken.length > 1 ? "s are" : " is"} broken`,
      evidence: broken.slice(0, 4).map((b) => `${new URL(b.u).pathname} returns ${b.r.status || "no response"}`).join("; ") + ".",
      why: "A dead internal link wastes the crawler budget and drops a visitor on an error page. It is the cheapest fix on this list.",
      fix: ["Point each broken link at the live URL, or remove it.", "Re-run the audit to confirm every link answers 200."],
      effortMinutes: 20,
      impact: 3,
      confidence: 0.95,
      pages: broken.map((b) => new URL(b.u).pathname)
    });
  }
  const ogImage = ctx.home.parsed.meta["og:image"];
  const ogTitle = ctx.home.parsed.meta["og:title"];
  if (!ogImage || !ogTitle) {
    out.push({
      id: "search.weak-open-graph",
      pillar: "search",
      severity: "medium",
      title: !ogImage ? "No social preview image on the homepage" : "Incomplete social preview tags",
      evidence: !ogImage ? "og:image is missing, so every share on WhatsApp, LinkedIn, Slack or X shows a bare link or a random image." : `og:title is missing (og:image present).`,
      why: "Shared links are how a small brand gets passed around. A blank card cuts clicks on every share.",
      fix: ["Add og:title, og:description and a 1200x630 og:image to the site layout.", "Use a real screenshot or product photo, not a logo on white."],
      code: {
        lang: "html",
        body: `<meta property="og:title" content="Your page title" />
<meta property="og:description" content="One line that makes someone click." />
<meta property="og:image" content="${ctx.origin}/og.png" />
<meta name="twitter:card" content="summary_large_image" />`
      },
      effortMinutes: 20,
      impact: 3,
      confidence: 0.95
    });
  }
  if (ctx.home.redirects.length > 1) {
    out.push({
      id: "search.redirect-chain",
      pillar: "search",
      severity: "medium",
      title: `Your homepage takes ${ctx.home.redirects.length} redirects before it loads`,
      evidence: `Chain: ${ctx.home.redirects.map((r) => new URL(r).pathname || "/").join(" -> ")} -> ${new URL(ctx.home.finalUrl).pathname || "/"}.`,
      why: "Every hop adds latency before the first byte and leaks a little ranking signal. One redirect is normal, three is a misconfiguration.",
      fix: ["Point the first URL straight at the final one, in a single 301."],
      effortMinutes: 15,
      impact: 2,
      confidence: 0.9
    });
  }
  if (ctx.httpRedirect === 200) {
    out.push({
      id: "search.http-served",
      pillar: "search",
      severity: "high",
      title: "The site answers on plain http:// instead of redirecting",
      evidence: `http://${ctx.host}/ returned HTTP 200 rather than a redirect to https.`,
      why: "Two copies of every page compete in search, and visitors on the insecure version see a browser warning.",
      fix: ["Force a 301 from http to https at the edge or the web server."],
      effortMinutes: 15,
      impact: 4,
      confidence: 0.9
    });
  }
  if (!ctx.home.parsed.lang) {
    out.push({
      id: "search.no-lang",
      pillar: "search",
      severity: "low",
      title: "The html tag has no lang attribute",
      evidence: "<html> is missing a lang attribute.",
      why: "Screen readers and translation tools use it to pick pronunciation, and search engines use it for language targeting.",
      fix: ['Set lang on the html element, for example lang="en" or lang="hi".'],
      code: { lang: "html", body: '<html lang="en">' },
      effortMinutes: 2,
      impact: 1,
      confidence: 1
    });
  }
  if (!ctx.home.parsed.meta["viewport"]) {
    out.push({
      id: "search.no-viewport",
      pillar: "search",
      severity: "high",
      title: "No mobile viewport tag",
      evidence: 'The homepage has no <meta name="viewport">, so phones render the desktop layout zoomed out.',
      why: "Google indexes the mobile version of your site first, and a zoomed-out page is a bad first impression and a ranking problem.",
      fix: ["Add the standard viewport meta tag to the head."],
      code: { lang: "html", body: '<meta name="viewport" content="width=device-width, initial-scale=1" />' },
      effortMinutes: 5,
      impact: 4,
      confidence: 1
    });
  }
  return out;
}

// src/engine/checks/speed.ts
function fmtBytes(n) {
  if (!n || n <= 0) return "0 KB";
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}
function shortPath(u) {
  try {
    const url = new URL(u);
    const p = url.pathname;
    return p.length > 46 ? "..." + p.slice(-43) : p;
  } catch {
    return u;
  }
}
function speedChecks(ctx) {
  const out = [];
  const psi = ctx.psi;
  const lcp = psi?.lcp;
  const inp = psi?.inp;
  const cls = psi?.cls;
  const sourceWord = psi?.source === "field" ? "real visitors over the last 28 days" : "a lab test on a mid-range phone";
  if (typeof lcp === "number" && lcp > 0) {
    const secs = (lcp / 1e3).toFixed(1);
    if (lcp > 4e3) {
      out.push({
        id: "speed.lcp-poor",
        pillar: "speed",
        severity: "critical",
        title: `Your main content takes ${secs}s to appear`,
        evidence: `Largest Contentful Paint is ${secs}s, measured from ${sourceWord}. Google's "good" threshold is 2.5s.`,
        why: "This is the moment a visitor sees something useful. Past three seconds, a large share of phone visitors leave before they ever see what you sell.",
        fix: [
          "Find the largest element above the fold (usually the hero image or a big heading blocked by a font).",
          "Serve that image in WebP or AVIF at the size it is displayed, with width and height set, and preload it.",
          "Remove any script that blocks the first paint."
        ],
        code: { lang: "html", body: '<link rel="preload" as="image" href="/hero-1200.avif" fetchpriority="high" />' },
        effortMinutes: 45,
        impact: 5,
        confidence: 0.95,
        docs: "https://web.dev/articles/lcp"
      });
    } else if (lcp > 2500) {
      out.push({
        id: "speed.lcp-slow",
        pillar: "speed",
        severity: "high",
        title: `Main content appears in ${secs}s, past Google's threshold`,
        evidence: `Largest Contentful Paint is ${secs}s from ${sourceWord}. "Good" is 2.5s or less.`,
        why: "You are in the band where visitors still wait but are already deciding whether to trust the site.",
        fix: ["Compress and preload the hero image, and defer non-critical scripts."],
        effortMinutes: 30,
        impact: 4,
        confidence: 0.95,
        docs: "https://web.dev/articles/lcp"
      });
    }
  }
  if (typeof inp === "number" && inp > 200) {
    const ms = Math.round(inp);
    out.push({
      id: "speed.inp-slow",
      pillar: "speed",
      severity: inp > 500 ? "high" : "medium",
      title: `Taps take ${ms}ms to respond`,
      evidence: `Interaction to Next Paint is ${ms}ms from ${sourceWord}. "Good" is 200ms or less.`,
      why: "On a phone this is the difference between a page that feels instant and one that feels broken. Long tasks from third-party scripts are the usual cause.",
      fix: ["Load chat widgets, analytics and tag managers after interaction or on idle.", "Split long JavaScript tasks and remove libraries used on one section only."],
      effortMinutes: 60,
      impact: 4,
      confidence: 0.9,
      docs: "https://web.dev/articles/inp"
    });
  }
  if (typeof cls === "number" && cls > 0.1) {
    out.push({
      id: "speed.cls-shift",
      pillar: "speed",
      severity: cls > 0.25 ? "high" : "medium",
      title: `The page jumps while it loads (CLS ${cls.toFixed(2)})`,
      evidence: `Cumulative Layout Shift is ${cls.toFixed(2)}. "Good" is 0.1 or less.`,
      why: "Layout shifts make people tap the wrong thing, and Google counts the shift in ranking signals.",
      fix: ["Set explicit width and height on every image and embed.", "Reserve space for banners, fonts and late-loading widgets."],
      code: { lang: "html", body: '<img src="/photo.avif" width="1200" height="800" alt="..." />' },
      effortMinutes: 30,
      impact: 3,
      confidence: 0.9,
      docs: "https://web.dev/articles/cls"
    });
  }
  const timings = ctx.pages.map((p) => p.ms).filter((m) => m > 0).sort((a, b) => a - b);
  const medianMs = timings.length ? timings[Math.floor(timings.length / 2)] : 0;
  if (medianMs > 1200) {
    out.push({
      id: "speed.slow-server",
      pillar: "speed",
      severity: medianMs > 3e3 ? "high" : "medium",
      title: `Pages take ${(medianMs / 1e3).toFixed(1)}s to start arriving`,
      evidence: `Across ${timings.length} pages the median response was ${medianMs}ms, measured from our edge to yours, before a single image or script.`,
      why: "Everything else waits behind this. Server time is the part of performance you control, though some of this number is the distance between our server and yours.",
      fix: ["Cache the HTML at the edge, and check for slow database queries or upstream calls on the homepage."],
      effortMinutes: 60,
      impact: 3,
      confidence: 0.7
    });
  }
  const knownBytes = ctx.assets.filter((a) => a.bytes > 0);
  const totalWeight = knownBytes.reduce((s, a) => s + a.bytes, 0);
  const homeBytes = ctx.home.htmlBytes;
  if (totalWeight > 0) {
    const weight = totalWeight + homeBytes;
    if (weight > 25e5) {
      out.push({
        id: "speed.page-weight",
        pillar: "speed",
        severity: weight > 5e6 ? "high" : "medium",
        title: `The homepage loads ${fmtBytes(weight)}`,
        evidence: `${ctx.assets.length} assets measured: ${fmtBytes(weight)} total, of which ${fmtBytes(homeBytes)} is HTML. Heaviest: ${knownBytes.sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((a) => `${shortPath(a.url)} (${fmtBytes(a.bytes)})`).join(", ")}.`,
        why: "Page weight is paid for twice: once in download time on 4G, and again in the memory a mid-range Android has to spend parsing it.",
        fix: ["Cut the three heaviest assets first.", "Move images to a CDN that serves WebP/AVIF at the right size.", "Drop any library used by a single component."],
        effortMinutes: 90,
        impact: 4,
        confidence: 0.9
      });
    }
    const heavyImages = ctx.assets.filter((a) => a.kind === "image" && a.bytes > 4e5).sort((a, b) => b.bytes - a.bytes);
    if (heavyImages.length) {
      out.push({
        id: "speed.heavy-images",
        pillar: "speed",
        severity: heavyImages[0].bytes > 1e6 ? "high" : "medium",
        title: `${heavyImages.length} image${heavyImages.length > 1 ? "s are" : " is"} over 400 KB`,
        evidence: heavyImages.slice(0, 4).map((a) => `${shortPath(a.url)} is ${fmtBytes(a.bytes)} (${a.ext || "unknown"})`).join("; ") + ".",
        why: "A single unoptimised hero image is often the whole performance problem. Phones download it at full size no matter how small the screen.",
        fix: ["Re-export each at the displayed size in AVIF or WebP.", "Add srcset so phones get the small version.", "Keep product images under 150 KB."],
        code: { lang: "html", body: '<img src="/hero-800.avif" srcset="/hero-400.avif 400w, /hero-800.avif 800w, /hero-1600.avif 1600w" sizes="100vw" width="1600" height="900" alt="..." />' },
        effortMinutes: 40,
        impact: 4,
        confidence: 0.95
      });
    }
    const legacy = ctx.assets.filter((a) => a.kind === "image" && /^(jpe?g|png|gif)$/i.test(a.ext) && a.bytes > 15e4);
    if (legacy.length) {
      out.push({
        id: "speed.legacy-image-format",
        pillar: "speed",
        severity: "medium",
        title: `${legacy.length} image${legacy.length > 1 ? "s use" : " uses"} an old format`,
        evidence: `${legacy.slice(0, 3).map((a) => `${shortPath(a.url)} (.${a.ext}, ${fmtBytes(a.bytes)})`).join("; ")}.`,
        why: "WebP is typically 25 to 35 percent smaller than JPEG at the same quality, and AVIF more. Same picture, less weight.",
        fix: ["Convert to WebP or AVIF and keep the original as the fallback only where needed."],
        effortMinutes: 30,
        impact: 2,
        confidence: 0.85
      });
    }
    const noCompression = ctx.assets.filter((a) => (a.kind === "script" || a.kind === "style") && !a.encoding && a.bytes > 2048);
    if (noCompression.length) {
      out.push({
        id: "speed.no-compression",
        pillar: "speed",
        severity: "medium",
        title: `${noCompression.length} script or stylesheet file${noCompression.length > 1 ? "s are" : " is"} sent uncompressed`,
        evidence: noCompression.slice(0, 4).map((a) => `${shortPath(a.url)} (${fmtBytes(a.bytes)}, no content-encoding)`).join("; ") + ".",
        why: "Gzip or Brotli cuts text files by 70 percent or more. This is a server setting, not a code change.",
        fix: ["Enable Brotli (or gzip) for text/html, css, js, svg and json at the CDN or server."],
        effortMinutes: 15,
        impact: 3,
        confidence: 0.9
      });
    }
    const weakCache = ctx.assets.filter((a) => {
      if (a.kind === "other" || !a.bytes) return false;
      const m = (a.cacheControl || "").match(/max-age=(\d+)/i);
      return !m || parseInt(m[1], 10) < 86400;
    });
    if (weakCache.length >= 3) {
      out.push({
        id: "speed.weak-cache",
        pillar: "speed",
        severity: "medium",
        title: `${weakCache.length} static files are not cached for long`,
        evidence: `These carry no max-age or less than a day: ${weakCache.slice(0, 4).map((a) => shortPath(a.url)).join(", ")}.`,
        why: "Without a long cache, every repeat visit re-downloads the same files, and your CDN cannot absorb traffic spikes.",
        fix: ["Serve hashed filenames with Cache-Control: public, max-age=31536000, immutable."],
        code: { lang: "txt", body: "Cache-Control: public, max-age=31536000, immutable" },
        effortMinutes: 20,
        impact: 2,
        confidence: 0.85
      });
    }
  }
  const headEnd = ctx.home.parsed.tags.length;
  const blockingScripts = ctx.home.parsed.tags.filter((t) => {
    if (t.name !== "script" || !t.attrs.src) return false;
    return !("async" in t.attrs) && !("defer" in t.attrs) && !/module/.test(t.attrs.type || "");
  });
  const stylesheets = ctx.home.parsed.tags.filter((t) => t.name === "link" && (t.attrs.rel || "").toLowerCase().includes("stylesheet"));
  const blocking = blockingScripts.length + stylesheets.length;
  if (blocking > 2) {
    out.push({
      id: "speed.render-blocking",
      pillar: "speed",
      severity: blocking > 6 ? "high" : "medium",
      title: `${blocking} files block the first paint`,
      evidence: `${blockingScripts.length} script tags without async or defer, plus ${stylesheets.length} stylesheets, all in the head.`,
      why: "A blocking file in the head means the browser draws nothing until it has downloaded and parsed it.",
      fix: ["Add defer to scripts that are not needed for the first paint.", "Inline the small critical CSS and load the rest without blocking."],
      code: { lang: "html", body: '<script src="/app.js" defer></script>' },
      effortMinutes: 30,
      impact: 3,
      confidence: 0.85
    });
  }
  const thirdPartyHosts = /* @__PURE__ */ new Set();
  for (const a of ctx.assets) {
    if (!a.thirdParty) continue;
    try {
      thirdPartyHosts.add(new URL(a.url).hostname);
    } catch {
    }
  }
  if (thirdPartyHosts.size > 8) {
    out.push({
      id: "speed.third-party",
      pillar: "speed",
      severity: "medium",
      title: `${thirdPartyHosts.size} third-party domains load with your page`,
      evidence: `Third-party hosts include ${[...thirdPartyHosts].slice(0, 6).join(", ")}${thirdPartyHosts.size > 6 ? " and more" : ""}.`,
      why: "Each domain is another DNS lookup, TLS handshake and a script you do not control. They are the most common cause of slow interaction on phones.",
      fix: ["Remove the ones nobody uses.", "Load the rest after interaction, or through a single tag manager with a consent gate."],
      effortMinutes: 45,
      impact: 3,
      confidence: 0.85
    });
  }
  const imgs = ctx.home.parsed.tags.filter((t) => t.name === "img");
  const noDims = imgs.filter((t) => !(t.attrs.width && t.attrs.height) && !/aspect-ratio/i.test(t.attrs.style || ""));
  if (noDims.length >= 2) {
    out.push({
      id: "speed.images-no-dimensions",
      pillar: "speed",
      severity: "medium",
      title: `${noDims.length} images have no width and height, so the page jumps as they load`,
      evidence: `${noDims.length} of ${imgs.length} img tags on the homepage set neither width nor height, for example ${shortPath(noDims[0].attrs.src || "inline image")}.`,
      why: "The browser reserves no space for an image without dimensions, so everything below it shifts down when the image arrives. That shift is what Cumulative Layout Shift measures, and it makes people tap the wrong link.",
      fix: ["Add width and height attributes matching the real aspect ratio.", "Or set aspect-ratio in CSS on the image container."],
      code: { lang: "html", body: '<img src="/photo.avif" width="1200" height="800" alt="..." />' },
      effortMinutes: 30,
      impact: 3,
      confidence: 0.9
    });
  }
  const lazyCandidates = imgs.filter((t) => !("loading" in t.attrs) && !("fetchpriority" in t.attrs));
  if (imgs.length >= 6 && lazyCandidates.length >= 4) {
    out.push({
      id: "speed.no-lazy-loading",
      pillar: "speed",
      severity: "low",
      title: `${lazyCandidates.length} images load immediately, including ones far below the fold`,
      evidence: `Only ${imgs.length - lazyCandidates.length} of ${imgs.length} images on the homepage declare a loading strategy.`,
      why: "Images below the fold compete with the ones the visitor can actually see, and delay the first paint on a phone.",
      fix: ['Add loading="lazy" to every image that is not in the first screen, and fetchpriority="high" to the one that is.'],
      code: { lang: "html", body: '<img src="/photo.avif" loading="lazy" width="800" height="600" alt="..." />' },
      effortMinutes: 15,
      impact: 2,
      confidence: 0.85
    });
  }
  if (ctx.home.htmlBytes > 12e4) {
    out.push({
      id: "speed.large-html",
      pillar: "speed",
      severity: "medium",
      title: `The HTML itself is ${fmtBytes(ctx.home.htmlBytes)}`,
      evidence: `The homepage document is ${fmtBytes(ctx.home.htmlBytes)} before any asset is fetched.`,
      why: "A large document delays the first paint and usually means content is being inlined that should be fetched or rendered on the server.",
      fix: ["Move inline data to a JSON endpoint or an island that loads after paint.", "Check for inlined base64 images in the HTML."],
      effortMinutes: 45,
      impact: 2,
      confidence: 0.8
    });
  }
  if (psi?.error) {
    out.push({
      id: "speed.no-field-data",
      pillar: "speed",
      severity: "low",
      title: "Speed is measured from your files, not from visitor data",
      evidence: `Real-user field data needs a Google API key and enough traffic (${psi.error}). Every speed number here was measured from what your page actually serves.`,
      why: "Google only reports real-user data once a site has enough traffic, so a new or low-traffic site is judged on lab tests instead.",
      fix: ["Nothing to fix. Treat the measured file sizes and blocking counts as the source of truth until field data exists."],
      effortMinutes: 0,
      impact: 1,
      confidence: 1
    });
  }
  return out;
}

// src/engine/checks/trust.ts
function trustChecks(ctx) {
  const out = [];
  const h = ctx.home.headers;
  const html2 = ctx.home.parsed;
  if (!h["strict-transport-security"]) {
    out.push({
      id: "trust.no-hsts",
      pillar: "trust",
      severity: "medium",
      title: "No HSTS header",
      evidence: "strict-transport-security is absent from the homepage response.",
      why: "Without HSTS the first request of a visit can still travel over plain http, where it can be intercepted on public Wi-Fi.",
      fix: ["Send Strict-Transport-Security once you are sure every subdomain is https."],
      code: { lang: "txt", body: "Strict-Transport-Security: max-age=31536000; includeSubDomains" },
      effortMinutes: 10,
      impact: 2,
      confidence: 1
    });
  }
  const csp = h["content-security-policy"];
  if (!csp) {
    out.push({
      id: "trust.no-csp",
      pillar: "trust",
      severity: "medium",
      title: "No Content-Security-Policy",
      evidence: "content-security-policy is absent.",
      why: "CSP is the main defence that stops an injected script from stealing card details or session cookies. Every payment review asks about it.",
      fix: ["Start in report-only mode with a policy that lists your real script and image sources, then enforce it."],
      code: { lang: "txt", body: "Content-Security-Policy-Report-Only: default-src 'self'; img-src 'self' data: https:; script-src 'self'" },
      effortMinutes: 60,
      impact: 3,
      confidence: 0.95
    });
  }
  if (!h["x-content-type-options"]) {
    out.push({
      id: "trust.no-nosniff",
      pillar: "trust",
      severity: "low",
      title: "Missing X-Content-Type-Options: nosniff",
      evidence: "x-content-type-options is absent.",
      why: "Without nosniff a browser may treat an uploaded file as a script and run it.",
      fix: ["Add the header at the server or CDN."],
      code: { lang: "txt", body: "X-Content-Type-Options: nosniff" },
      effortMinutes: 5,
      impact: 1,
      confidence: 1
    });
  }
  const frameProtection = h["x-frame-options"] || csp && /frame-ancestors/i.test(csp);
  if (!frameProtection) {
    out.push({
      id: "trust.no-frame-protection",
      pillar: "trust",
      severity: "medium",
      title: "The site can be framed by any other site",
      evidence: "Neither x-frame-options nor a CSP frame-ancestors rule is present.",
      why: "Framing is how clickjacking works: your login or checkout is placed invisibly inside another page so a tap lands on your button.",
      fix: ["Send X-Frame-Options: SAMEORIGIN, or frame-ancestors in the CSP."],
      code: { lang: "txt", body: "X-Frame-Options: SAMEORIGIN" },
      effortMinutes: 10,
      impact: 2,
      confidence: 1
    });
  }
  const insecureResources = [];
  for (const t of html2.tags) {
    const ref = t.attrs.src || t.attrs.href || "";
    if (/^http:\/\//i.test(ref) && ctx.origin.startsWith("https://")) insecureResources.push(ref);
  }
  if (insecureResources.length) {
    out.push({
      id: "trust.mixed-content",
      pillar: "trust",
      severity: "high",
      title: `${insecureResources.length} resource${insecureResources.length > 1 ? "s load" : " loads"} over plain http on an https page`,
      evidence: insecureResources.slice(0, 4).join(", ") + ".",
      why: 'Browsers block or warn on mixed content. Chrome shows "Not secure" in the address bar, which kills trust at checkout.',
      fix: ["Change every http:// asset URL to https:// or a protocol-relative path.", "Check CSS files too: background images are a common miss."],
      effortMinutes: 20,
      impact: 4,
      confidence: 0.95
    });
  }
  const exposed = [];
  for (const [path, info] of Object.entries(ctx.probes)) {
    const isHtml = /text\/html/i.test(info.contentType);
    if (info.status === 200 && !isHtml) exposed.push(path);
  }
  if (exposed.length) {
    out.push({
      id: "trust.exposed-files",
      pillar: "trust",
      severity: "critical",
      title: `${exposed.length} private file${exposed.length > 1 ? "s are" : " is"} readable from the internet`,
      evidence: exposed.map((p) => `${p} answers 200 with a non-HTML content type`).join("; ") + ".",
      why: "An exposed .env leaks database passwords and API keys. An exposed .git directory lets anyone download your whole source history.",
      fix: ["Block dotfiles and config files at the server or CDN.", "Rotate any secret that was reachable, then confirm each path returns 403 or 404."],
      code: { lang: "txt", file: "nginx", body: "location ~ /\\.(env|git) { deny all; return 404; }" },
      effortMinutes: 30,
      impact: 5,
      confidence: 0.9,
      pages: exposed
    });
  }
  const setCookie = h["set-cookie"] || "";
  if (setCookie && !/secure/i.test(setCookie)) {
    out.push({
      id: "trust.cookie-flags",
      pillar: "trust",
      severity: "medium",
      title: "A cookie is set without the Secure flag",
      evidence: `Set-Cookie received: ${setCookie.slice(0, 90)}${setCookie.length > 90 ? "..." : ""}`,
      why: "Without Secure, the cookie can be sent over plain http; without HttpOnly, any injected script can read it.",
      fix: ["Set Secure, HttpOnly and SameSite=Lax on session cookies."],
      code: { lang: "txt", body: "Set-Cookie: session=...; Secure; HttpOnly; SameSite=Lax; Path=/" },
      effortMinutes: 15,
      impact: 3,
      confidence: 0.8
    });
  }
  const text = html2.text.toLowerCase();
  const linkRefs = html2.tags.filter((t) => t.name === "a").map((t) => (t.attrs.href || "").toLowerCase());
  const hasContact = linkRefs.some((l) => l.startsWith("mailto:") || l.startsWith("tel:")) || /\bcontact\b/.test(text);
  if (!hasContact) {
    out.push({
      id: "trust.no-contact",
      pillar: "trust",
      severity: "medium",
      title: "No visible way to contact you",
      evidence: "No mailto or tel link and no contact page link was found on the homepage.",
      why: "A visitor who cannot find a phone number or email assumes the business is not real, and leaves without telling you.",
      fix: ["Put a contact link in the header or footer, with a real email or phone number."],
      effortMinutes: 15,
      impact: 3,
      confidence: 0.8
    });
  }
  const hasPrivacy = linkRefs.some((l) => /privacy/.test(l)) || /privacy policy/.test(text);
  if (!hasPrivacy) {
    out.push({
      id: "trust.no-privacy",
      pillar: "trust",
      severity: "medium",
      title: "No privacy policy link",
      evidence: "No link to a privacy policy was found on the homepage.",
      why: "If you collect an email, a phone number or analytics, most jurisdictions require a privacy notice, and ad platforms reject accounts without one.",
      fix: ["Publish a short privacy page that names what you collect and how to have it deleted, and link it in the footer."],
      effortMinutes: 30,
      impact: 2,
      confidence: 0.75
    });
  }
  const hasCta = html2.tags.some((t) => {
    if (!["a", "button"].includes(t.name)) return false;
    const label = ((t.attrs["aria-label"] || "") + " " + (t.attrs.value || "")).toLowerCase();
    return /buy|shop|order|book|get|start|try|contact|enquir|quote|call|add to (cart|bag)|subscribe|sign up/.test(label);
  }) || /add to (cart|bag)|buy now|shop now|book now|get started|request a quote/.test(text);
  if (!hasCta) {
    out.push({
      id: "trust.no-cta",
      pillar: "trust",
      severity: "medium",
      title: "No clear next step on the homepage",
      evidence: "No button or link with an action label (buy, book, order, get a quote, contact) was found in the homepage HTML.",
      why: "Traffic without a next step is wasted. One obvious action per page is the difference between a visit and an enquiry.",
      fix: ["Add one primary button above the fold that says what happens next, and repeat it at the end of the page."],
      effortMinutes: 30,
      impact: 3,
      confidence: 0.7
    });
  }
  return out;
}

// src/engine/types.ts
var PILLAR_LABEL = {
  ai: "AI visibility",
  search: "Search",
  speed: "Speed",
  trust: "Trust"
};
var PILLAR_WEIGHT = {
  ai: 0.28,
  search: 0.3,
  speed: 0.24,
  trust: 0.18
};
var SEVERITY_PENALTY = {
  critical: 30,
  high: 16,
  medium: 8,
  low: 3
};

// src/engine/score.ts
function penalty(f) {
  return SEVERITY_PENALTY[f.severity] * (0.6 + 0.1 * Math.min(5, Math.max(1, f.impact))) * Math.max(0.3, Math.min(1, f.confidence));
}
function scorePillar(findings) {
  if (!findings.length) return 100;
  const sorted = [...findings].sort((a, b) => penalty(b) - penalty(a));
  let deduction = 0;
  sorted.forEach((f, i) => {
    const factor = i < 3 ? 1 : i < 6 ? 0.55 : 0.22;
    deduction += penalty(f) * factor;
  });
  deduction = Math.min(deduction, 93);
  return Math.max(7, Math.round(100 - deduction));
}
function shorten(s) {
  return s.length > 62 ? s.slice(0, 59).trimEnd() + "..." : s;
}
function pillarLine(pillar, score, findings) {
  const worst = [...findings].sort((a, b) => penalty(b) - penalty(a))[0];
  if (score >= 85) return pillar === "ai" ? "Readable by assistants" : "Nothing serious";
  if (score >= 65) return worst ? shorten(worst.title) : "Mostly fine";
  if (score >= 45) return worst ? shorten(worst.title) : "Needs work";
  return worst ? shorten(worst.title) : "Critical";
}
function buildPillars(findings) {
  const pillars = ["ai", "search", "speed", "trust"];
  return pillars.map((p) => {
    const pf = findings.filter((f) => f.pillar === p);
    const score = scorePillar(pf);
    return { pillar: p, label: PILLAR_LABEL[p], score, findings: pf, line: pillarLine(p, score, pf) };
  });
}
function overallScore(pillars) {
  let total = 0;
  let weight = 0;
  for (const p of pillars) {
    const w = PILLAR_WEIGHT[p.pillar];
    total += p.score * w;
    weight += w;
  }
  return Math.round(total / (weight || 1));
}
function rankFindings(findings, count = 3) {
  const eligible = findings.filter((f) => f.confidence >= 0.65 && f.severity !== "low");
  const scored = eligible.map((f) => ({
    f,
    value: f.impact * SEVERITY_PENALTY[f.severity] * f.confidence / (1 + f.effortMinutes / 40)
  })).sort((a, b) => b.value - a.value);
  const picked = [];
  const usedPillars = /* @__PURE__ */ new Set();
  for (const { f } of scored) {
    if (picked.length >= count) break;
    if (usedPillars.has(f.pillar) && scored.length > count * 2) continue;
    picked.push(f);
    usedPillars.add(f.pillar);
  }
  for (const { f } of scored) {
    if (picked.length >= count) break;
    if (!picked.includes(f)) picked.push(f);
  }
  return picked.slice(0, count);
}
function grade(score) {
  if (score >= 88) return "Solid";
  if (score >= 74) return "Holding up";
  if (score >= 58) return "Leaking";
  if (score >= 40) return "Losing customers";
  return "Critical";
}
function lower(s) {
  return s.charAt(0).toLowerCase() + s.slice(1);
}
function buildVerdict(score, pillars, top) {
  const weakest = [...pillars].sort((a, b) => a.score - b.score)[0];
  const totalMinutes = top.reduce((s, f) => s + f.effortMinutes, 0);
  const criticalCount = pillars.reduce((s, p) => s + p.findings.filter((f) => f.severity === "critical").length, 0);
  const headline = score >= 88 ? "Your site is in good shape, with a few leaks left." : score >= 74 ? "Your site holds up, but it is leaking in a few places." : score >= 58 ? "Your site is leaking customers in several places." : score >= 40 ? "Your site is losing customers in the places that matter most." : "Your site is leaking badly on every front.";
  const first = top[0];
  const parts = [];
  if (first) parts.push(`The costliest problem is ${lower(first.title)}.`);
  if (weakest && weakest.score < 65) parts.push(`${weakest.label} is your weakest pillar at ${weakest.score}/100.`);
  if (criticalCount > 0) parts.push(`${criticalCount} finding${criticalCount > 1 ? "s are" : " is"} critical.`);
  if (top.length) parts.push(`The ${top.length} fixes below take about ${totalMinutes} minutes and move the score the most.`);
  return { headline, verdict: parts.join(" ") };
}

// src/engine/run.ts
async function runAudit(input, opts = {}) {
  const started = Date.now();
  const onProgress = opts.onProgress ?? (() => {
  });
  const ctx = await buildContext(input, opts);
  onProgress("Ranking what matters most", 93);
  const findings = [
    ...aiChecks(ctx),
    ...await searchChecks(ctx),
    ...speedChecks(ctx),
    ...trustChecks(ctx)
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
    description: ctx.home.parsed.meta["description"] || "",
    tech: ctx.tech,
    psi: ctx.psi,
    robotsFound: ctx.robots.found,
    sitemapFound: ctx.sitemap.found,
    https: ctx.origin.startsWith("https://")
  };
  onProgress("Done", 100);
  return {
    id: opts.id ?? Math.random().toString(36).slice(2, 10),
    url: input,
    finalUrl: ctx.home.finalUrl,
    host: ctx.host,
    createdAt: (/* @__PURE__ */ new Date()).toISOString(),
    durationMs: Date.now() - started,
    score,
    grade: grade(score),
    verdict,
    headline,
    pillars,
    top,
    findings,
    facts
  };
}

// src/server/store.ts
var AUDIT_TTL = 1e3 * 60 * 60 * 6;
var MAX_AUDITS = 400;
var MemoryStore = class {
  audits = /* @__PURE__ */ new Map();
  waitlist = /* @__PURE__ */ new Map();
  async saveAudit(a) {
    this.audits.set(a.id, a);
    if (this.audits.size > MAX_AUDITS) {
      const oldest = [...this.audits.values()].sort((x, y) => x.createdAt.localeCompare(y.createdAt)).slice(0, 50);
      for (const o of oldest) this.audits.delete(o.id);
    }
  }
  async getAudit(id) {
    const hit = this.audits.get(id);
    if (!hit) return null;
    if (Date.now() - new Date(hit.createdAt).getTime() > AUDIT_TTL) return null;
    return hit;
  }
  async latestForHost(host, maxAgeMs) {
    let best = null;
    for (const a of this.audits.values()) {
      if (a.host !== host) continue;
      if (Date.now() - new Date(a.createdAt).getTime() > maxAgeMs) continue;
      if (!best || a.createdAt > best.createdAt) best = a;
    }
    return best;
  }
  async addWaitlist(e) {
    const key = e.email.trim().toLowerCase();
    const existing = this.waitlist.get(key);
    if (existing) {
      return { position: [...this.waitlist.keys()].indexOf(key) + 1, duplicate: true };
    }
    this.waitlist.set(key, e);
    return { position: this.waitlist.size, duplicate: false };
  }
  async allWaitlist() {
    return [...this.waitlist.values()];
  }
};
var FileStore = class extends MemoryStore {
  fs;
  dir;
  constructor(dir, fs) {
    super();
    this.fs = fs;
    this.dir = dir;
    try {
      this.fs.mkdirSync(dir, { recursive: true });
    } catch {
    }
    try {
      const rows = JSON.parse(this.fs.readFileSync(`${this.dir}/waitlist.json`, "utf8"));
      for (const e of rows) this.waitlist.set(e.email.trim().toLowerCase(), e);
    } catch {
    }
  }
  async saveAudit(a) {
    await super.saveAudit(a);
    try {
      this.fs.writeFileSync(`${this.dir}/audit-${a.id}.json`, JSON.stringify(a));
    } catch {
    }
  }
  async addWaitlist(e) {
    const out = await super.addWaitlist(e);
    try {
      this.fs.writeFileSync(`${this.dir}/waitlist.json`, JSON.stringify([...this.waitlist.values()], null, 1));
    } catch {
    }
    return out;
  }
};
function makeStore() {
  const proc = globalThis.process;
  if (proc?.getBuiltinModule) {
    try {
      const fs = proc.getBuiltinModule("node:fs");
      const dir = proc.env?.KRILLO_DATA_DIR || "/tmp/krillo-data";
      return new FileStore(dir, fs);
    } catch {
    }
  }
  return new MemoryStore();
}

// src/server/render.ts
var SITE = "https://krillo.tech";
function esc(s) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
function layout(o) {
  const preload = (o.preload ?? []).map((p) => `<link rel="preload" as="font" type="font/woff2" href="${p}" crossorigin>`).join("");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(o.title)}</title>
<meta name="description" content="${esc(o.description)}">
${o.canonical ? `<link rel="canonical" href="${o.canonical}">` : ""}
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
${o.jsonLd ? `<script type="application/ld+json">${o.jsonLd}</script>` : ""}
</head>
<body${o.bodyClass ? ` class="${o.bodyClass}"` : ""}>
${o.body}
<script src="/app.js" defer></script>
</body>
</html>`;
}
function header(active) {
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
function footer() {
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
function auditForm(id = "audit") {
  return `<form class="scan" id="${id}-form" novalidate>
    <div class="action">
      <span class="prefix" aria-hidden="true">https://</span>
      <input id="${id}-url" name="url" type="text" inputmode="url" autocomplete="url" autocapitalize="none" spellcheck="false" placeholder="yourdomain.com" aria-label="Your website address">
      <button class="go" type="submit" aria-label="Run the audit">&rarr;</button>
    </div>
  </form>
  <div class="err" id="${id}-err" role="alert"></div>`;
}
function pillarClass(score) {
  return score >= 75 ? "good" : score >= 45 ? "mid" : "bad";
}
function examplePanel(sample2) {
  if (!sample2) {
    return `<div class="panel"><div class="panel-head"><div><div class="lbl">Leak score</div><div class="score">--<small>/100</small></div></div>
      <div class="panel-right"><div class="host">waiting for a real audit</div></div></div>
      <p style="margin-top:18px;font-size:14px;color:var(--ink-2)">Run an audit above and the result appears here.</p></div>`;
  }
  const top = sample2.top.slice(0, 3);
  const fixes = top.map((f, i) => `<div class="fix"><span class="rank">${String(i + 1).padStart(2, "0")}</span>
    <div><b>${esc(f.title)}</b><span class="d">${esc(f.why.split(". ")[0])}.</span></div>
    <span class="tag">${f.effortMinutes} MIN</span></div>`).join("");
  const pillars = sample2.pillars.map((p) => `<div class="pillar"><div class="lbl">${p.label}</div>
    <div class="v ${pillarClass(p.score)}">${p.score}</div></div>`).join("");
  return `<div class="panel">
    <div class="panel-head">
      <div><div class="lbl">Leak score</div><div class="score">${sample2.score}<small>/100</small></div></div>
      <div class="panel-right"><div class="lbl">What the crawl returned</div>
        <div class="host">${sample2.findings.length} findings</div>
        <div class="sub">${sample2.facts.pagesCrawled} pages &middot; 38 checks</div></div>
    </div>
    <div class="ev-grid"><div class="pillars">${pillars}</div><div class="fixcol">${fixes}</div></div>
    <div class="panel-note">Live audit, not a mockup</div>
  </div>`;
}
var CHECKS = [
  {
    n: "01",
    h: "Can AI cite you?",
    p: "Whether ChatGPT, Claude, Perplexity and Google\u2019s AI crawlers can reach your pages, and whether the pages are shaped so an answer engine can quote them.",
    items: ["robots rules per AI crawler", "firewall response to bots", "Organization schema", "FAQ and Product schema", "llms.txt", "JavaScript-only content"]
  },
  {
    n: "02",
    h: "Will Google rank you?",
    p: "A real crawl of up to ten of your pages: the things that quietly remove a page from results, and the links that waste the crawl.",
    items: ["titles and duplicates", "meta descriptions", "canonicals", "H1 structure", "broken internal links", "sitemap and robots"]
  },
  {
    n: "03",
    h: "Will a phone stay?",
    p: "Measured, not guessed: the exact files your page ships, what blocks the first paint, and what a 4G phone pays for before it sees anything.",
    items: ["total page weight", "heaviest files", "render blocking", "image size and format", "compression", "third parties"]
  },
  {
    n: "04",
    h: "Does it look safe?",
    p: "The signals that decide whether a stranger enters a card number, plus the misconfigurations that leak your own files.",
    items: ["https enforcement", "HSTS and CSP", "exposed .env or .git", "mixed content", "contact and privacy", "a clear next step"]
  }
];
var PROOF = ["ChatGPT", "Claude", "Perplexity", "Google", "Bing", "PageSpeed Insights"];
var STEPS = [
  { n: "01", h: "Paste your address", p: "No account, no email, no card. One field and a button, and the crawl starts on our side.", img: "/img/shot-score.png", alt: "A Krillo report header showing a leak score of 81 out of 100 with four pillar readings" },
  { n: "02", h: "We crawl and measure", p: "Up to ten pages, every asset weighed, every AI crawler requested for real. About forty seconds.", img: "/img/shot-fix1.png", alt: "A Krillo finding card with the measured evidence and the fix" },
  { n: "03", h: "Fix in order", p: "Each finding carries the evidence, why it costs you money, the exact code and how long it takes.", img: "/img/shot-code.png", alt: "A copy-paste code block inside a Krillo finding" }
];
var FEATURES = [
  { tag: "AI visibility", photo: true, h: "Most sites cannot be quoted by an assistant, and never find out.", p: "We ask robots.txt per crawler, then request your homepage as GPTBot and as ClaudeBot and compare it with a browser. If a firewall answers them with an error or a challenge, you see it here: that is the failure no analytics dashboard shows. Then the parts that make a page quotable: Organization schema, page-level schema, llms.txt, and whether the words exist in the HTML at all.", img: "/img/photo-ai.webp", alt: "A hand holding a phone showing a conversation with an assistant", bullets: ["Per-crawler robots rules", "Real GPTBot and ClaudeBot requests", "Organization and FAQ schema", "Content that only exists after JavaScript"] },
  { tag: "Search", photo: false, h: "Four tags decide whether Google shows the page at all.", p: "Titles, descriptions, canonicals and H1s, checked across every page we crawl rather than the home page alone. Then the things that quietly waste your crawl: duplicate titles, broken internal links, an empty sitemap, a redirect chain, an http copy of the site still answering 200.", img: "/img/shot-card-search.png", alt: "A search finding in a real Krillo report, with the measured evidence and the fix", bullets: ["Duplicate and missing titles", "Canonical and indexability", "Broken internal links", "Sitemap and robots.txt"] },
  { tag: "Speed", photo: false, h: "Every asset weighed, not guessed.", p: "We fetch your page as a browser, then measure what it actually loads: total weight, the heaviest files by name, how many files block the first paint, which images ship at desktop size to a phone, which text assets are uncompressed, and which static files have no cache.", img: "/img/shot-card-speed.png", alt: "A speed finding in a real Krillo report showing how the numbers were measured", bullets: ["Page weight and heaviest files", "Render-blocking scripts and CSS", "Image size, format and dimensions", "Compression and cache headers"] },
  { tag: "Trust", photo: false, h: "The signals that decide whether a stranger types a card number.", p: "HTTPS enforced with no http copy, HSTS and CSP present, no mixed content, no readable .env or .git directory, cookies with the right flags, a contact route and a privacy page that exists. Small things individually; together they are the difference between a browser warning and a checkout.", img: "/img/shot-card-trust.png", alt: "A trust finding in a real Krillo report, with the measured evidence and the fix", bullets: ["HTTPS and HSTS", "CSP and frame protection", "Exposed config files", "Contact and privacy"] }
];
var FAQ = [
  { q: "What exactly does Krillo check?", a: "Four things: whether AI crawlers can read and quote you, whether Google can rank each page, what the page actually loads on a phone, and the security and trust signals that decide whether a visitor buys. Thirty-eight checks in total, each with the evidence behind it." },
  { q: "Does it crawl my whole site?", a: "It reads your sitemap and crawls up to ten pages across different paths, then checks the whole site for robots.txt, sitemap health and cross-page problems like duplicate titles. A full crawl of every URL is what the monitoring plan adds later." },
  { q: "Do I need an account or a card?", a: "No. Paste a domain and the audit runs. No signup, no email, no payment. Reports stay live for six hours so you can share the link." },
  { q: "Can it see my real Core Web Vitals?", a: "When a PageSpeed Insights key is configured, yes: LCP, INP and CLS from real Chrome users. Without it, every speed number comes from what your page actually serves, measured directly, and the report says which one it is using." },
  { q: "What do you store?", a: "The address you submitted, the findings we produced and the time, so a report link keeps working for six hours. If you join the waitlist, your email and the site you named. Nothing else, and no third-party trackers." },
  { q: "Will it fix the site for me?", a: "No. It tells you what to change, in what order, with the exact code or server setting for each one. The three at the top are usually under an hour of work in total." }
];
function featureRow(f, i) {
  const flip = i % 2 === 1 ? " flip" : "";
  const fig = f.photo ? `<figure class="feature-shot photo"><img src="${f.img}" alt="${f.alt}" loading="lazy" decoding="async"></figure>` : `<figure class="feature-shot"><img src="${f.img}" alt="${f.alt}" loading="lazy" decoding="async"><figcaption>From a real Krillo report</figcaption></figure>`;
  return `<div class="feature${flip}">
    <div class="feature-copy">
      <div class="lbl">${f.tag}</div>
      <h3>${f.h}</h3>
      <p>${f.p}</p>
      <ul class="checks">${f.bullets.map((b) => `<li>${b}</li>`).join("")}</ul>
    </div>
    ${fig}
  </div>`;
}
function pageHome(sample2) {
  const cards = CHECKS.map((c) => `<div class="cell"><div class="num">${c.n}</div><h3>${c.h}</h3><p>${c.p}</p>
    <ul>${c.items.map((i) => `<li>${i}</li>`).join("")}</ul></div>`).join("");
  const steps = STEPS.map((s) => `<div class="step-card">
    <div class="step-num">${s.n}</div>
    <h3>${s.h}</h3>
    <p>${s.p}</p>
  </div>`).join("");
  const faq = FAQ.map((f) => `<details class="faq-item"><summary>${f.q}<span class="caret">&rsaquo;</span></summary><p>${f.a}</p></details>`).join("");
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
      <div class="lbl">A real audit of ${sample2 ? esc(sample2.host) : "www.krillo.tech"} &middot; ${sample2 ? sample2.facts.pagesCrawled : 5} pages</div>
    </div>
    ${examplePanel(sample2)}
  </div>
</section>

<section class="proof"><div class="wrap">
  <div class="proof-row">${PROOF.map((p) => `<span>${p}</span>`).join("")}</div>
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
  ${FEATURES.map(featureRow).join("")}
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
    title: "Krillo \u2014 find what your site is leaking",
    description: "Krillo audits your site for the three things that cost you money: pages AI assistants cannot cite, pages Google will not rank, and pages visitors abandon. Free, 40 seconds, no signup.",
    canonical: SITE + "/",
    body,
    preload: ["/fonts/inter-tight-500.woff2", "/fonts/instrument-serif-400-italic.woff2"],
    jsonLd: JSON.stringify({
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "Organization",
          name: "Krillo",
          url: SITE,
          logo: SITE + "/og.png",
          description: "Website audits that rank every problem by what it costs you, including whether AI answer engines can read and cite your site.",
          email: "hello@krillo.tech"
        },
        { "@type": "WebSite", name: "Krillo", url: SITE },
        {
          "@type": "SoftwareApplication",
          name: "Krillo",
          applicationCategory: "BusinessApplication",
          operatingSystem: "Web",
          offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
          description: "Site-wide audit covering AI visibility, search, speed and trust, with prioritised fixes."
        },
        { "@type": "FAQPage", mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })) }
      ]
    })
  });
}
function pageReportShell(opts) {
  const body = `${header()}
<main>
<div class="report-head"><div class="wrap">
  <div class="rep-top">
    <div>
      <div class="lbl">Krillo report</div>
      <h1 class="rep-host" id="rep-host">${opts.host ? esc(opts.host) : "Auditing..."}</h1>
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
    title: opts.host ? `Audit report for ${opts.host} \u2014 Krillo` : "Audit report \u2014 Krillo",
    description: "A Krillo audit: what is leaking, what it costs, and the fixes ranked by impact.",
    canonical: SITE + "/r",
    body,
    preload: ["/fonts/inter-tight-500.woff2"]
  });
}
function pagePrivacy() {
  const body = `${header()}<main><section class="band"><div class="wrap" style="max-width:760px">
  <div class="lbl">Privacy</div>
  <h2 class="h2" style="margin-top:10px">What Krillo stores</h2>
  <p class="sub">An audit needs no account and sets no advertising cookies. We keep the address you submitted, the findings we produced from it, and the time, so a report link keeps working for six hours.</p>
  <p class="sub">If you join the waitlist we store the email address you typed, the site you named and what you asked us to watch. Nothing else. Ask us to delete it at <a href="mailto:hello@krillo.tech" style="text-decoration:underline">hello@krillo.tech</a> and it goes.</p>
  <p class="sub">We do not sell data, we do not run third-party trackers, and we do not put a pixel in the report you share.</p>
</div></section></main>${footer()}`;
  return layout({ title: "Privacy \u2014 Krillo", description: "What Krillo stores when you run an audit or join the waitlist.", canonical: SITE + "/privacy", body });
}
function page404() {
  const body = `${header()}<main><section class="band"><div class="wrap center" style="padding-block:40px">
  <div class="lbl">404</div>
  <h2 class="h2" style="margin:12px auto 0">That page is not here.</h2>
  <p class="sub" style="margin:12px auto 0">The report link may have expired. Audits stay live for six hours.</p>
  <p style="margin-top:22px"><a class="btn" href="/">Run a new audit</a></p>
</div></section></main>${footer()}`;
  return layout({ title: "Not found \u2014 Krillo", description: "That page does not exist.", body });
}

// src/server/sample.json
var sample_default = { id: "y8llo7ff", url: "https://krillo.tech", host: "www.krillo.tech", createdAt: "2026-12-12T13:10:14.140Z", durationMs: 1511, score: 81, grade: "Holding up", verdict: "The costliest problem is 1 title is shared by several pages. The 3 fixes below take about 55 minutes and move the score the most.", headline: "Your site holds up, but it is leaking in a few places.", pillars: [{ pillar: "ai", label: "AI visibility", score: 73, findings: [{ id: "ai.no-organization-schema", pillar: "ai", severity: "high", title: "No Organization schema, so machines have no facts about your business", evidence: "None of the 5 pages crawled carries Organization or LocalBusiness structured data (JSON-LD types found: none).", why: "Search engines and AI assistants use Organization schema to confirm who you are, what you are called and where you are. Without it they guess, and often attribute your content to a competitor or a directory.", fix: ["Add one JSON-LD block to the site layout so it appears on every page.", "Fill name, url, logo, description, sameAs (your social and profile links) and address if you serve customers locally.", "Validate with the Rich Results test."], code: { lang: "html", file: "<head> of your layout", body: '<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "Your Business Name",\n  "url": "https://www.krillo.tech",\n  "logo": "https://www.krillo.tech/logo.png",\n  "description": "One sentence on what you sell and to whom.",\n  "sameAs": [\n    "https://www.linkedin.com/company/your-handle",\n    "https://x.com/your-handle"\n  ]\n}\n</script>' }, effortMinutes: 20, impact: 4, confidence: 0.9, docs: "https://schema.org/Organization" }, { id: "ai.no-content-schema", pillar: "ai", severity: "medium", title: "No page-level schema: nothing marks your pages as answers, products or articles", evidence: "Across 5 pages, none carries FAQPage, Article, Product or HowTo markup.", why: "Answer engines lift the passage that is clearly marked as the answer. FAQ and Article markup is the difference between being quoted with a link and being ignored.", fix: ["Add FAQPage markup to any page that answers questions, and Product or Offer markup to every product page.", "Keep the marked-up text identical to the visible text."], code: { lang: "html", body: '<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "FAQPage",\n  "mainEntity": [{\n    "@type": "Question",\n    "name": "How long does delivery take?",\n    "acceptedAnswer": { "@type": "Answer", "text": "Two to four working days across India." }\n  }]\n}\n</script>' }, effortMinutes: 30, impact: 4, confidence: 0.85, docs: "https://developers.google.com/search/docs/appearance/structured-data/faqpage" }, { id: "ai.thin-content", pillar: "ai", severity: "medium", title: "Pages average 162 words, so there is little for an engine to quote", evidence: "Across 5 crawled pages the average is 162 words of visible text.", why: "AI answers quote a sentence or two that answers the question outright. Thin pages give an engine nothing to lift, so the answer comes from a competitor with a fuller page.", fix: ["Give each important page a direct answer in the first 100 words.", "Add the specifics people ask about: prices, delivery, sizes, timelines, locations."], effortMinutes: 60, impact: 3, confidence: 0.75 }, { id: "ai.no-llms-txt", pillar: "ai", severity: "low", title: "No llms.txt", evidence: "A request to https://www.krillo.tech/llms.txt returns HTTP 404.", why: "llms.txt is an emerging convention that gives AI tools a short map of your site and what matters. It is cheap to add and harmless if a crawler ignores it.", fix: ["Publish a plain-text llms.txt at the site root that links your key pages with one line each."], code: { lang: "txt", file: "/llms.txt", body: "# Your Business\n\n> One sentence on what you do.\n\n## Main pages\n- [Products](https://www.krillo.tech/products): What we sell and prices\n- [About](https://www.krillo.tech/about): Who we are\n- [Contact](https://www.krillo.tech/contact): How to reach us\n" }, effortMinutes: 15, impact: 2, confidence: 0.6, docs: "https://llmstxt.org/" }], line: "No Organization schema, so machines have no facts about you..." }, { pillar: "search", label: "Search", score: 71, findings: [{ id: "search.duplicate-titles", pillar: "search", severity: "high", title: "1 title is shared by several pages", evidence: '"krillo | website audit tool" appears on 5 pages.', why: "Identical titles make pages compete with each other in search, and Google often picks the wrong one to show.", fix: ["Write a distinct title for each page that names the specific thing on it."], effortMinutes: 20, impact: 4, confidence: 0.95, pages: ["/", "/", "/sample", "/login", "/login"] }, { id: "search.missing-canonical", pillar: "search", severity: "medium", title: "5 pages have no canonical tag", evidence: 'No rel="canonical" on: /, /, /sample, /login and 1 more.', why: "Without a canonical, tracking parameters and www/non-www variants get indexed as separate pages and split whatever ranking you have.", fix: ["Add a self-referencing canonical to every page, using the absolute URL you want indexed."], code: { lang: "html", body: '<link rel="canonical" href="https://yourdomain.com/exact-path" />' }, effortMinutes: 20, impact: 3, confidence: 0.9, pages: ["/", "/", "/sample", "/login", "/login"] }, { id: "search.weak-open-graph", pillar: "search", severity: "medium", title: "No social preview image on the homepage", evidence: "og:image is missing, so every share on WhatsApp, LinkedIn, Slack or X shows a bare link or a random image.", why: "Shared links are how a small brand gets passed around. A blank card cuts clicks on every share.", fix: ["Add og:title, og:description and a 1200x630 og:image to the site layout.", "Use a real screenshot or product photo, not a logo on white."], code: { lang: "html", body: '<meta property="og:title" content="Your page title" />\n<meta property="og:description" content="One line that makes someone click." />\n<meta property="og:image" content="https://www.krillo.tech/og.png" />\n<meta name="twitter:card" content="summary_large_image" />' }, effortMinutes: 20, impact: 3, confidence: 0.95 }], line: "1 title is shared by several pages" }, { pillar: "speed", label: "Speed", score: 98, findings: [{ id: "speed.no-field-data", pillar: "speed", severity: "low", title: "Speed is measured from your files, not from visitor data", evidence: "Real-user field data needs a Google API key and enough traffic (no-api-key). Every speed number here was measured from what your page actually serves.", why: "Google only reports real-user data once a site has enough traffic, so a new or low-traffic site is judged on lab tests instead.", fix: ["Nothing to fix. Treat the measured file sizes and blocking counts as the source of truth until field data exists."], effortMinutes: 0, impact: 1, confidence: 1 }], line: "Nothing serious" }, { pillar: "trust", label: "Trust", score: 87, findings: [{ id: "trust.no-csp", pillar: "trust", severity: "medium", title: "No Content-Security-Policy", evidence: "content-security-policy is absent.", why: "CSP is the main defence that stops an injected script from stealing card details or session cookies. Every payment review asks about it.", fix: ["Start in report-only mode with a policy that lists your real script and image sources, then enforce it."], code: { lang: "txt", body: "Content-Security-Policy-Report-Only: default-src 'self'; img-src 'self' data: https:; script-src 'self'" }, effortMinutes: 60, impact: 3, confidence: 0.95 }, { id: "trust.no-contact", pillar: "trust", severity: "medium", title: "No visible way to contact you", evidence: "No mailto or tel link and no contact page link was found on the homepage.", why: "A visitor who cannot find a phone number or email assumes the business is not real, and leaves without telling you.", fix: ["Put a contact link in the header or footer, with a real email or phone number."], effortMinutes: 15, impact: 3, confidence: 0.8 }], line: "Nothing serious" }], top: [{ id: "search.duplicate-titles", pillar: "search", severity: "high", title: "1 title is shared by several pages", evidence: '"krillo | website audit tool" appears on 5 pages.', why: "Identical titles make pages compete with each other in search, and Google often picks the wrong one to show.", fix: ["Write a distinct title for each page that names the specific thing on it."], effortMinutes: 20, impact: 4, confidence: 0.95, pages: ["/", "/", "/sample", "/login", "/login"] }, { id: "ai.no-organization-schema", pillar: "ai", severity: "high", title: "No Organization schema, so machines have no facts about your business", evidence: "None of the 5 pages crawled carries Organization or LocalBusiness structured data (JSON-LD types found: none).", why: "Search engines and AI assistants use Organization schema to confirm who you are, what you are called and where you are. Without it they guess, and often attribute your content to a competitor or a directory.", fix: ["Add one JSON-LD block to the site layout so it appears on every page.", "Fill name, url, logo, description, sameAs (your social and profile links) and address if you serve customers locally.", "Validate with the Rich Results test."], code: { lang: "html", file: "<head> of your layout", body: '<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "Your Business Name",\n  "url": "https://www.krillo.tech",\n  "logo": "https://www.krillo.tech/logo.png",\n  "description": "One sentence on what you sell and to whom.",\n  "sameAs": [\n    "https://www.linkedin.com/company/your-handle",\n    "https://x.com/your-handle"\n  ]\n}\n</script>' }, effortMinutes: 20, impact: 4, confidence: 0.9, docs: "https://schema.org/Organization" }, { id: "trust.no-contact", pillar: "trust", severity: "medium", title: "No visible way to contact you", evidence: "No mailto or tel link and no contact page link was found on the homepage.", why: "A visitor who cannot find a phone number or email assumes the business is not real, and leaves without telling you.", fix: ["Put a contact link in the header or footer, with a real email or phone number."], effortMinutes: 15, impact: 3, confidence: 0.8 }], findings: [{ id: "ai.no-organization-schema", pillar: "ai", severity: "high", title: "No Organization schema, so machines have no facts about your business", evidence: "None of the 5 pages crawled carries Organization or LocalBusiness structured data (JSON-LD types found: none).", why: "Search engines and AI assistants use Organization schema to confirm who you are, what you are called and where you are. Without it they guess, and often attribute your content to a competitor or a directory.", fix: ["Add one JSON-LD block to the site layout so it appears on every page.", "Fill name, url, logo, description, sameAs (your social and profile links) and address if you serve customers locally.", "Validate with the Rich Results test."], code: { lang: "html", file: "<head> of your layout", body: '<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "Organization",\n  "name": "Your Business Name",\n  "url": "https://www.krillo.tech",\n  "logo": "https://www.krillo.tech/logo.png",\n  "description": "One sentence on what you sell and to whom.",\n  "sameAs": [\n    "https://www.linkedin.com/company/your-handle",\n    "https://x.com/your-handle"\n  ]\n}\n</script>' }, effortMinutes: 20, impact: 4, confidence: 0.9, docs: "https://schema.org/Organization" }, { id: "ai.no-content-schema", pillar: "ai", severity: "medium", title: "No page-level schema: nothing marks your pages as answers, products or articles", evidence: "Across 5 pages, none carries FAQPage, Article, Product or HowTo markup.", why: "Answer engines lift the passage that is clearly marked as the answer. FAQ and Article markup is the difference between being quoted with a link and being ignored.", fix: ["Add FAQPage markup to any page that answers questions, and Product or Offer markup to every product page.", "Keep the marked-up text identical to the visible text."], code: { lang: "html", body: '<script type="application/ld+json">\n{\n  "@context": "https://schema.org",\n  "@type": "FAQPage",\n  "mainEntity": [{\n    "@type": "Question",\n    "name": "How long does delivery take?",\n    "acceptedAnswer": { "@type": "Answer", "text": "Two to four working days across India." }\n  }]\n}\n</script>' }, effortMinutes: 30, impact: 4, confidence: 0.85, docs: "https://developers.google.com/search/docs/appearance/structured-data/faqpage" }, { id: "ai.thin-content", pillar: "ai", severity: "medium", title: "Pages average 162 words, so there is little for an engine to quote", evidence: "Across 5 crawled pages the average is 162 words of visible text.", why: "AI answers quote a sentence or two that answers the question outright. Thin pages give an engine nothing to lift, so the answer comes from a competitor with a fuller page.", fix: ["Give each important page a direct answer in the first 100 words.", "Add the specifics people ask about: prices, delivery, sizes, timelines, locations."], effortMinutes: 60, impact: 3, confidence: 0.75 }, { id: "ai.no-llms-txt", pillar: "ai", severity: "low", title: "No llms.txt", evidence: "A request to https://www.krillo.tech/llms.txt returns HTTP 404.", why: "llms.txt is an emerging convention that gives AI tools a short map of your site and what matters. It is cheap to add and harmless if a crawler ignores it.", fix: ["Publish a plain-text llms.txt at the site root that links your key pages with one line each."], code: { lang: "txt", file: "/llms.txt", body: "# Your Business\n\n> One sentence on what you do.\n\n## Main pages\n- [Products](https://www.krillo.tech/products): What we sell and prices\n- [About](https://www.krillo.tech/about): Who we are\n- [Contact](https://www.krillo.tech/contact): How to reach us\n" }, effortMinutes: 15, impact: 2, confidence: 0.6, docs: "https://llmstxt.org/" }, { id: "search.duplicate-titles", pillar: "search", severity: "high", title: "1 title is shared by several pages", evidence: '"krillo | website audit tool" appears on 5 pages.', why: "Identical titles make pages compete with each other in search, and Google often picks the wrong one to show.", fix: ["Write a distinct title for each page that names the specific thing on it."], effortMinutes: 20, impact: 4, confidence: 0.95, pages: ["/", "/", "/sample", "/login", "/login"] }, { id: "search.missing-canonical", pillar: "search", severity: "medium", title: "5 pages have no canonical tag", evidence: 'No rel="canonical" on: /, /, /sample, /login and 1 more.', why: "Without a canonical, tracking parameters and www/non-www variants get indexed as separate pages and split whatever ranking you have.", fix: ["Add a self-referencing canonical to every page, using the absolute URL you want indexed."], code: { lang: "html", body: '<link rel="canonical" href="https://yourdomain.com/exact-path" />' }, effortMinutes: 20, impact: 3, confidence: 0.9, pages: ["/", "/", "/sample", "/login", "/login"] }, { id: "search.weak-open-graph", pillar: "search", severity: "medium", title: "No social preview image on the homepage", evidence: "og:image is missing, so every share on WhatsApp, LinkedIn, Slack or X shows a bare link or a random image.", why: "Shared links are how a small brand gets passed around. A blank card cuts clicks on every share.", fix: ["Add og:title, og:description and a 1200x630 og:image to the site layout.", "Use a real screenshot or product photo, not a logo on white."], code: { lang: "html", body: '<meta property="og:title" content="Your page title" />\n<meta property="og:description" content="One line that makes someone click." />\n<meta property="og:image" content="https://www.krillo.tech/og.png" />\n<meta name="twitter:card" content="summary_large_image" />' }, effortMinutes: 20, impact: 3, confidence: 0.95 }, { id: "speed.no-field-data", pillar: "speed", severity: "low", title: "Speed is measured from your files, not from visitor data", evidence: "Real-user field data needs a Google API key and enough traffic (no-api-key). Every speed number here was measured from what your page actually serves.", why: "Google only reports real-user data once a site has enough traffic, so a new or low-traffic site is judged on lab tests instead.", fix: ["Nothing to fix. Treat the measured file sizes and blocking counts as the source of truth until field data exists."], effortMinutes: 0, impact: 1, confidence: 1 }, { id: "trust.no-csp", pillar: "trust", severity: "medium", title: "No Content-Security-Policy", evidence: "content-security-policy is absent.", why: "CSP is the main defence that stops an injected script from stealing card details or session cookies. Every payment review asks about it.", fix: ["Start in report-only mode with a policy that lists your real script and image sources, then enforce it."], code: { lang: "txt", body: "Content-Security-Policy-Report-Only: default-src 'self'; img-src 'self' data: https:; script-src 'self'" }, effortMinutes: 60, impact: 3, confidence: 0.95 }, { id: "trust.no-contact", pillar: "trust", severity: "medium", title: "No visible way to contact you", evidence: "No mailto or tel link and no contact page link was found on the homepage.", why: "A visitor who cannot find a phone number or email assumes the business is not real, and leaves without telling you.", fix: ["Put a contact link in the header or footer, with a real email or phone number."], effortMinutes: 15, impact: 3, confidence: 0.8 }], facts: { pagesFound: 5, pagesCrawled: 5, assetsScanned: 11, totalWeight: 54610, title: "Krillo | Website Audit Tool", description: "Mission-critical website audits with exact fixes.", tech: ["Next.js", "Vercel"], psi: { source: "lab", error: "no-api-key" }, robotsFound: true, sitemapFound: true, https: true } };

// src/server/index.ts
var SITE2 = "https://krillo.tech";
var store = makeStore();
var sample = sample_default;
var jobs = /* @__PURE__ */ new Map();
var rate = /* @__PURE__ */ new Map();
function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
  });
}
function html(body, status = 200) {
  return new Response(body, {
    status,
    headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=0, must-revalidate" }
  });
}
function newId() {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 12);
}
function clientIp(req) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}
function allow(ip) {
  const now = Date.now();
  const entry = rate.get(ip);
  if (!entry || entry.reset < now) {
    rate.set(ip, { count: 1, reset: now + 10 * 60 * 1e3 });
    return true;
  }
  if (entry.count >= 8) return false;
  entry.count += 1;
  return true;
}
async function startJob(rawUrl, bg) {
  const normalized = normalizeInput(rawUrl);
  const host = new URL(normalized).hostname;
  const cached = await store.latestForHost(host, 15 * 60 * 1e3);
  if (cached) {
    jobs.set(cached.id, { status: "done", step: "Done", pct: 100, result: cached.result, started: Date.now() });
    return { id: cached.id, cached: true };
  }
  const jobId = newId();
  const job = { status: "running", step: "Queued", pct: 2, started: Date.now() };
  jobs.set(jobId, job);
  const work = (async () => {
    try {
      const result = await runAudit(normalized, {
        id: jobId,
        onProgress: (step, pct) => {
          job.step = step;
          job.pct = pct;
        }
      });
      job.status = "done";
      job.result = result;
      job.step = "Done";
      job.pct = 100;
      await store.saveAudit({ id: jobId, host: result.host, url: result.finalUrl, createdAt: result.createdAt, result });
    } catch (err) {
      job.status = "error";
      job.error = err instanceof Error ? err.message : "Audit failed";
    }
    for (const [k, v] of jobs) if (Date.now() - v.started > 30 * 60 * 1e3) jobs.delete(k);
  })();
  bg(work);
  return { id: jobId };
}
async function handle(req, ctx = {}) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const bg = ctx.waitUntil ?? ((p) => {
  });
  if (req.method === "GET" && path === "/") return html(pageHome(sample));
  if (req.method === "GET" && path === "/sample") {
    const shell = pageReportShell({ host: sample.host });
    return html(shell.replace(
      '<script id="report-seed" type="application/json">{"id":null,"host":"',
      `<script id="report-seed" type="application/json">{"sample":${JSON.stringify(sample).replace(/</g, "\\u003c")},"id":null,"host":"`
    ));
  }
  if (req.method === "GET" && path === "/r") {
    return html(pageReportShell({ id: url.searchParams.get("id") ?? void 0, host: url.searchParams.get("u") ?? void 0 }));
  }
  if (req.method === "GET" && path === "/privacy") return html(pagePrivacy());
  if (req.method === "POST" && path === "/api/audit") {
    let body;
    try {
      body = await req.json();
    } catch {
      return json({ error: "Send a JSON body with a url" }, 400);
    }
    const raw = typeof body?.url === "string" ? body.url.trim() : "";
    if (!raw || raw.length > 2048) return json({ error: "Enter a domain, for example yourdomain.com" }, 400);
    if (!allow(clientIp(req))) return json({ error: "Too many audits from this address. Try again in ten minutes." }, 429);
    try {
      const out = await startJob(raw, bg);
      return json({ id: out.id, cached: !!out.cached });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : "Could not start the audit" }, 400);
    }
  }
  const auditMatch = path.match(/^\/api\/audit\/([a-z0-9]+)$/i);
  if (req.method === "GET" && auditMatch) {
    const jobId = auditMatch[1];
    const job = jobs.get(jobId);
    if (job) return json({ status: job.status, step: job.step, pct: job.pct, result: job.result, error: job.error });
    const stored = await store.getAudit(jobId);
    if (stored) return json({ status: "done", step: "Done", pct: 100, result: stored.result });
    return json({ status: "error", error: "That report expired or never existed." }, 404);
  }
  if (req.method === "POST" && path === "/api/waitlist") {
    let body;
    try {
      body = await req.json();
    } catch {
      return json({ error: "Send a JSON body" }, 400);
    }
    const email = String(body?.email ?? "").trim().toLowerCase();
    const site = String(body?.site ?? "").trim().slice(0, 200);
    const intent = ["monitor", "clients", "ai"].includes(String(body?.intent)) ? String(body.intent) : "monitor";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email) || email.length > 200) {
      return json({ error: "That email does not look right." }, 400);
    }
    const out = await store.addWaitlist({ email, site, intent, createdAt: (/* @__PURE__ */ new Date()).toISOString(), source: "web" });
    return json(out);
  }
  if (path === "/robots.txt") {
    return new Response(`User-agent: *
Allow: /
Disallow: /api/

Sitemap: ${SITE2}/sitemap.xml
`, {
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "public, max-age=3600" }
    });
  }
  if (path === "/sitemap.xml") {
    const urls = ["/", "/sample", "/privacy"].map((p) => `  <url><loc>${SITE2}${p}</loc><changefreq>weekly</changefreq></url>`).join("\n");
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>`, {
      headers: { "content-type": "application/xml; charset=utf-8", "cache-control": "public, max-age=3600" }
    });
  }
  if (path === "/api/health") return json({ ok: true, jobs: jobs.size });
  return html(page404(), 404);
}

// src/server/vercel.ts
async function vercelHandler(req, res) {
  const proto = req.headers["x-forwarded-proto"] || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host;
  const url = `${proto}://${host}${req.url}`;
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const body = chunks.length ? Buffer.concat(chunks) : void 0;
  const headers = {};
  for (const [k, v] of Object.entries(req.headers)) headers[k] = Array.isArray(v) ? v.join(",") : String(v);
  const request = new Request(url, {
    method: req.method,
    headers,
    body: req.method === "GET" || req.method === "HEAD" ? void 0 : body
  });
  const response = await handle(request, {});
  res.statusCode = response.status;
  response.headers.forEach((v, k) => res.setHeader(k, v));
  res.end(Buffer.from(await response.arrayBuffer()));
}
export {
  vercelHandler as default
};
