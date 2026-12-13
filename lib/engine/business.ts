import { Ev } from './record';
import type { ArtefactStore } from './record';
import type { Page } from './context';
import { jsonLdNodes, parseJsonLd } from './html';

/**
 * The business layer: what a site says about its own business, in its own words.
 *
 * Three rules decide everything here.
 *
 * 1. A fact is a string the site published, quoted, with the page it came from.
 *    Nothing is composed, summarised or rounded.
 * 2. An inference is labelled as one, names the signals that produced it, and
 *    never appears in a count or a verdict.
 * 3. What could not be read is listed, by name, with the reason. Silence about a
 *    gap reads as a pass, which is the one thing this report must never imply.
 */

export interface BusinessEvidence {
  artefact: string;
  url: string;
  excerpt: string;
}

export interface BusinessFact {
  label: string;
  value: string;
  evidence: BusinessEvidence;
}

export interface PriceLine extends BusinessFact {
  amount: number;
  currency: string;
}

export interface BusinessSignal extends BusinessEvidence {
  /** The phrase that triggered the signal, e.g. "add to cart". */
  signal: string;
}

export interface BusinessInference {
  /** What we think the business model is. */
  value: string;
  /** Why, in the site's own words, with the page each signal came from. */
  signals: BusinessSignal[];
}

export interface PolicyRow {
  key: 'privacy' | 'terms' | 'refund' | 'contact';
  label: string;
  found: boolean;
  url: string | null;
  evidence: BusinessEvidence | null;
}

export interface BusinessLayer {
  products: BusinessFact[];
  productCount: number;
  prices: { lines: PriceLine[]; min: number | null; max: number | null; currencies: string[]; total: number };
  model: BusinessInference | null;
  policies: PolicyRow[];
  contact: { routes: string[]; evidence: BusinessEvidence | null };
  /** Everything we could not read, in plain words, with the reason. */
  unknowns: string[];
  /** Where the product list came from, when one was found. */
  productSource: 'feed' | 'schema' | null;
  /** The published feed, so the reader can open the full list we only sampled. */
  feedUrl: string | null;
}

export interface BusinessInput {
  origin: string;
  pages: Page[];
  feed: { found: boolean; url: string; artefact: string; body: string };
  store: ArtefactStore;
}

const MAX_PRODUCTS = 8;
const MAX_PRICE_LINES = 8;

/** Anchors on a page, as href plus the href's own text (the parser keeps tags, not text nodes). */
function linksOf(page: Page): Array<{ href: string; text: string }> {
  return (page.parsed.tags || [])
    .filter((t) => t.name === 'a' && typeof t.attrs.href === 'string' && t.attrs.href.length > 0)
    .map((t) => ({ href: t.attrs.href, text: t.attrs['aria-label'] || t.attrs.title || '' }));
}

function money(n: unknown): number | null {
  if (typeof n === 'number' && Number.isFinite(n)) return n;
  if (typeof n === 'string') {
    const cleaned = n.replace(/[^0-9.]/g, '');
    const v = Number(cleaned);
    return Number.isFinite(v) && cleaned.length ? v : null;
  }
  return null;
}

function text(v: unknown): string | null {
  return typeof v === 'string' && v.trim() ? v.trim() : null;
}

/** A storefront feed: { products: [{ title, variants: [{ price, available }] }] }. */
function fromFeed(body: string): { products: BusinessFact[]; prices: PriceLine[]; total: number; priceTotal: number } {
  const products: BusinessFact[] = [];
  const prices: PriceLine[] = [];
  let total = 0;
  let priceTotal = 0;
  try {
    const parsed = JSON.parse(body) as { products?: Array<Record<string, unknown>> };
    const list = Array.isArray(parsed.products) ? parsed.products : [];
    total = list.length;
    for (const p of list) {
      const title = text(p.title);
      if (!title) continue;
      const handle = text(p.handle);
      const url = handle ? `/products/${handle}` : '';
      if (products.length < MAX_PRODUCTS) {
        products.push({ label: 'Product', value: title, evidence: { artefact: '', url, excerpt: `"title":"${title}"` } });
      }
      const variants = Array.isArray(p.variants) ? (p.variants as Array<Record<string, unknown>>) : [];
      const price = variants.map((v) => money(v.price)).find((v) => v !== null) ?? null;
      if (price !== null) priceTotal += 1;
      if (price !== null && prices.length < MAX_PRICE_LINES) {
        prices.push({
          label: title,
          value: `${price}`,
          amount: price,
          currency: '',
          evidence: { artefact: '', url, excerpt: `"price":"${price}"` },
        });
      }
    }
  } catch {
    /* not a feed we can read; the caller reports it as unknown */
  }
  return { products, prices, total, priceTotal };
}

/** Product/Offer nodes in JSON-LD. */
function fromSchema(pages: Page[]): { products: BusinessFact[]; prices: PriceLine[] } {
  const products: BusinessFact[] = [];
  const prices: PriceLine[] = [];
  for (const page of pages) {
    const nodes = jsonLdNodes(parseJsonLd(page.parsed.jsonld));
    for (const node of nodes) {
      const type = node['@type'];
      const types = Array.isArray(type) ? type : [type];
      if (!types.some((t) => typeof t === 'string' && /^(Product|ProductGroup|Service|MenuItem)$/.test(t))) continue;
      const name = text(node.name) ?? text(node.headline);
      if (!name) continue;
      const evidence: BusinessEvidence = {
        artefact: page.artefact,
        url: page.url,
        excerpt: `"name": "${name}"`,
      };
      if (products.length < MAX_PRODUCTS) products.push({ label: 'Product', value: name, evidence });
      const offer = Array.isArray(node.offers) ? node.offers[0] : node.offers;
      const amount = money(offer?.price) ?? money(offer?.lowPrice);
      const currency = text(offer?.priceCurrency) ?? '';
      if (amount !== null && prices.length < MAX_PRICE_LINES) {
        prices.push({
          label: name,
          value: `${amount}${currency ? ' ' + currency : ''}`,
          amount,
          currency,
          evidence: { artefact: page.artefact, url: page.url, excerpt: `"price": "${offer?.price ?? offer?.lowPrice}"` },
        });
      }
    }
  }
  return { products, prices };
}

/**
 * A quote that reads on its own: the sentence the signal sits in, or a window of
 * it cut at word boundaries with an ellipsis where it was cut. Never a fragment
 * that starts or ends mid-word, because a quote like that tells the reader nobody
 * read it before publishing.
 */
function quoteSentence(text: string, re: RegExp, maxLen = 220): string {
  const m = text.match(re);
  if (!m || m.index === undefined) return '';
  const flat = text.replace(/\s+/g, ' ');
  const index = flat.indexOf(m[0]);
  if (index < 0) return '';
  // Sentence boundaries: . ! ? followed by a space, or a newline in the original.
  const before = flat.slice(0, index);
  const startBoundary = Math.max(
    before.lastIndexOf('. '),
    before.lastIndexOf('! '),
    before.lastIndexOf('? '),
  );
  const after = flat.slice(index + m[0].length);
  const nextStop = [after.indexOf('. '), after.indexOf('! '), after.indexOf('? ')].filter((i) => i >= 0);
  const endRel = nextStop.length ? Math.min(...nextStop) + 1 : after.length;

  let start = startBoundary >= 0 ? startBoundary + 2 : 0;
  let end = index + m[0].length + endRel;
  let cutStart = false;
  let cutEnd = false;

  if (index - start > 120) {
    // Long sentence: take a window that begins at a word boundary near the match.
    const windowStart = Math.max(start, index - 80);
    const space = flat.indexOf(' ', windowStart);
    start = space > -1 && space < index ? space + 1 : windowStart;
    cutStart = true;
  }
  if (end - start > maxLen) {
    const limit = start + maxLen;
    const space = flat.lastIndexOf(' ', limit);
    end = space > index + m[0].length ? space : limit;
    cutEnd = true;
  }

  const quote = flat.slice(start, end).trim();
  if (quote.length < 24) return '';
  return `${cutStart ? '…' : ''}${quote}${cutEnd ? '…' : ''}`;
}

const CART = /\b(add to (cart|bag|basket)|view cart|your cart|checkout|buy now|shop now)\b/i;
const PRICING = /\b(pricing|plans?|per month|\/mo\b|free trial|subscribe)\b/i;
const SERVICES = /\b(book a call|get a quote|request a quote|contact us for pricing|talk to sales|hire us|our services)\b/i;

/** Rule-based, and deliberately conservative: two signals or it says nothing. */
function inferModel(pages: Page[]): BusinessInference | null {
  const signals: BusinessSignal[] = [];
  const add = (page: Page, signal: string, text: string) => {
    const excerpt = text.trim();
    // No clean quote, no signal: a fragment is worse than saying nothing.
    if (!signal || !excerpt) return;
    if (signals.some((s) => s.url === page.url && s.signal === signal)) return;
    signals.push({ artefact: page.artefact, url: page.url, excerpt, signal });
  };
  let cart = false;
  let pricing = false;
  let services = false;
  for (const page of pages) {
    const body = page.parsed.text || '';
    const linkText = linksOf(page).map((l) => `${l.text} ${l.href}`).join(' ');
    const haystack = `${body} ${linkText}`;
    const cartHit = haystack.match(CART);
    if (!cart && cartHit) { cart = true; add(page, cartHit[0].toLowerCase(), quoteSentence(haystack, CART)); }
    const pricingHit = haystack.match(PRICING);
    if (!pricing && pricingHit) { pricing = true; add(page, pricingHit[0].toLowerCase(), quoteSentence(haystack, PRICING)); }
    const servicesHit = haystack.match(SERVICES);
    if (!services && servicesHit) { services = true; add(page, servicesHit[0].toLowerCase(), quoteSentence(haystack, SERVICES)); }
  }
  const positive = [cart, pricing, services].filter(Boolean).length;
  if (positive < 2) return null;
  let value: string;
  if (cart) value = 'An online store: the site sells products directly and takes payment on the site.';
  else if (pricing && services) value = 'A service business that publishes prices and asks for contact: likely a studio, agency or consultancy.';
  else if (pricing) value = 'A subscription or self-serve product: the site publishes prices and expects people to sign up without talking to anyone.';
  else value = 'A lead-generation site: the site asks for a call or a quote rather than taking payment.';
  return { value, signals };
}

const POLICY_PATTERNS: Array<{ key: PolicyRow['key']; label: string; re: RegExp }> = [
  { key: 'privacy', label: 'Privacy policy', re: /privacy/i },
  { key: 'terms', label: 'Terms', re: /terms|conditions/i },
  { key: 'refund', label: 'Refund or returns policy', re: /refund|return|cancellation/i },
  { key: 'contact', label: 'Contact page', re: /contact|support|help/i },
];

function policiesAndContact(pages: Page[], store: ArtefactStore): { policies: PolicyRow[]; contact: BusinessLayer['contact'] } {
  const ev = new Ev(store);
  const policies: PolicyRow[] = POLICY_PATTERNS.map(({ key, label }) => ({ key, label, found: false, url: null, evidence: null }));
  const routes = new Set<string>();
  let contactEvidence: BusinessEvidence | null = null;

  for (const page of pages) {
    for (const link of linksOf(page)) {
      const href = link.href || '';
      const label = `${link.text} ${href}`;
      for (const row of policies) {
        if (row.found) continue;
        const pattern = POLICY_PATTERNS.find((p) => p.key === row.key)!;
        if (!pattern.re.test(label)) continue;
        row.found = true;
        row.url = href;
        row.evidence = { artefact: page.artefact, url: page.url, excerpt: `<a href="${href}">${link.text}</a>` };
      }
      if (/^mailto:/i.test(href)) routes.add(href.replace(/^mailto:/i, '').split('?')[0]);
      if (/^tel:/i.test(href)) routes.add(href.replace(/^tel:/i, ''));
    }
    const body = page.parsed.text || '';
    const mail = body.match(/[\w.+-]+@[\w-]+\.[\w.]{2,}/);
    if (mail) routes.add(mail[0]);
    if (!contactEvidence && routes.size) {
      contactEvidence = {
        artefact: page.artefact,
        url: page.url,
        excerpt: ev.line(page.artefact, mail ? mail[0] : /mailto:|tel:/i)?.excerpt ?? `Contact route found on ${page.path}`,
      };
    }
  }
  return { policies, contact: { routes: [...routes].slice(0, 4), evidence: contactEvidence } };
}

export function extractBusiness(input: BusinessInput): BusinessLayer {
  const { pages, feed } = input;
  const unknowns: string[] = [];

  const feedRead = feed.found ? fromFeed(feed.body) : { products: [], prices: [], total: 0, priceTotal: 0 };
  const schemaRead = fromSchema(pages);

  const products = [...feedRead.products, ...schemaRead.products].slice(0, MAX_PRODUCTS);
  const priceLines = [...feedRead.prices, ...schemaRead.prices].slice(0, MAX_PRICE_LINES);
  const productSource: BusinessLayer['productSource'] = feedRead.products.length ? 'feed' : schemaRead.products.length ? 'schema' : null;

  if (!products.length) {
    unknowns.push(
      feed.found
        ? 'What you sell: the product feed we found could not be read as a list of products.'
        : 'What you sell: no product feed was published and no Product structured data was found on the pages we read.',
    );
  }
  if (!priceLines.length) {
    unknowns.push('What you charge: no published price was found on the pages we read. Prices shown only inside images or behind a login cannot be read.');
  }

  const amounts = priceLines.map((l) => l.amount).filter((n) => Number.isFinite(n));
  const currencies = [...new Set(priceLines.map((l) => l.currency).filter(Boolean))];
  if (currencies.length > 1) {
    unknowns.push(`Prices are published in more than one currency (${currencies.join(', ')}), so no single range is given.`);
  }
  const prices = {
    lines: priceLines,
    min: amounts.length && currencies.length <= 1 ? Math.min(...amounts) : null,
    max: amounts.length && currencies.length <= 1 ? Math.max(...amounts) : null,
    currencies,
    total: Math.max(feedRead.priceTotal, priceLines.length),
  };

  const model = inferModel(pages);
  if (!model) unknowns.push('What kind of business this is: the pages we read did not carry enough signals to say.');

  const { policies, contact } = policiesAndContact(pages, input.store);
  for (const row of policies) {
    if (!row.found) unknowns.push(`${row.label}: no link to it was found on the pages we read.`);
  }
  if (!contact.routes.length) unknowns.push('How to reach you: no email address, phone number or contact route was found in the page text.');

  if (productSource === 'feed') {
    for (const p of products) if (!p.evidence.artefact) p.evidence.artefact = feed.artefact;
    for (const l of priceLines) if (!l.evidence.artefact) l.evidence.artefact = feed.artefact;
  }

  return {
    products,
    productCount: Math.max(feedRead.total, products.length),
    prices,
    model,
    policies,
    contact,
    unknowns,
    productSource,
    feedUrl: feedRead.products.length ? feed.url : null,
  };
}
