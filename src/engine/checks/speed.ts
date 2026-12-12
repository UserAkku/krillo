import type { Ctx } from '../context';
import type { Finding } from '../types';

export function fmtBytes(n: number): string {
  if (!n || n <= 0) return '0 KB';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function shortPath(u: string): string {
  try {
    const url = new URL(u);
    const p = url.pathname;
    return p.length > 46 ? '...' + p.slice(-43) : p;
  } catch {
    return u;
  }
}

export function speedChecks(ctx: Ctx): Finding[] {
  const out: Finding[] = [];
  const psi = ctx.psi;
  const lcp = psi?.lcp;
  const inp = psi?.inp;
  const cls = psi?.cls;
  const sourceWord = psi?.source === 'field' ? 'real visitors over the last 28 days' : 'a lab test on a mid-range phone';

  if (typeof lcp === 'number' && lcp > 0) {
    const secs = (lcp / 1000).toFixed(1);
    if (lcp > 4000) {
      out.push({
        id: 'speed.lcp-poor',
        pillar: 'speed',
        severity: 'critical',
        title: `Your main content takes ${secs}s to appear`,
        evidence: `Largest Contentful Paint is ${secs}s, measured from ${sourceWord}. Google's "good" threshold is 2.5s.`,
        why: 'This is the moment a visitor sees something useful. Past three seconds, a large share of phone visitors leave before they ever see what you sell.',
        fix: [
          'Find the largest element above the fold (usually the hero image or a big heading blocked by a font).',
          'Serve that image in WebP or AVIF at the size it is displayed, with width and height set, and preload it.',
          'Remove any script that blocks the first paint.',
        ],
        code: { lang: 'html', body: '<link rel="preload" as="image" href="/hero-1200.avif" fetchpriority="high" />' },
        effortMinutes: 45,
        impact: 5,
        confidence: 0.95,
        docs: 'https://web.dev/articles/lcp',
      });
    } else if (lcp > 2500) {
      out.push({
        id: 'speed.lcp-slow',
        pillar: 'speed',
        severity: 'high',
        title: `Main content appears in ${secs}s, past Google's threshold`,
        evidence: `Largest Contentful Paint is ${secs}s from ${sourceWord}. "Good" is 2.5s or less.`,
        why: 'You are in the band where visitors still wait but are already deciding whether to trust the site.',
        fix: ['Compress and preload the hero image, and defer non-critical scripts.'],
        effortMinutes: 30,
        impact: 4,
        confidence: 0.95,
        docs: 'https://web.dev/articles/lcp',
      });
    }
  }

  if (typeof inp === 'number' && inp > 200) {
    const ms = Math.round(inp);
    out.push({
      id: 'speed.inp-slow',
      pillar: 'speed',
      severity: inp > 500 ? 'high' : 'medium',
      title: `Taps take ${ms}ms to respond`,
      evidence: `Interaction to Next Paint is ${ms}ms from ${sourceWord}. "Good" is 200ms or less.`,
      why: 'On a phone this is the difference between a page that feels instant and one that feels broken. Long tasks from third-party scripts are the usual cause.',
      fix: ['Load chat widgets, analytics and tag managers after interaction or on idle.', 'Split long JavaScript tasks and remove libraries used on one section only.'],
      effortMinutes: 60,
      impact: 4,
      confidence: 0.9,
      docs: 'https://web.dev/articles/inp',
    });
  }

  if (typeof cls === 'number' && cls > 0.1) {
    out.push({
      id: 'speed.cls-shift',
      pillar: 'speed',
      severity: cls > 0.25 ? 'high' : 'medium',
      title: `The page jumps while it loads (CLS ${cls.toFixed(2)})`,
      evidence: `Cumulative Layout Shift is ${cls.toFixed(2)}. "Good" is 0.1 or less.`,
      why: 'Layout shifts make people tap the wrong thing, and Google counts the shift in ranking signals.',
      fix: ['Set explicit width and height on every image and embed.', 'Reserve space for banners, fonts and late-loading widgets.'],
      code: { lang: 'html', body: '<img src="/photo.avif" width="1200" height="800" alt="..." />' },
      effortMinutes: 30,
      impact: 3,
      confidence: 0.9,
      docs: 'https://web.dev/articles/cls',
    });
  }

  // Judge server time on the median of every page we fetched, never on one cold request:
  // a single fetch also carries the network distance between our edge and the site.
  const timings = ctx.pages.map((p) => p.ms).filter((m) => m > 0).sort((a, b) => a - b);
  const medianMs = timings.length ? timings[Math.floor(timings.length / 2)] : 0;
  if (medianMs > 1200) {
    out.push({
      id: 'speed.slow-server',
      pillar: 'speed',
      severity: medianMs > 3000 ? 'high' : 'medium',
      title: `Pages take ${(medianMs / 1000).toFixed(1)}s to start arriving`,
      evidence: `Across ${timings.length} pages the median response was ${medianMs}ms, measured from our edge to yours, before a single image or script.`,
      why: 'Everything else waits behind this. Server time is the part of performance you control, though some of this number is the distance between our server and yours.',
      fix: ['Cache the HTML at the edge, and check for slow database queries or upstream calls on the homepage.'],
      effortMinutes: 60,
      impact: 3,
      confidence: 0.7,
    });
  }

  const knownBytes = ctx.assets.filter((a) => a.bytes > 0);
  const totalWeight = knownBytes.reduce((s, a) => s + a.bytes, 0);
  const homeBytes = ctx.home.htmlBytes;
  if (totalWeight > 0) {
    const weight = totalWeight + homeBytes;
    if (weight > 2_500_000) {
      out.push({
        id: 'speed.page-weight',
        pillar: 'speed',
        severity: weight > 5_000_000 ? 'high' : 'medium',
        title: `The homepage loads ${fmtBytes(weight)}`,
        evidence: `${ctx.assets.length} assets measured: ${fmtBytes(weight)} total, of which ${fmtBytes(homeBytes)} is HTML. Heaviest: ${knownBytes.sort((a, b) => b.bytes - a.bytes).slice(0, 3).map((a) => `${shortPath(a.url)} (${fmtBytes(a.bytes)})`).join(', ')}.`,
        why: 'Page weight is paid for twice: once in download time on 4G, and again in the memory a mid-range Android has to spend parsing it.',
        fix: ['Cut the three heaviest assets first.', 'Move images to a CDN that serves WebP/AVIF at the right size.', 'Drop any library used by a single component.'],
        effortMinutes: 90,
        impact: 4,
        confidence: 0.9,
      });
    }

    const heavyImages = ctx.assets.filter((a) => a.kind === 'image' && a.bytes > 400_000).sort((a, b) => b.bytes - a.bytes);
    if (heavyImages.length) {
      out.push({
        id: 'speed.heavy-images',
        pillar: 'speed',
        severity: heavyImages[0].bytes > 1_000_000 ? 'high' : 'medium',
        title: `${heavyImages.length} image${heavyImages.length > 1 ? 's are' : ' is'} over 400 KB`,
        evidence: heavyImages.slice(0, 4).map((a) => `${shortPath(a.url)} is ${fmtBytes(a.bytes)} (${a.ext || 'unknown'})`).join('; ') + '.',
        why: 'A single unoptimised hero image is often the whole performance problem. Phones download it at full size no matter how small the screen.',
        fix: ['Re-export each at the displayed size in AVIF or WebP.', 'Add srcset so phones get the small version.', 'Keep product images under 150 KB.'],
        code: { lang: 'html', body: '<img src="/hero-800.avif" srcset="/hero-400.avif 400w, /hero-800.avif 800w, /hero-1600.avif 1600w" sizes="100vw" width="1600" height="900" alt="..." />' },
        effortMinutes: 40,
        impact: 4,
        confidence: 0.95,
      });
    }

    const legacy = ctx.assets.filter((a) => a.kind === 'image' && /^(jpe?g|png|gif)$/i.test(a.ext) && a.bytes > 150_000);
    if (legacy.length) {
      out.push({
        id: 'speed.legacy-image-format',
        pillar: 'speed',
        severity: 'medium',
        title: `${legacy.length} image${legacy.length > 1 ? 's use' : ' uses'} an old format`,
        evidence: `${legacy.slice(0, 3).map((a) => `${shortPath(a.url)} (.${a.ext}, ${fmtBytes(a.bytes)})`).join('; ')}.`,
        why: 'WebP is typically 25 to 35 percent smaller than JPEG at the same quality, and AVIF more. Same picture, less weight.',
        fix: ['Convert to WebP or AVIF and keep the original as the fallback only where needed.'],
        effortMinutes: 30,
        impact: 2,
        confidence: 0.85,
      });
    }

    const noCompression = ctx.assets.filter((a) => (a.kind === 'script' || a.kind === 'style') && !a.encoding && a.bytes > 2048);
    if (noCompression.length) {
      out.push({
        id: 'speed.no-compression',
        pillar: 'speed',
        severity: 'medium',
        title: `${noCompression.length} script or stylesheet file${noCompression.length > 1 ? 's are' : ' is'} sent uncompressed`,
        evidence: noCompression.slice(0, 4).map((a) => `${shortPath(a.url)} (${fmtBytes(a.bytes)}, no content-encoding)`).join('; ') + '.',
        why: 'Gzip or Brotli cuts text files by 70 percent or more. This is a server setting, not a code change.',
        fix: ['Enable Brotli (or gzip) for text/html, css, js, svg and json at the CDN or server.'],
        effortMinutes: 15,
        impact: 3,
        confidence: 0.9,
      });
    }

    const weakCache = ctx.assets.filter((a) => {
      if (a.kind === 'other' || !a.bytes) return false;
      const m = (a.cacheControl || '').match(/max-age=(\d+)/i);
      return !m || parseInt(m[1], 10) < 86400;
    });
    if (weakCache.length >= 3) {
      out.push({
        id: 'speed.weak-cache',
        pillar: 'speed',
        severity: 'medium',
        title: `${weakCache.length} static files are not cached for long`,
        evidence: `These carry no max-age or less than a day: ${weakCache.slice(0, 4).map((a) => shortPath(a.url)).join(', ')}.`,
        why: 'Without a long cache, every repeat visit re-downloads the same files, and your CDN cannot absorb traffic spikes.',
        fix: ['Serve hashed filenames with Cache-Control: public, max-age=31536000, immutable.'],
        code: { lang: 'txt', body: 'Cache-Control: public, max-age=31536000, immutable' },
        effortMinutes: 20,
        impact: 2,
        confidence: 0.85,
      });
    }
  }

  const headEnd = ctx.home.parsed.tags.length;
  void headEnd;
  const blockingScripts = ctx.home.parsed.tags.filter((t) => {
    if (t.name !== 'script' || !t.attrs.src) return false;
    return !('async' in t.attrs) && !('defer' in t.attrs) && !/module/.test(t.attrs.type || '');
  });
  const stylesheets = ctx.home.parsed.tags.filter((t) => t.name === 'link' && (t.attrs.rel || '').toLowerCase().includes('stylesheet'));
  const blocking = blockingScripts.length + stylesheets.length;
  if (blocking > 2) {
    out.push({
      id: 'speed.render-blocking',
      pillar: 'speed',
      severity: blocking > 6 ? 'high' : 'medium',
      title: `${blocking} files block the first paint`,
      evidence: `${blockingScripts.length} script tags without async or defer, plus ${stylesheets.length} stylesheets, all in the head.`,
      why: 'A blocking file in the head means the browser draws nothing until it has downloaded and parsed it.',
      fix: ['Add defer to scripts that are not needed for the first paint.', 'Inline the small critical CSS and load the rest without blocking.'],
      code: { lang: 'html', body: '<script src="/app.js" defer></script>' },
      effortMinutes: 30,
      impact: 3,
      confidence: 0.85,
    });
  }

  const thirdPartyHosts = new Set<string>();
  for (const a of ctx.assets) {
    if (!a.thirdParty) continue;
    try { thirdPartyHosts.add(new URL(a.url).hostname); } catch { /* ignore */ }
  }
  if (thirdPartyHosts.size > 8) {
    out.push({
      id: 'speed.third-party',
      pillar: 'speed',
      severity: 'medium',
      title: `${thirdPartyHosts.size} third-party domains load with your page`,
      evidence: `Third-party hosts include ${[...thirdPartyHosts].slice(0, 6).join(', ')}${thirdPartyHosts.size > 6 ? ' and more' : ''}.`,
      why: 'Each domain is another DNS lookup, TLS handshake and a script you do not control. They are the most common cause of slow interaction on phones.',
      fix: ['Remove the ones nobody uses.', 'Load the rest after interaction, or through a single tag manager with a consent gate.'],
      effortMinutes: 45,
      impact: 3,
      confidence: 0.85,
    });
  }


  const imgs = ctx.home.parsed.tags.filter((t) => t.name === 'img');
  const noDims = imgs.filter((t) => !(t.attrs.width && t.attrs.height) && !/aspect-ratio/i.test(t.attrs.style || ''));
  if (noDims.length >= 2) {
    out.push({
      id: 'speed.images-no-dimensions',
      pillar: 'speed',
      severity: 'medium',
      title: `${noDims.length} images have no width and height, so the page jumps as they load`,
      evidence: `${noDims.length} of ${imgs.length} img tags on the homepage set neither width nor height, for example ${shortPath(noDims[0].attrs.src || 'inline image')}.`,
      why: 'The browser reserves no space for an image without dimensions, so everything below it shifts down when the image arrives. That shift is what Cumulative Layout Shift measures, and it makes people tap the wrong link.',
      fix: ['Add width and height attributes matching the real aspect ratio.', 'Or set aspect-ratio in CSS on the image container.'],
      code: { lang: 'html', body: '<img src="/photo.avif" width="1200" height="800" alt="..." />' },
      effortMinutes: 30,
      impact: 3,
      confidence: 0.9,
    });
  }

  const lazyCandidates = imgs.filter((t) => !('loading' in t.attrs) && !('fetchpriority' in t.attrs));
  if (imgs.length >= 6 && lazyCandidates.length >= 4) {
    out.push({
      id: 'speed.no-lazy-loading',
      pillar: 'speed',
      severity: 'low',
      title: `${lazyCandidates.length} images load immediately, including ones far below the fold`,
      evidence: `Only ${imgs.length - lazyCandidates.length} of ${imgs.length} images on the homepage declare a loading strategy.`,
      why: 'Images below the fold compete with the ones the visitor can actually see, and delay the first paint on a phone.',
      fix: ['Add loading="lazy" to every image that is not in the first screen, and fetchpriority="high" to the one that is.'],
      code: { lang: 'html', body: '<img src="/photo.avif" loading="lazy" width="800" height="600" alt="..." />' },
      effortMinutes: 15,
      impact: 2,
      confidence: 0.85,
    });
  }

  if (ctx.home.htmlBytes > 120_000) {
    out.push({
      id: 'speed.large-html',
      pillar: 'speed',
      severity: 'medium',
      title: `The HTML itself is ${fmtBytes(ctx.home.htmlBytes)}`,
      evidence: `The homepage document is ${fmtBytes(ctx.home.htmlBytes)} before any asset is fetched.`,
      why: 'A large document delays the first paint and usually means content is being inlined that should be fetched or rendered on the server.',
      fix: ['Move inline data to a JSON endpoint or an island that loads after paint.', 'Check for inlined base64 images in the HTML.'],
      effortMinutes: 45,
      impact: 2,
      confidence: 0.8,
    });
  }

  if (psi?.error) {
    out.push({
      id: 'speed.no-field-data',
      pillar: 'speed',
      severity: 'low',
      title: 'Speed is measured from your files, not from visitor data',
      evidence: `Real-user field data needs a Google API key and enough traffic (${psi.error}). Every speed number here was measured from what your page actually serves.`,
      why: 'Google only reports real-user data once a site has enough traffic, so a new or low-traffic site is judged on lab tests instead.',
      fix: ['Nothing to fix. Treat the measured file sizes and blocking counts as the source of truth until field data exists.'],
      effortMinutes: 0,
      impact: 1,
      confidence: 1,
    });
  }

  return out;
}
