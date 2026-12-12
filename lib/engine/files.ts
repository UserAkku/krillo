export interface RobotsRule { type: 'allow' | 'disallow'; path: string }
export interface RobotsGroup { agents: string[]; rules: RobotsRule[]; crawlDelay?: number }

export interface RobotsInfo {
  artefact: string;
  found: boolean;
  status: number;
  text: string;
  groups: RobotsGroup[];
  sitemaps: string[];
}

export function parseRobots(text: string): { groups: RobotsGroup[]; sitemaps: string[] } {
  const groups: RobotsGroup[] = [];
  const sitemaps: string[] = [];
  let current: RobotsGroup | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const field = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (field === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (field === 'sitemap') { sitemaps.push(value); continue; }
    if (!current) continue;
    if (field === 'disallow' || field === 'allow') {
      current.rules.push({ type: field, path: value });
    } else if (field === 'crawl-delay') {
      current.crawlDelay = parseFloat(value);
    }
  }
  return { groups, sitemaps };
}

function groupsFor(groups: RobotsGroup[], agent: string): RobotsRule[] {
  const a = agent.toLowerCase();
  let best: RobotsGroup | null = null;
  let wildcard: RobotsGroup | null = null;
  for (const g of groups) {
    for (const ua of g.agents) {
      if (ua === a) best = g;
      else if (ua === '*' && !wildcard) wildcard = g;
    }
  }
  const chosen = best ?? wildcard;
  return chosen ? chosen.rules : [];
}

/** true when the agent may crawl the path. Longest match wins; allow beats disallow on ties. */
export function isAllowed(groups: RobotsGroup[], agent: string, path: string): boolean {
  const rules = groupsFor(groups, agent);
  if (!rules.length) return true;
  let decision = true;
  let bestLen = -1;
  for (const r of rules) {
    if (r.path === '') continue;
    const p = r.path.replace(/\*.*$/, '');
    if (path.startsWith(p)) {
      if (p.length > bestLen) { bestLen = p.length; decision = r.type === 'allow'; }
      else if (p.length === bestLen && r.type === 'allow') { decision = true; }
    }
  }
  return decision;
}

export const AI_AGENTS = [
  { id: 'GPTBot', label: 'ChatGPT (GPTBot)' },
  { id: 'OAI-SearchBot', label: 'ChatGPT Search (OAI-SearchBot)' },
  { id: 'ClaudeBot', label: 'Claude (ClaudeBot)' },
  { id: 'PerplexityBot', label: 'Perplexity (PerplexityBot)' },
  { id: 'Google-Extended', label: 'Gemini (Google-Extended)' },
  { id: 'CCBot', label: 'Common Crawl (CCBot)' },
  { id: 'Applebot-Extended', label: 'Apple Intelligence (Applebot-Extended)' },
] as const;

export interface SitemapInfo {
  found: boolean;
  url: string;
  status: number;
  urls: string[];
  lastmod: string | null;
  isIndex: boolean;
  error?: string;
  /** Every sitemap response read, root first. */
  artefacts: string[];
}

export function parseSitemapXml(xml: string): { urls: string[]; lastmods: string[]; isIndex: boolean } {
  const urls: string[] = [];
  const lastmods: string[] = [];
  const locRe = /<loc>\s*([^<\s]+)\s*<\/loc>/gi;
  let m: RegExpExecArray | null;
  while ((m = locRe.exec(xml))) urls.push(m[1].trim());
  const lmRe = /<lastmod>\s*([^<\s]+)\s*<\/lastmod>/gi;
  while ((m = lmRe.exec(xml))) lastmods.push(m[1].trim());
  const isIndex = /<sitemapindex/i.test(xml);
  return { urls, lastmods, isIndex };
}
