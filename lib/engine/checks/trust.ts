import type { Ctx } from '../context';
import { failed, notApplicable, notMeasured, pass, type Recorder } from '../record';
import { homeUnreadable } from './gates';
import { summariseDmarc, summariseSpf } from '../dns';

export async function trustChecks(ctx: Ctx, r: Recorder): Promise<void> {
  const { ev } = r;
  const h = ctx.home.headers;
  const html = ctx.home.parsed;
  const home = ctx.home.artefact;
  const homeGap = homeUnreadable(ctx);
  const gapped = () => notMeasured(homeGap!, ev.status(home));

  await r.check('trust.no-hsts', () => {
    if (homeGap) return gapped();
    const evidence = ev.header(home, 'strict-transport-security');
    if (h['strict-transport-security']) return pass({ hsts: h['strict-transport-security'] }, evidence);
    return failed(
      { hsts: null },
      {
        severity: 'medium',
        title: 'No HSTS header',
        evidence: 'strict-transport-security is absent from the homepage response.',
        why: 'Without HSTS the first request of a visit can still travel over plain http, where it can be intercepted on public Wi-Fi.',
        fix: ['Send Strict-Transport-Security once you are sure every subdomain is https.'],
        code: { lang: 'txt', body: 'Strict-Transport-Security: max-age=31536000; includeSubDomains' },
        effortMinutes: 10,
        impact: 2,
        confidence: 1,
      },
      evidence,
    );
  });

  const csp = h['content-security-policy'];
  await r.check('trust.no-csp', () => {
    if (homeGap) return gapped();
    const evidence = ev.header(home, 'content-security-policy');
    if (csp) return pass({ csp: true }, evidence);
    return failed(
      { csp: false, reportOnly: !!h['content-security-policy-report-only'] },
      {
        severity: 'medium',
        title: 'No Content-Security-Policy',
        evidence: `content-security-policy is absent${h['content-security-policy-report-only'] ? ' (a report-only policy is sent, which blocks nothing)' : ''}.`,
        why: 'CSP is the main defence that stops an injected script from stealing card details or session cookies. Every payment review asks about it.',
        fix: ['Start in report-only mode with a policy that lists your real script and image sources, then enforce it.'],
        code: { lang: 'txt', body: "Content-Security-Policy-Report-Only: default-src 'self'; img-src 'self' data: https:; script-src 'self'" },
        effortMinutes: 60,
        impact: 3,
        confidence: 0.95,
      },
      evidence,
    );
  });

  await r.check('trust.no-nosniff', () => {
    if (homeGap) return gapped();
    const evidence = ev.header(home, 'x-content-type-options');
    if (h['x-content-type-options']) return pass({ nosniff: h['x-content-type-options'] }, evidence);
    return failed(
      { nosniff: null },
      {
        severity: 'low',
        title: 'Missing X-Content-Type-Options: nosniff',
        evidence: 'x-content-type-options is absent.',
        why: 'Without nosniff a browser may treat an uploaded file as a script and run it.',
        fix: ['Add the header at the server or CDN.'],
        code: { lang: 'txt', body: 'X-Content-Type-Options: nosniff' },
        effortMinutes: 5,
        impact: 1,
        confidence: 1,
      },
      evidence,
    );
  });

  await r.check('trust.no-frame-protection', () => {
    if (homeGap) return gapped();
    const xfo = h['x-frame-options'];
    const ancestors = !!csp && /frame-ancestors/i.test(csp);
    const evidence = [ev.header(home, 'x-frame-options'), csp ? ev.header(home, 'content-security-policy') : null];
    if (xfo || ancestors) return pass({ xFrameOptions: xfo ?? null, frameAncestors: ancestors }, ...evidence);
    return failed(
      { xFrameOptions: null, frameAncestors: false },
      {
        severity: 'medium',
        title: 'The site can be framed by any other site',
        evidence: 'Neither x-frame-options nor a CSP frame-ancestors rule is present.',
        why: 'Framing is how clickjacking works: your login or checkout is placed invisibly inside another page so a tap lands on your button.',
        fix: ['Send X-Frame-Options: SAMEORIGIN, or frame-ancestors in the CSP.'],
        code: { lang: 'txt', body: 'X-Frame-Options: SAMEORIGIN' },
        effortMinutes: 10,
        impact: 2,
        confidence: 1,
      },
      ...evidence,
    );
  });

  await r.check('trust.mixed-content', () => {
    if (homeGap) return gapped();
    if (!ctx.origin.startsWith('https://')) return notApplicable('The site was served over plain http, so there is no secure page for insecure resources to break.');
    // Only resources the page loads count; an ordinary link to another http site is not mixed content.
    const loads = html.tags.filter((t) => {
      if (t.name === 'a') return false;
      if (t.name === 'link' && !/stylesheet|preload|icon|manifest|modulepreload/i.test(t.attrs.rel || '')) return false;
      const ref = t.attrs.src || t.attrs.href || '';
      return /^http:\/\//i.test(ref);
    });
    const value = { insecure: loads.map((t) => t.attrs.src || t.attrs.href) };
    if (!loads.length) {
      return pass(value, ev.derived(home, 'src and href attributes of loaded resources in the homepage HTML', 'No script, image, stylesheet or frame in the homepage HTML loads over http://'));
    }
    return failed(
      value,
      {
        severity: 'high',
        title: `${loads.length} resource${loads.length > 1 ? 's load' : ' loads'} over plain http on an https page`,
        evidence: loads.slice(0, 4).map((t) => t.attrs.src || t.attrs.href).join(', ') + '.',
        why: 'Browsers block or warn on mixed content. Chrome shows "Not secure" in the address bar, which kills trust at checkout.',
        fix: ['Change every http:// asset URL to https:// or a protocol-relative path.', 'Check CSS files too: background images are a common miss.'],
        effortMinutes: 20,
        impact: 4,
        confidence: 0.95,
      },
      ...loads.slice(0, 5).map((t) => ev.offset(home, t.index)),
    );
  });

  await r.check('trust.exposed-files', () => {
    const entries = Object.entries(ctx.probes);
    const answered = entries.filter(([, v]) => v.status !== 0);
    if (!answered.length) return notMeasured('None of our requests for private file paths got a response, so we cannot say whether they are exposed.', ...entries.map(([, v]) => ev.status(v.artefact)));
    // A real file answers 200, or 206 to our one-byte range request; an HTML page is a catch-all error page.
    const exposed = answered.filter(([, v]) => (v.status === 200 || v.status === 206) && !/text\/html/i.test(v.contentType));
    const value = { probed: entries.map(([p, v]) => ({ path: p, status: v.status, contentType: v.contentType || null })) };
    if (!exposed.length) return pass(value, ...answered.map(([, v]) => ev.status(v.artefact)));
    return failed(
      value,
      {
        severity: 'critical',
        title: `${exposed.length} private file${exposed.length > 1 ? 's are' : ' is'} readable from the internet`,
        evidence: exposed.map(([p]) => `${p} answers with a file, not an error page`).join('; ') + '.',
        why: 'An exposed .env leaks database passwords and API keys. An exposed .git directory lets anyone download your whole source history.',
        fix: ['Block dotfiles and config files at the server or CDN.', 'Rotate any secret that was reachable, then confirm each path returns 403 or 404.'],
        code: { lang: 'txt', file: 'nginx', body: 'location ~ /\\.(env|git) { deny all; return 404; }' },
        effortMinutes: 30,
        impact: 5,
        confidence: 0.9,
        pages: exposed.map(([p]) => p),
      },
      ...exposed.flatMap(([, v]) => [ev.status(v.artefact), ev.header(v.artefact, 'content-type')]),
    );
  });

  await r.check('trust.cookie-flags', () => {
    if (homeGap) return gapped();
    const setCookie = h['set-cookie'] || '';
    if (!setCookie) return notApplicable('The homepage response set no cookies.');
    const evidence = ev.header(home, 'set-cookie');
    const flags = ['Secure', 'HttpOnly', 'SameSite'];
    const missing = setCookie.split('\n').flatMap(cookie => {
      const [pair, ...attributes] = cookie.split(';');
      const names = attributes.map(a => a.split('=')[0].trim().toLowerCase());
      const absent = flags.filter(flag => !names.includes(flag.toLowerCase()));
      return absent.length ? [{ name: pair.split('=')[0].trim(), flags: absent }] : [];
    });
    if (!missing.length) return pass({ missing }, evidence);
    return failed(
      { missing },
      {
        severity: 'medium',
        title: 'Homepage cookies are missing security flags',
        evidence: missing.map(c => `${c.name} is missing ${c.flags.join(', ')}.`).join(' '),
        why: 'Secure restricts transmission to HTTPS, HttpOnly blocks script access and SameSite controls cross-site requests.',
        fix: ['Set Secure, HttpOnly and SameSite=Lax on session cookies.'],
        code: { lang: 'txt', body: 'Set-Cookie: session=...; Secure; HttpOnly; SameSite=Lax; Path=/' },
        effortMinutes: 15,
        impact: 3,
        confidence: 0.8,
      },
      evidence,
    );
  });

  const text = html.text.toLowerCase();
  // Visible-text matches are cited from the visible text, not the raw HTML, so a
  // word inside a script cannot pass for something a visitor sees.
  const visible = (re: RegExp, how: string) => {
    const m = html.text.match(re);
    if (!m || m.index === undefined) return null;
    const from = Math.max(0, m.index - 80);
    return ev.derived(home, how, `Visible text: "...${html.text.slice(from, m.index + m[0].length + 80).trim()}..."`);
  };
  const anchors = html.tags.filter((t) => t.name === 'a');

  await r.check('trust.no-contact', () => {
    if (homeGap) return gapped();
    const link = anchors.find((t) => /^(mailto|tel):/i.test(t.attrs.href || '') || /contact/i.test(t.attrs.href || ''));
    const word = /\bcontact\b/.test(text);
    if (link) return pass({ contactLink: link.attrs.href }, ev.offset(home, link.index));
    if (word) return pass({ contactLink: null, mentionsContact: true }, visible(/\bcontact\b/i, 'the word "contact" in the visible text of the homepage'));
    return failed(
      { contactLink: null, mentionsContact: false },
      {
        severity: 'medium',
        title: 'No visible way to contact you',
        evidence: 'No mailto or tel link and no contact page link was found on the homepage.',
        why: 'A visitor who cannot find a phone number or email assumes the business is not real, and leaves without telling you.',
        fix: ['Put a contact link in the header or footer, with a real email or phone number.'],
        effortMinutes: 15,
        impact: 3,
        confidence: 0.8,
      },
      ev.derived(home, 'anchor hrefs and visible text of the homepage', `${anchors.length} links on the homepage; none is mailto:, tel: or a contact page, and the word "contact" does not appear`),
    );
  });

  await r.check('trust.no-privacy', () => {
    if (homeGap) return gapped();
    const link = anchors.find((t) => /privacy/i.test(t.attrs.href || ''));
    if (link) return pass({ privacyLink: link.attrs.href }, ev.offset(home, link.index));
    if (/privacy policy/.test(text)) return pass({ privacyLink: null, mentionsPolicy: true }, visible(/privacy policy/i, '"privacy policy" in the visible text of the homepage'));
    return failed(
      { privacyLink: null },
      {
        severity: 'medium',
        title: 'No privacy policy link',
        evidence: 'No link to a privacy policy was found on the homepage.',
        why: 'If you collect an email, a phone number or analytics, most jurisdictions require a privacy notice, and ad platforms reject accounts without one.',
        fix: ['Publish a short privacy page that names what you collect and how to have it deleted, and link it in the footer.'],
        effortMinutes: 30,
        impact: 2,
        confidence: 0.75,
      },
      ev.derived(home, 'anchor hrefs and visible text of the homepage', `${anchors.length} links on the homepage; none points at a privacy page, and "privacy policy" does not appear`),
    );
  });

  await r.check('trust.no-cta', () => {
    if (homeGap) return gapped();
    const ACTION = /buy|shop|order|book|get|start|try|contact|enquir|quote|call|add to (cart|bag)|subscribe|sign up/;
    const tag = html.tags.find((t) => ['a', 'button'].includes(t.name) && ACTION.test(((t.attrs['aria-label'] || '') + ' ' + (t.attrs.value || '')).toLowerCase()));
    if (tag) return pass({ action: true }, ev.offset(home, tag.index));
    const phrase = text.match(/add to (cart|bag)|buy now|shop now|book now|get started|request a quote/);
    if (phrase) return pass({ action: true, phrase: phrase[0] }, visible(new RegExp(phrase[0], 'i'), 'an action phrase in the visible text of the homepage'));
    return failed(
      { action: false },
      {
        severity: 'medium',
        title: 'No clear next step on the homepage',
        evidence: 'No button or link with an action label (buy, book, order, get a quote, contact) was found in the homepage HTML.',
        why: 'Traffic without a next step is wasted. One obvious action per page is the difference between a visit and an enquiry.',
        fix: ['Add one primary button above the fold that says what happens next, and repeat it at the end of the page.'],
        effortMinutes: 30,
        impact: 3,
        confidence: 0.7,
      },
      ev.derived(home, 'labels of links and buttons, and the visible text, of the homepage', 'No link or button label and no phrase in the homepage HTML matches buy, book, order, get started, contact or a quote'),
    );
  });

  await r.check('trust.email-auth', () => {
    const spf = summariseSpf(ctx.dns.spf.records);
    const dmarc = summariseDmarc(ctx.dns.dmarc.records);
    const answers = [ev.status(ctx.dns.spf.artefact), ev.status(ctx.dns.dmarc.artefact)].filter(Boolean) as NonNullable<ReturnType<typeof ev.status>>[];

    if (!ctx.dns.spf.records.length && !ctx.dns.dmarc.records.length) {
      const why = ctx.dns.spf.error || ctx.dns.dmarc.error;
      return notMeasured(
        `The DNS TXT lookups for ${ctx.host} did not return a usable answer${why ? ` (${why})` : ''}, so email authentication could not be read. Nothing here is a finding about your domain.`,
        ...answers,
      );
    }

    const spfEvidence = ev.line(ctx.dns.spf.artefact, /v=spf1/i);
    const dmarcEvidence = ev.line(ctx.dns.dmarc.artefact, /v=DMARC1/i);
    const evidence = [...answers, spfEvidence, dmarcEvidence].filter(Boolean) as NonNullable<ReturnType<typeof ev.status>>[];
    const value = {
      spf: spf.record,
      spfQualifier: spf.qualifier,
      spfLookups: spf.lookups,
      dmarc: dmarc.record,
      dmarcPolicy: dmarc.policy,
      dmarcPct: dmarc.pct,
    };

    const enforced = dmarc.policy === 'quarantine' || dmarc.policy === 'reject';
    if (dmarc.present && enforced && spf.present && spf.qualifier === '-all') {
      return pass(value, ...evidence);
    }

    if (!dmarc.present) {
      return failed(
        value,
        {
          severity: 'high',
          title: 'Anyone can send email as your domain',
          evidence: spf.present
            ? `No DMARC record is published at _dmarc.${ctx.host}, so a receiver has no instruction to reject mail that fails your SPF record. Your SPF record is: ${spf.record}`
            : `No DMARC record is published at _dmarc.${ctx.host} and no SPF record is published for ${ctx.host}. A forged sender using your domain is not blocked by either.`,
          why: 'Without DMARC, an attacker can send invoices, password resets or support replies from your domain and most inboxes will deliver them. It is also the first thing a payment provider or a security review looks for.',
          fix: [
            `Publish a DMARC record at _dmarc.${ctx.host} starting at p=none so you can watch the reports without breaking mail.`,
            'Once the reports show only your own senders passing, move the policy to p=quarantine and then p=reject.',
            'Publish SPF as one record ending in -all that lists every service that sends your mail, and keep it under ten DNS lookups.',
          ],
          code: {
            lang: 'txt',
            body: `_dmarc.${ctx.host}.  TXT  "v=DMARC1; p=none; rua=mailto:dmarc@${ctx.host}"\n${ctx.host}.  TXT  "v=spf1 include:YOUR_SENDING_SERVICE -all"`,
          },
          effortMinutes: 20,
          impact: 5,
          confidence: 1,
        },
        ...evidence,
      );
    }

    const parts: string[] = [];
    if (dmarc.policy === 'none') parts.push(`the DMARC policy is p=none${dmarc.pct !== null && dmarc.pct < 100 ? ` at pct=${dmarc.pct}` : ''}, which asks receivers to report but not to block`);
    if (!dmarc.policy) parts.push('the DMARC record does not set a usable policy tag');
    if (!spf.present) parts.push('no SPF record is published');
    if (spf.present && spf.qualifier === '~all') parts.push('the SPF record ends in ~all, a soft fail that many receivers treat as a pass');
    if (spf.present && spf.qualifier !== '-all' && spf.qualifier !== '~all') parts.push('the SPF record does not end in -all');
    if (spf.present && spf.lookups > 10) parts.push(`the SPF record needs ${spf.lookups} DNS lookups, over the limit of ten, which is a permanent error at some receivers`);

    return failed(
      value,
      {
        severity: 'medium',
        title: 'Your domain is only partly protected against forged email',
        evidence: `DMARC is published${dmarc.record ? ` as: ${dmarc.record}` : ''}. ${spf.present ? `SPF is published as: ${spf.record}` : 'No SPF record is published.'} What is not enforced: ${parts.join('; ')}.`,
        why: 'A policy that observes but does not block still lets a forged invoice or password reset reach an inbox. Tightening it is a configuration change, not a code change.',
        fix: [
          'Read the DMARC reports for a few weeks to see every service that sends mail as your domain.',
          'Add each legitimate sender to SPF or give it its own DKIM key.',
          'Then raise the DMARC policy to p=quarantine, and later p=reject, with pct=100.',
        ],
        code: { lang: 'txt', body: `_dmarc.${ctx.host}.  TXT  "v=DMARC1; p=quarantine; pct=100; rua=mailto:dmarc@${ctx.host}"` },
        effortMinutes: 20,
        impact: 3,
        confidence: 1,
      },
      ...evidence,
    );
  });
}
