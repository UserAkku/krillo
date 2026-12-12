import type { AuditResult, Finding } from '../engine/types';

const $ = <T extends HTMLElement>(sel: string, root: ParentNode = document): T | null => root.querySelector(sel) as T | null;
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function fmtBytes(n: number): string {
  if (!n || n <= 0) return '0 KB';
  if (n < 1024) return n + ' B';
  if (n < 1048576) return Math.round(n / 1024) + ' KB';
  return (n / 1048576).toFixed(1) + ' MB';
}

function sevClass(s: string): string { return s; }
function scoreClass(n: number): string { return n >= 75 ? 'good' : n >= 45 ? 'mid' : 'bad'; }

function codeBlock(code: { lang: string; file?: string; body: string }): string {
  const label = code.file ? code.file : code.lang;
  return `<div class="code"><div class="code-head"><span>${esc(label)}</span>
    <button class="copy" type="button" data-copy>Copy</button></div>
    <pre><code>${esc(code.body)}</code></pre></div>`;
}

function findingCard(f: Finding, i: number): string {
  const steps = f.fix.map((s) => `<li>${esc(s)}</li>`).join('');
  return `<article class="fix-card">
  <div class="fc-head"><span class="fc-num">${String(i + 1).padStart(2, '0')}</span>
    <h3 class="fc-title">${esc(f.title)}</h3><span class="sev ${sevClass(f.severity)}">${f.severity}</span></div>
  <div class="fc-evidence">${esc(f.evidence)}</div>
  <p class="fc-why">${esc(f.why)}</p>
  <div class="fc-fix"><span class="lbl">The fix</span><ol>${steps}</ol>${f.code ? codeBlock(f.code) : ''}</div>
  <div class="fc-foot">
    <span>~${f.effortMinutes} min</span>
    <span>Impact ${f.impact}/5</span>
    <span>${f.confidence >= 0.9 ? 'Measured' : 'Likely'}</span>
    ${f.docs ? `<a href="${f.docs}" target="_blank" rel="noopener">Reference</a>` : ''}
  </div>
</article>`;
}

function row(f: Finding): string {
  return `<details class="row"><summary><span class="rt">${esc(f.title)}</span>
    <span class="sev ${sevClass(f.severity)}">${f.severity}</span><span class="caret">&rsaquo;</span></summary>
    <div class="body"><div class="fc-evidence">${esc(f.evidence)}</div>
      <p class="fc-why">${esc(f.why)}</p>
      <div class="fc-fix"><span class="lbl">The fix</span><ol>${f.fix.map((s) => `<li>${esc(s)}</li>`).join('')}</ol>${f.code ? codeBlock(f.code) : ''}</div>
      <div class="fc-foot"><span>~${f.effortMinutes} min</span><span>Impact ${f.impact}/5</span></div>
    </div></details>`;
}

function waitlistBand(): string {
  return `<section class="band wait" id="monitoring"><div class="wrap wait-grid">
  <div><div class="lbl">Weekly monitoring</div>
    <h2 style="margin-top:16px">Watch this site every week.</h2>
    <p>Krillo re-scans on Mondays and emails you only when a check breaks. Free while in beta.</p></div>
  <div>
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
    <div class="wl-ok" id="wl-ok" role="status"><div class="big">You are on the list.</div>
      <p>We will email you before the first Monday scan runs, and nothing before that.</p>
      <div class="pos" id="wl-pos"></div></div>
  </div></div></section>`;
}

function renderReport(result: AuditResult): void {
  const hostEl = $('#rep-host');
  if (hostEl) hostEl.textContent = result.host;
  const metaEl = $('#rep-meta');
  if (metaEl) {
    metaEl.innerHTML = [
      `${result.facts.pagesCrawled} pages crawled`,
      `${result.facts.assetsScanned} assets weighed`,
      fmtBytes(result.facts.totalWeight),
      `${(result.durationMs / 1000).toFixed(1)}s`,
      new Date(result.createdAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }),
    ].map((x) => `<span>${esc(x)}</span>`).join('');
  }
  const bodyEl = $('#rep-body');
  if (bodyEl) {
    bodyEl.innerHTML = `
      <div class="score-block">
        <div class="lbl">Leak score</div>
        <div class="num">${result.score}<small>/100</small></div>
        <div class="grade">${esc(result.grade)}</div>
      </div>
      <div>
        <p class="verdict"><strong>${esc(result.headline)}</strong> ${esc(result.verdict)}</p>
        <div class="pillar-rows">
          ${result.pillars.map((p) => `<div class="prow">
            <span class="pl">${esc(p.label)}</span><span class="ps">${p.score}</span>
            <span class="pt">${esc(p.line)}</span>
            <span class="pbar"><i class="${scoreClass(p.score)}" style="width:${p.score}%"></i></span>
          </div>`).join('')}
        </div>
      </div>`;
  }
  const reportEl = $('#report');
  if (!reportEl) return;
  const totalMinutes = result.top.reduce((s, f) => s + f.effortMinutes, 0);
  const groups = result.pillars.filter((p) => p.findings.length);
  reportEl.innerHTML = `
    <section class="fixes"><div class="wrap">
      <div class="fixes-head">
        <div><div class="lbl">In order</div><h2 style="margin-top:6px">Fix these three first</h2></div>
        <span class="lbl">${totalMinutes} min total</span>
      </div>
      ${result.top.map((f, i) => findingCard(f, i)).join('')}
    </div></section>
    <section class="rest"><div class="wrap">
      <h2>Everything else</h2>
      <p class="sub">${result.findings.length - result.top.length} more findings. Open one to see the evidence and the fix.</p>
      ${groups.map((p) => `<div class="pillar-group"><h3><span>${esc(p.label)}</span><span>${p.score}/100</span></h3>
        ${p.findings.filter((f) => !result.top.some((t) => t.id === f.id)).map(row).join('') || '<div class="empty">Nothing to report.</div>'}
      </div>`).join('')}
    </div></section>
    ${waitlistBand()}`;
  const siteInput = $('#wl-site') as HTMLInputElement | null;
  if (siteInput) siteInput.value = result.host;
  bindWaitlist();
  bindCopy();
}

function progressUI(): { step: (s: string, pct: number) => void } {
  const stepsEl = $('#prog-steps');
  const barEl = $('#prog-bar');
  const seen: string[] = [];
  return {
    step(text: string, pct: number) {
      if (barEl) barEl.style.width = Math.max(4, Math.min(100, pct)) + '%';
      if (!stepsEl) return;
      if (seen[seen.length - 1] !== text) seen.push(text);
      stepsEl.innerHTML = seen.map((s, i) => {
        const state = i === seen.length - 1 ? 'active' : 'done';
        return `<div class="step ${state}"><span class="mk"></span>${esc(s)}</div>`;
      }).join('');
    },
  };
}

async function startAudit(raw: string): Promise<string> {
  const res = await fetch('/api/audit', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ url: raw }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Could not start the audit');
  return data.id as string;
}

async function pollAudit(id: string, ui: { step: (s: string, p: number) => void }): Promise<AuditResult> {
  for (let i = 0; i < 200; i++) {
    const res = await fetch(`/api/audit/${encodeURIComponent(id)}`);
    const data = await res.json();
    if (data.status === 'done' && data.result) {
      ui.step('Done', 100);
      return data.result as AuditResult;
    }
    if (data.status === 'error') throw new Error(data.error || 'The audit failed');
    ui.step(data.step || 'Working', data.pct || 5);
    await new Promise((r) => setTimeout(r, 700));
  }
  throw new Error('The audit took too long. Try again.');
}

function bindHomeForm(): void {
  const form = $('#audit-form') as HTMLFormElement | null;
  if (!form) return;
  const input = $('#audit-url') as HTMLInputElement | null;
  const err = $('#audit-err');
  const btn = form.querySelector('button') as HTMLButtonElement;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const value = (input?.value || '').trim();
    if (err) err.classList.remove('show');
    if (!value || !/\./.test(value)) {
      if (err) { err.textContent = 'Enter a domain, for example yourdomain.com'; err.classList.add('show'); }
      input?.focus();
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Starting...';
    try {
      const id = await startAudit(value);
      location.href = `/r?id=${encodeURIComponent(id)}&u=${encodeURIComponent(value)}`;
    } catch (ex) {
      btn.disabled = false;
      btn.textContent = 'Run free audit';
      if (err) { err.textContent = ex instanceof Error ? ex.message : 'Something went wrong'; err.classList.add('show'); }
    }
  });
}

async function bindReport(): Promise<void> {
  const seedEl = $('#report-seed');
  if (!seedEl) return;
  const seed = JSON.parse(seedEl.textContent || '{}') as { id?: string | null; host?: string | null; sample?: AuditResult };
  const ui = progressUI();
  try {
    if (seed.sample) { renderReport(seed.sample); return; }
    if (seed.id) {
      const res = await fetch(`/api/audit/${encodeURIComponent(seed.id)}`);
      const data = await res.json();
      if (data.status === 'done' && data.result) { renderReport(data.result); return; }
      if (data.status === 'running') { const result = await pollAudit(seed.id, ui); renderReport(result); return; }
    }
    if (seed.host) {
      const id = await startAudit(seed.host);
      history.replaceState(null, '', `/r?id=${encodeURIComponent(id)}&u=${encodeURIComponent(seed.host)}`);
      const result = await pollAudit(id, ui);
      renderReport(result);
      return;
    }
    throw new Error('That report link is incomplete.');
  } catch (ex) {
    const bodyEl = $('#rep-body');
    if (bodyEl) bodyEl.innerHTML = `<div><p class="verdict">${esc(ex instanceof Error ? ex.message : 'Something went wrong')}</p>
      <p style="margin-top:16px"><a class="btn" href="/#audit">Run a new audit</a></p></div>`;
  }
}

function bindWaitlist(): void {
  const form = $('#wl-form') as HTMLFormElement | null;
  if (!form || form.dataset.bound) return;
  form.dataset.bound = '1';
  const err = $('#wl-err');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const email = ($('#wl-email') as HTMLInputElement)?.value.trim() || '';
    const site = ($('#wl-site') as HTMLInputElement)?.value.trim() || '';
    const intent = ($('#wl-intent') as HTMLSelectElement)?.value || 'monitor';
    if (err) err.classList.remove('show');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(email)) {
      if (err) { err.textContent = 'That email does not look right.'; err.classList.add('show'); }
      return;
    }
    const btn = form.querySelector('button') as HTMLButtonElement;
    btn.disabled = true;
    btn.textContent = 'Adding you...';
    try {
      const res = await fetch('/api/waitlist', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, site, intent }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not join the list');
      form.style.display = 'none';
      $('#wl-ok')?.classList.add('show');
      const pos = $('#wl-pos');
      if (pos) pos.textContent = data.duplicate ? 'You were already on the list.' : `Position ${data.position} in the queue.`;
    } catch (ex) {
      btn.disabled = false;
      btn.textContent = 'Join the waitlist';
      if (err) { err.textContent = ex instanceof Error ? ex.message : 'Something went wrong'; err.classList.add('show'); }
    }
  });
}

function bindCopy(): void {
  document.addEventListener('click', (e) => {
    const btn = (e.target as HTMLElement)?.closest('[data-copy]') as HTMLButtonElement | null;
    if (!btn) return;
    const pre = btn.closest('.code')?.querySelector('pre');
    if (!pre) return;
    const text = pre.textContent || '';
    const done = () => { btn.textContent = 'Copied'; setTimeout(() => { btn.textContent = 'Copy'; }, 1600); };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done).catch(() => {});
    else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch { /* ignore */ }
      ta.remove();
    }
  });
}

function init(): void {
  bindHomeForm();
  bindWaitlist();
  bindCopy();
  const printBtn = $('#btn-print');
  if (printBtn) printBtn.addEventListener('click', () => window.print());
  if ($('#report-seed')) void bindReport();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
else init();
