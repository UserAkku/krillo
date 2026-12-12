import type { Ctx } from '../context';
import type { Finding } from '../types';

export function trustChecks(ctx: Ctx): Finding[] {
  const out: Finding[] = [];
  const h = ctx.home.headers;
  const html = ctx.home.parsed;

  if (!h['strict-transport-security']) {
    out.push({
      id: 'trust.no-hsts',
      pillar: 'trust',
      severity: 'medium',
      title: 'No HSTS header',
      evidence: 'strict-transport-security is absent from the homepage response.',
      why: 'Without HSTS the first request of a visit can still travel over plain http, where it can be intercepted on public Wi-Fi.',
      fix: ['Send Strict-Transport-Security once you are sure every subdomain is https.'],
      code: { lang: 'txt', body: 'Strict-Transport-Security: max-age=31536000; includeSubDomains' },
      effortMinutes: 10,
      impact: 2,
      confidence: 1,
    });
  }

  const csp = h['content-security-policy'];
  if (!csp) {
    out.push({
      id: 'trust.no-csp',
      pillar: 'trust',
      severity: 'medium',
      title: 'No Content-Security-Policy',
      evidence: 'content-security-policy is absent.',
      why: 'CSP is the main defence that stops an injected script from stealing card details or session cookies. Every payment review asks about it.',
      fix: ['Start in report-only mode with a policy that lists your real script and image sources, then enforce it.'],
      code: { lang: 'txt', body: "Content-Security-Policy-Report-Only: default-src 'self'; img-src 'self' data: https:; script-src 'self'" },
      effortMinutes: 60,
      impact: 3,
      confidence: 0.95,
    });
  }

  if (!h['x-content-type-options']) {
    out.push({
      id: 'trust.no-nosniff',
      pillar: 'trust',
      severity: 'low',
      title: 'Missing X-Content-Type-Options: nosniff',
      evidence: 'x-content-type-options is absent.',
      why: 'Without nosniff a browser may treat an uploaded file as a script and run it.',
      fix: ['Add the header at the server or CDN.'],
      code: { lang: 'txt', body: 'X-Content-Type-Options: nosniff' },
      effortMinutes: 5,
      impact: 1,
      confidence: 1,
    });
  }

  const frameProtection = h['x-frame-options'] || (csp && /frame-ancestors/i.test(csp));
  if (!frameProtection) {
    out.push({
      id: 'trust.no-frame-protection',
      pillar: 'trust',
      severity: 'medium',
      title: 'The site can be framed by any other site',
      evidence: 'Neither x-frame-options nor a CSP frame-ancestors rule is present.',
      why: 'Framing is how clickjacking works: your login or checkout is placed invisibly inside another page so a tap lands on your button.',
      fix: ['Send X-Frame-Options: SAMEORIGIN, or frame-ancestors in the CSP.'],
      code: { lang: 'txt', body: 'X-Frame-Options: SAMEORIGIN' },
      effortMinutes: 10,
      impact: 2,
      confidence: 1,
    });
  }

  const insecureResources: string[] = [];
  for (const t of html.tags) {
    const ref = t.attrs.src || t.attrs.href || '';
    if (/^http:\/\//i.test(ref) && ctx.origin.startsWith('https://')) insecureResources.push(ref);
  }
  if (insecureResources.length) {
    out.push({
      id: 'trust.mixed-content',
      pillar: 'trust',
      severity: 'high',
      title: `${insecureResources.length} resource${insecureResources.length > 1 ? 's load' : ' loads'} over plain http on an https page`,
      evidence: insecureResources.slice(0, 4).join(', ') + '.',
      why: 'Browsers block or warn on mixed content. Chrome shows "Not secure" in the address bar, which kills trust at checkout.',
      fix: ['Change every http:// asset URL to https:// or a protocol-relative path.', 'Check CSS files too: background images are a common miss.'],
      effortMinutes: 20,
      impact: 4,
      confidence: 0.95,
    });
  }

  const exposed: string[] = [];
  for (const [path, info] of Object.entries(ctx.probes)) {
    const isHtml = /text\/html/i.test(info.contentType);
    if (info.status === 200 && !isHtml) exposed.push(path);
  }
  if (exposed.length) {
    out.push({
      id: 'trust.exposed-files',
      pillar: 'trust',
      severity: 'critical',
      title: `${exposed.length} private file${exposed.length > 1 ? 's are' : ' is'} readable from the internet`,
      evidence: exposed.map((p) => `${p} answers 200 with a non-HTML content type`).join('; ') + '.',
      why: 'An exposed .env leaks database passwords and API keys. An exposed .git directory lets anyone download your whole source history.',
      fix: ['Block dotfiles and config files at the server or CDN.', 'Rotate any secret that was reachable, then confirm each path returns 403 or 404.'],
      code: { lang: 'txt', file: 'nginx', body: 'location ~ /\\.(env|git) { deny all; return 404; }' },
      effortMinutes: 30,
      impact: 5,
      confidence: 0.9,
      pages: exposed,
    });
  }

  const setCookie = h['set-cookie'] || '';
  if (setCookie && !/secure/i.test(setCookie)) {
    out.push({
      id: 'trust.cookie-flags',
      pillar: 'trust',
      severity: 'medium',
      title: 'A cookie is set without the Secure flag',
      evidence: `Set-Cookie received: ${setCookie.slice(0, 90)}${setCookie.length > 90 ? '...' : ''}`,
      why: 'Without Secure, the cookie can be sent over plain http; without HttpOnly, any injected script can read it.',
      fix: ['Set Secure, HttpOnly and SameSite=Lax on session cookies.'],
      code: { lang: 'txt', body: 'Set-Cookie: session=...; Secure; HttpOnly; SameSite=Lax; Path=/' },
      effortMinutes: 15,
      impact: 3,
      confidence: 0.8,
    });
  }

  const text = html.text.toLowerCase();
  const linkRefs = html.tags.filter((t) => t.name === 'a').map((t) => (t.attrs.href || '').toLowerCase());
  const hasContact = linkRefs.some((l) => l.startsWith('mailto:') || l.startsWith('tel:')) || /\bcontact\b/.test(text);
  if (!hasContact) {
    out.push({
      id: 'trust.no-contact',
      pillar: 'trust',
      severity: 'medium',
      title: 'No visible way to contact you',
      evidence: 'No mailto or tel link and no contact page link was found on the homepage.',
      why: 'A visitor who cannot find a phone number or email assumes the business is not real, and leaves without telling you.',
      fix: ['Put a contact link in the header or footer, with a real email or phone number.'],
      effortMinutes: 15,
      impact: 3,
      confidence: 0.8,
    });
  }

  const hasPrivacy = linkRefs.some((l) => /privacy/.test(l)) || /privacy policy/.test(text);
  if (!hasPrivacy) {
    out.push({
      id: 'trust.no-privacy',
      pillar: 'trust',
      severity: 'medium',
      title: 'No privacy policy link',
      evidence: 'No link to a privacy policy was found on the homepage.',
      why: 'If you collect an email, a phone number or analytics, most jurisdictions require a privacy notice, and ad platforms reject accounts without one.',
      fix: ['Publish a short privacy page that names what you collect and how to have it deleted, and link it in the footer.'],
      effortMinutes: 30,
      impact: 2,
      confidence: 0.75,
    });
  }

  const hasCta = html.tags.some((t) => {
    if (!['a', 'button'].includes(t.name)) return false;
    const label = ((t.attrs['aria-label'] || '') + ' ' + (t.attrs.value || '')).toLowerCase();
    return /buy|shop|order|book|get|start|try|contact|enquir|quote|call|add to (cart|bag)|subscribe|sign up/.test(label);
  }) || /add to (cart|bag)|buy now|shop now|book now|get started|request a quote/.test(text);
  if (!hasCta) {
    out.push({
      id: 'trust.no-cta',
      pillar: 'trust',
      severity: 'medium',
      title: 'No clear next step on the homepage',
      evidence: 'No button or link with an action label (buy, book, order, get a quote, contact) was found in the homepage HTML.',
      why: 'Traffic without a next step is wasted. One obvious action per page is the difference between a visit and an enquiry.',
      fix: ['Add one primary button above the fold that says what happens next, and repeat it at the end of the page.'],
      effortMinutes: 30,
      impact: 3,
      confidence: 0.7,
    });
  }

  return out;
}
