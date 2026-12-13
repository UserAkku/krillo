import type { Ctx, Page } from '../context';

/**
 * Reasons a check could not measure anything. Every one of them says the problem
 * was in our request, never presents it as the site's fault, and names what we
 * actually got back.
 */

function got(status: number, error?: string): string {
  if (status === 0) return `no response: ${error ?? 'the connection failed'}`;
  return `HTTP ${status}`;
}

export function homeChallenged(ctx: Ctx) {
  const h = ctx.home;
  return (h.status === 403 || h.status === 503 || h.status === 429) && (h.headers['cf-ray'] || h.headers['x-sucuri-id'] || h.headers['server']?.toLowerCase().includes('cloudflare'));
}

/** Null when the homepage was read; otherwise why every homepage check is not measured. */
export function homeUnreadable(ctx: Ctx): string | null {
  const h = ctx.home;
  if (h.ok && h.htmlBytes > 0) return null;
  if (homeChallenged(ctx)) {
    return `The site's bot protection answered our request for the homepage with ${got(h.status)}, so we never saw the page. This check could not run; it is not a finding about the site.`;
  }
  return `Our request for the homepage got ${got(h.status, h.error)}, so there was no page to read. This check could not run; it is not a finding about the site.`;
}

/** Pages we actually read (2xx with a body). */
export function readablePages(ctx: Ctx): Page[] {
  return ctx.pages.filter((p) => p.ok && p.htmlBytes > 0);
}

export function robotsUnreadable(ctx: Ctx): string | null {
  const { status, found, artefact } = ctx.robots;
  if (status === 200 && !found) return 'The HTTP 200 response was not a robots.txt file. It contained no user-agent or sitemap directives.';
  return fileUnreadable(`${ctx.origin}/robots.txt`, status, ctx.store.get(artefact)?.error);
}

export function fileUnreadable(what: string, status: number, error?: string): string | null {
  if (status === 0 || status >= 500) {
    return `Our request for ${what} got ${got(status, error)}, so we cannot say whether it exists. This check could not run.`;
  }
  if (status === 401 || status === 403 || status === 429) {
    return `Our request for ${what} was refused with ${got(status)}, which usually means bot protection turned us away rather than that the file is missing. This check could not run.`;
  }
  return null;
}

export function listPaths(pages: Page[], max = 4): string {
  return pages.slice(0, max).map((p) => p.path).join(', ') + (pages.length > max ? ` and ${pages.length - max} more` : '');
}
