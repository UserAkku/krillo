import { runAudit } from '../engine/run';
import { normalizeInput } from '../engine/net';
import { blobStatus, makeStore, type Store } from './store';
import { runDigest } from './digest';
import { page404, pageHome, pagePrivacy, pageReportShell } from './render';
import type { AuditResult } from '../engine/types';
import sampleJson from './sample.json';

const SITE = 'https://krillo.tech';

/** Read a server-side secret from the runtime env (node or worker), never from client code. */
function serverEnv(key: string): string | undefined {
  const proc: any = (globalThis as any).process;
  const v = proc?.env?.[key];
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}
const store: Store = makeStore();
const sample = sampleJson as unknown as AuditResult;

interface Job {
  status: 'running' | 'done' | 'error';
  step: string;
  pct: number;
  result?: AuditResult;
  error?: string;
  started: number;
}
const jobs = new Map<string, Job>();
const rate = new Map<string, { count: number; reset: number }>();

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function html(body: string, status = 200): Response {
  return new Response(body, {
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=0, must-revalidate' },
  });
}

function newId(): string {
  const bytes = new Uint8Array(9);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => b.toString(36).padStart(2, '0')).join('').slice(0, 12);
}

function clientIp(req: Request): string {
  return req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || req.headers.get('x-real-ip') || 'local';
}

function allow(ip: string): boolean {
  const now = Date.now();
  const entry = rate.get(ip);
  if (!entry || entry.reset < now) {
    rate.set(ip, { count: 1, reset: now + 10 * 60 * 1000 });
    return true;
  }
  if (entry.count >= 8) return false;
  entry.count += 1;
  return true;
}

export interface HandleCtx {
  waitUntil?: (p: Promise<unknown>) => void;
}

async function startJob(rawUrl: string, bg: (p: Promise<unknown>) => void): Promise<{ id: string; cached?: boolean }> {
  const normalized = normalizeInput(rawUrl);
  const host = new URL(normalized).hostname;

  const cached = await store.latestForHost(host, 15 * 60 * 1000);
  if (cached) {
    jobs.set(cached.id, { status: 'done', step: 'Done', pct: 100, result: cached.result, started: Date.now() });
    return { id: cached.id, cached: true };
  }

  const jobId = newId();
  const job: Job = { status: 'running', step: 'Queued', pct: 2, started: Date.now() };
  jobs.set(jobId, job);
  await (store as any).beginAudit?.(jobId, host, normalized);

  const work = (async () => {
    try {
      const result = await runAudit(normalized, {
        id: jobId,
        psiKey: serverEnv('PAGESPEED_API_KEY'),
        onProgress: (step, pct) => {
          job.step = step;
          job.pct = pct;
        },
      });
      await store.saveAudit({ id: jobId, host: result.host, url: result.finalUrl, createdAt: result.createdAt, result });
      job.status = 'done';
      job.result = result;
      job.step = 'Done';
      job.pct = 100;
    } catch (err) {
      job.status = 'error';
      job.error = err instanceof Error ? err.message : 'Audit failed';
    }
    for (const [k, v] of jobs) if (Date.now() - v.started > 30 * 60 * 1000) jobs.delete(k);
  })();
  bg(work);
  return { id: jobId };
}

export async function handle(req: Request, ctx: HandleCtx = {}): Promise<Response> {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '') || '/';
  const bg = ctx.waitUntil ?? ((p: Promise<unknown>) => { void p; });

  if (req.method === 'GET' && path === '/') return html(pageHome(sample));

  if (req.method === 'GET' && path === '/sample') {
    const shell = pageReportShell({ host: sample.host });
    return html(shell.replace(
      '<script id="report-seed" type="application/json">{"id":null,"host":"',
      `<script id="report-seed" type="application/json">{"sample":${JSON.stringify(sample).replace(/</g, '\\u003c')},"id":null,"host":"`
    ));
  }

  if (req.method === 'GET' && path === '/r') {
    return html(pageReportShell({ id: url.searchParams.get('id') ?? undefined, host: url.searchParams.get('u') ?? undefined }));
  }

  if (req.method === 'GET' && path === '/privacy') return html(pagePrivacy());

  if (req.method === 'POST' && path === '/api/audit') {
    let body: any;
    try { body = await req.json(); } catch { return json({ error: 'Send a JSON body with a url' }, 400); }
    const raw = typeof body?.url === 'string' ? body.url.trim() : '';
    if (!raw || raw.length > 2048) return json({ error: 'Enter a domain, for example yourdomain.com' }, 400);
    if (!allow(clientIp(req))) return json({ error: 'Too many audits from this address. Try again in ten minutes.' }, 429);
    try {
      const out = await startJob(raw, bg);
      return json({ id: out.id, cached: !!out.cached });
    } catch (err) {
      return json({ error: err instanceof Error ? err.message : 'Could not start the audit' }, 400);
    }
  }

  const auditMatch = path.match(/^\/api\/audit\/([a-z0-9]+)$/i);
  if (req.method === 'GET' && auditMatch) {
    const jobId = auditMatch[1];
    const job = jobs.get(jobId);
    if (job) return json({ status: job.status, step: job.step, pct: job.pct, result: job.result, error: job.error });
    const stored = await store.getAudit(jobId);
    if (stored) return json({ status: 'done', step: 'Done', pct: 100, result: stored.result });
    const pending = await (store as any).getPending?.(jobId);
    if (pending?.error) return json({ status: 'error', error: 'Could not save this report: ' + pending.error }, 500);
    if (pending) return json({ status: 'running', step: 'Working', pct: 5, host: pending.host });
    return json({ status: 'error', error: 'That report expired or never existed.' }, 404);
  }

  if (req.method === 'POST' && path === '/api/waitlist') {
    let body: any;
    try { body = await req.json(); } catch { return json({ error: 'Send a JSON body' }, 400); }
    const email = String(body?.email ?? '').trim().toLowerCase();
    const site = String(body?.site ?? '').trim().slice(0, 200);
    const intent = ['monitor', 'clients', 'ai'].includes(String(body?.intent)) ? String(body.intent) : 'monitor';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email) || email.length > 200) {
      return json({ error: 'That email does not look right.' }, 400);
    }
    const out = await store.addWaitlist({ email, site, intent, createdAt: new Date().toISOString(), source: 'web' });
    return json(out);
  }

  if (path === '/robots.txt') {
    return new Response(`User-agent: *\nAllow: /\nDisallow: /api/\n\nSitemap: ${SITE}/sitemap.xml\n`, {
      headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' },
    });
  }

  if (path === '/sitemap.xml') {
    const today = new Date().toISOString().slice(0, 10);
    const urls = [['/', '1.0'], ['/sample', '0.8'], ['/privacy', '0.3']]
      .map(([p, pri]) => `  <url><loc>${SITE}${p}</loc><lastmod>${today}</lastmod><changefreq>weekly</changefreq><priority>${pri}</priority></url>`)
      .join('\n');
    return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>`, {
      headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' },
    });
  }

  if (req.method === 'GET' && path === '/api/cron/digest') {
    const secret = serverEnv('CRON_SECRET');
    const auth = req.headers.get('authorization') ?? '';
    if (secret && auth !== `Bearer ${secret}`) return json({ error: 'Not allowed' }, 401);
    const url = new URL(req.url);
    const force = url.searchParams.get('force') === '1';
    if (!force && new Date().getUTCDay() !== 1) return json({ skipped: 'not Monday' });
    const apiKey = serverEnv('BREVO_API_KEY');
    const dry = url.searchParams.get('dry') === '1' || !apiKey;
    try {
      const out = await runDigest(store, { dry, apiKey });
      return json({ ok: true, ...out });
    } catch (err) {
      return json({ ok: false, error: err instanceof Error ? err.message : 'digest failed' }, 500);
    }
  }

  if (path === '/api/health') return json({ ok: true, jobs: jobs.size, store: store.name ?? 'memory', blob: blobStatus });

  return html(page404(), 404);
}
