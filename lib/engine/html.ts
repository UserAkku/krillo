export interface Tag {
  name: string;
  attrs: Record<string, string>;
  index: number;
}

export interface ParsedHtml {
  tags: Tag[];
  title: string;
  text: string;
  jsonld: string[];
  meta: Record<string, string>;
  lang: string;
  htmlBytes: number;
}

const TAG_RE = /<([a-zA-Z][^\s/>]*)((?:"[^"]*"|'[^']*'|[^>"'])*)>/g;
const ATTR_RE = /([a-zA-Z_:@][-a-zA-Z0-9_:.]*)(?:\s*=\s*("[^"]*"|'[^']*'|[^\s"'>]+))?/g;

export function parseTags(html: string): Tag[] {
  const out: Tag[] = [];
  TAG_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = TAG_RE.exec(html))) {
    const name = m[1].toLowerCase();
    if (name === '!doctype') continue;
    const attrs: Record<string, string> = {};
    const raw = m[2] || '';
    ATTR_RE.lastIndex = 0;
    let a: RegExpExecArray | null;
    while ((a = ATTR_RE.exec(raw))) {
      const key = a[1].toLowerCase();
      let val = a[2] ?? '';
      if (val.startsWith('"') || val.startsWith("'")) val = val.slice(1, -1);
      if (!(key in attrs)) attrs[key] = val;
    }
    out.push({ name, attrs, index: m.index });
  }
  return out;
}

const ENTITIES: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', '#39': "'", '#x27': "'", '#x2F': '/', '#8217': '\u2019', '#8216': '\u2018', '#8220': '\u201c', '#8221': '\u201d', '#8211': '\u2013', '#8212': '\u2014', hellip: '\u2026', rsquo: '\u2019', lsquo: '\u2018', ldquo: '\u201c', rdquo: '\u201d', ndash: '\u2013', mdash: '\u2014', middot: '\u00b7', copy: '\u00a9', reg: '\u00ae', trade: '\u2122',
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#?[a-zA-Z0-9]+);/g, (full, name: string) => {
    const hit = ENTITIES[name] ?? ENTITIES[name.toLowerCase()];
    if (hit) return hit;
    if (name.startsWith('#x') || name.startsWith('#X')) {
      const code = parseInt(name.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    if (name.startsWith('#')) {
      const code = parseInt(name.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : full;
    }
    return full;
  });
}

export function htmlToText(html: string): string {
  const stripped = html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<noscript\b[^>]*>[\s\S]*?<\/noscript>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  return decodeEntities(stripped).replace(/\s+/g, ' ').trim();
}

export function parseHtml(html: string): ParsedHtml {
  const tags = parseTags(html);
  let title = '';
  const tMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  if (tMatch) title = decodeEntities(tMatch[1]).replace(/\s+/g, ' ').trim();
  const meta: Record<string, string> = {};
  for (const t of tags) {
    if (t.name !== 'meta') continue;
    const key = (t.attrs.name || t.attrs.property || t.attrs.itemprop || '').toLowerCase();
    if (!key || t.attrs.content === undefined) continue;
    const value = decodeEntities(t.attrs.content).trim();
    if (!(key in meta)) meta[key] = value;
    else if (key === 'robots') meta[key] += ', ' + value;
  }
  const jsonld: string[] = [];
  const ldRe = /<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let ld: RegExpExecArray | null;
  while ((ld = ldRe.exec(html))) jsonld.push(ld[1]);
  const htmlTag = tags.find((t) => t.name === 'html');
  return {
    tags,
    title,
    text: htmlToText(html),
    jsonld,
    meta,
    lang: htmlTag?.attrs.lang || '',
    htmlBytes: new TextEncoder().encode(html).length,
  };
}

export function resolveUrl(href: string, base: string): string | null {
  if (!href) return null;
  const h = href.trim();
  if (!h || h.startsWith('#') || h.startsWith('data:') || h.startsWith('javascript:') || h.startsWith('mailto:') || h.startsWith('tel:')) return null;
  try {
    return new URL(h, base).toString();
  } catch {
    return null;
  }
}

export function sameHost(a: string, b: string): boolean {
  try {
    const ha = new URL(a).hostname.replace(/^www\./, '');
    const hb = new URL(b).hostname.replace(/^www\./, '');
    return ha === hb;
  } catch {
    return false;
  }
}

export function words(text: string): number {
  if (!text) return 0;
  return text.split(/\s+/).filter((w) => w.length > 1).length;
}

export function parseJsonLd(blocks: string[]) {
  const parsed: unknown[] = [];
  for (const block of blocks) {
    try { parsed.push(JSON.parse(block.trim())); } catch { /* counted below */ }
  }
  return { total: blocks.length, failed: blocks.length - parsed.length, parsed };
}

export function jsonLdTypes(blocks: string[] | ReturnType<typeof parseJsonLd>): string[] {
  const types: string[] = [];
  const walk = (node: any) => {
    if (!node) return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (typeof node !== 'object') return;
    const t = node['@type'];
    if (typeof t === 'string') types.push(t);
    if (Array.isArray(t)) t.forEach((x) => typeof x === 'string' && types.push(x));
    for (const key of ['@graph', 'mainEntity', 'itemListElement', 'hasPart']) {
      if (node[key]) walk(node[key]);
    }
  };
  const result = Array.isArray(blocks) ? parseJsonLd(blocks) : blocks;
  result.parsed.forEach(walk);
  return types;
}

export function jsonLdNodes(blocks: string[] | ReturnType<typeof parseJsonLd>): any[] {
  const out: any[] = [];
  const walk = (node: any) => {
    if (!node) return;
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (typeof node !== 'object') return;
    out.push(node);
    for (const key of ['@graph', 'mainEntity']) if (node[key]) walk(node[key]);
  };
  const result = Array.isArray(blocks) ? parseJsonLd(blocks) : blocks;
  result.parsed.forEach(walk);
  return out;
}
