import type { Store, WaitlistEntry } from './store';
import type { AuditResult } from '../engine/types';

export interface DigestOutcome {
  dry: boolean;
  considered: number;
  built: number;
  sent: number;
  skipped: number;
  notes: string[];
}

const SITE = 'https://krillo.tech';
const FROM_NAME = 'Krillo';
const FROM_EMAIL = 'hello@krillo.tech';

function env(key: string): string | undefined {
  const v = (globalThis as any).process?.env?.[key];
  return typeof v === 'string' && v.length > 0 ? v : undefined;
}
const senderName = () => env('BREVO_FROM_NAME') ?? FROM_NAME;
const senderEmail = () => env('BREVO_FROM_EMAIL') ?? FROM_EMAIL;
const WEEK = 1000 * 60 * 60 * 24 * 7;

function esc(s: string): string {
  return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
}

function topFindings(result: AuditResult, n: number) {
  const order: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  return [...(result.findings ?? [])]
    .sort((a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9))
    .slice(0, n);
}

export function buildDigest(host: string, result: AuditResult, prevScore?: number) {
  const score = Math.round(result.score ?? 0);
  const findings = topFindings(result, 3);
  const delta = typeof prevScore === 'number' ? score - prevScore : undefined;
  const deltaLine =
    typeof delta === 'number' && delta !== 0
      ? `${delta > 0 ? 'Up' : 'Down'} ${Math.abs(delta)} since last Monday.`
      : 'Same score as last Monday.';
  const subject = `Krillo Monday: ${host} scores ${score}/100`;
  const rows = findings
    .map(
      (f) =>
        `<tr><td style="padding:10px 0;border-bottom:1px solid #e6e0d6;font:600 15px/1.4 Georgia,serif;color:#1a1512">${esc(
          f.title,
        )}<div style="font:400 13px/1.5 Georgia,serif;color:#5b524a;margin-top:4px">${esc(f.detail ?? '')}</div></td></tr>`,
    )
    .join('');
  const html = `<!doctype html><html><body style="margin:0;background:#f3ede4;padding:28px 0">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;margin:0 auto;background:#fffdf9;border:1px solid #e6e0d6;border-radius:10px">
<tr><td style="padding:24px 26px 8px"><div style="font:600 12px/1 'IBM Plex Mono',monospace;letter-spacing:.14em;text-transform:uppercase;color:#d9562a">Krillo Monday</div>
<div style="font:600 26px/1.15 Georgia,serif;color:#1a1512;margin-top:12px">${esc(host)} scores ${score}/100</div>
<div style="font:400 14px/1.5 Georgia,serif;color:#5b524a;margin-top:8px">${esc(deltaLine)}</div></td></tr>
<tr><td style="padding:8px 26px 0"><table role="presentation" width="100%" cellpadding="0" cellspacing="0">${rows}</table></td></tr>
<tr><td style="padding:18px 26px 6px"><a href="${SITE}/?u=${encodeURIComponent(host)}" style="display:inline-block;background:#1a1512;color:#f3ede4;text-decoration:none;font:600 14px/1 Georgia,serif;padding:12px 18px;border-radius:8px">Run a fresh scan</a></td></tr>
<tr><td style="padding:12px 26px 24px;font:400 12px/1.6 Georgia,serif;color:#7d736a">You get this because you asked Krillo to watch ${esc(
    host,
  )}. Reply "stop" and the address is deleted. <a href="${SITE}/privacy" style="color:#7d736a">Privacy</a>.</td></tr>
</table></body></html>`;
  const text = `Krillo Monday: ${host} scores ${score}/100\n${deltaLine}\n\n${findings
    .map((f) => `- ${f.title}: ${f.detail ?? ''}`)
    .join('\n')}\n\nFresh scan: ${SITE}/?u=${encodeURIComponent(host)}\n\nReply "stop" and the address is deleted.`;
  return { subject, html, text, score };
}

export async function sendEmail(to: string, subject: string, html: string, text: string, apiKey: string) {
  const res = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': apiKey, 'content-type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: senderName(), email: senderEmail() },
      replyTo: { email: senderEmail(), name: senderName() },
      to: [{ email: to }],
      subject,
      htmlContent: html,
      textContent: text,
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Brevo ${res.status}: ${body.slice(0, 160)}`);
  }
  return true;
}

/** Audits are stored under the host the site settled on, so try the www and bare forms too. */
async function firstStored(store: Store, host: string) {
  const bare = host.startsWith('www.') ? host.slice(4) : host;
  const candidates = [host, bare, `www.${bare}`].filter((h, i, a) => a.indexOf(h) === i);
  for (const h of candidates) {
    const hit = await store.latestForHost(h, WEEK);
    if (hit) return hit;
  }
  return null;
}

/** Build and (unless dry) send one Monday digest per monitored site. */
export async function runDigest(
  store: Store,
  opts: { dry: boolean; apiKey?: string; limit?: number },
): Promise<DigestOutcome> {
  const out: DigestOutcome = { dry: opts.dry, considered: 0, built: 0, sent: 0, skipped: 0, notes: [] };
  const all = (await store.allWaitlist?.()) ?? [];
  const watched = all.filter((e) => e.intent === 'monitor' && e.site);
  out.considered = watched.length;
  const limit = opts.limit ?? 25;

  for (const entry of watched.slice(0, limit)) {
    let host = '';
    try {
      host = new URL(/^https?:\/\//i.test(entry.site) ? entry.site : `https://${entry.site}`).hostname;
    } catch {
      out.skipped += 1;
      out.notes.push(`${entry.email}: bad site`);
      continue;
    }
    const stored = await firstStored(store, host);
    if (!stored) {
      out.skipped += 1;
      out.notes.push(`${entry.email}: no scan for ${host} in the last 7 days`);
      continue;
    }
    const mail = buildDigest(host, stored.result, entry.lastScore);
    out.built += 1;
    if (opts.dry) {
      out.notes.push(`${entry.email}: would send "${mail.subject}"`);
      continue;
    }
    if (!opts.apiKey) {
      out.skipped += 1;
      out.notes.push(`${entry.email}: no email key`);
      continue;
    }
    try {
      await sendEmail(entry.email, mail.subject, mail.html, mail.text, opts.apiKey);
      out.sent += 1;
      const next: WaitlistEntry = { ...entry, lastSentAt: new Date().toISOString(), lastScore: mail.score };
      await store.putWaitlist?.(next);
    } catch (err) {
      out.skipped += 1;
      out.notes.push(`${entry.email}: ${err instanceof Error ? err.message : 'send failed'}`);
    }
  }
  return out;
}
