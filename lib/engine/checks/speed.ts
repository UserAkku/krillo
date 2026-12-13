import type { Asset, Ctx } from '../context';
import { failed, info, notApplicable, notMeasured, pass, type EvidenceRef, type Recorder } from '../record';
import { homeUnreadable, readablePages } from './gates';

export function fmtBytes(n: number): string {
  if (!n || n <= 0) return '0 KB';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / (1024 * 1024)).toFixed(1)} MB`;
}

function shortPath(u: string): string {
  try {
    const p = new URL(u).pathname;
    return p.length > 46 ? '...' + p.slice(-43) : p;
  } catch {
    return u;
  }
}

/** Why the PageSpeed-based checks could not run, in words that blame no one but us or Google. */
function psiGap(ctx: Ctx): string | null {
  const e = ctx.psi?.error;
  if (!e) return null;
  if (e === 'no-api-key') return 'Google PageSpeed Insights was not called: this server has no PageSpeed API key configured. This says nothing about the site.';
  if (e === 'not-requested') return 'Google PageSpeed Insights was not called on this scan.';
  return `Google PageSpeed Insights did not return a result (${e.slice(0, 140)}). This says nothing about the site.`;
}

/** The JSON pointer a metric was read from: field data when Google had it, otherwise the lab run. */
function psiPointer(ctx: Ctx, fieldKey: string, labAudit: string): { pointer: string; raw: unknown } | null {
  const a = ctx.store.get(ctx.psiArtefact);
  if (!a?.body) return null;
  let data: any;
  try { data = JSON.parse(a.body); } catch { return null; }
  const field = data?.loadingExperience?.metrics?.[fieldKey]?.percentile;
  if (typeof field === 'number') return { pointer: `/loadingExperience/metrics/${fieldKey}/percentile`, raw: field };
  const lab = data?.lighthouseResult?.audits?.[labAudit]?.numericValue;
  if (typeof lab === 'number') return { pointer: `/lighthouseResult/audits/${labAudit}/numericValue`, raw: lab };
  return null;
}

export async function speedChecks(ctx: Ctx, r: Recorder): Promise<void> {
  const { ev } = r;
  const psi = ctx.psi;
  const gap = psiGap(ctx);
  const homeGap = homeUnreadable(ctx);
  const source = (pointer: string) => (pointer.startsWith('/loadingExperience') ? 'real visitors over the last 28 days' : 'a lab test on a mid-range phone');
  const psiEv = (p: { pointer: string; raw: unknown }) => ev.json(ctx.psiArtefact, p.pointer, p.raw);

  const lcpAt = psiPointer(ctx, 'LARGEST_CONTENTFUL_PAINT_MS', 'largest-contentful-paint');
  const lcp = psi?.lcp;

  await r.check('speed.lcp-poor', () => {
    if (gap) return notMeasured(gap, ev.status(ctx.psiArtefact));
    if (typeof lcp !== 'number' || !lcpAt) return notMeasured('PageSpeed Insights answered but returned no Largest Contentful Paint value.', ev.status(ctx.psiArtefact));
    const secs = (lcp / 1000).toFixed(1);
    const value = { lcpMs: Math.round(lcp), source: lcpAt.pointer.startsWith('/loading') ? 'field' : 'lab' };
    if (lcp <= 4000) return pass(value, psiEv(lcpAt));
    return failed(
      value,
      {
        severity: 'critical',
        title: `Your main content takes ${secs}s to appear`,
        evidence: `Largest Contentful Paint is ${secs}s, measured from ${source(lcpAt.pointer)}. Google's "good" threshold is 2.5s.`,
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
      },
      psiEv(lcpAt),
    );
  });

  await r.check('speed.lcp-slow', () => {
    if (gap) return notMeasured(gap, ev.status(ctx.psiArtefact));
    if (typeof lcp !== 'number' || !lcpAt) return notMeasured('PageSpeed Insights answered but returned no Largest Contentful Paint value.', ev.status(ctx.psiArtefact));
    if (lcp > 4000) return notApplicable('Largest Contentful Paint is over 4.0s, which "main content appears within 4 seconds" reports.');
    const secs = (lcp / 1000).toFixed(1);
    const value = { lcpMs: Math.round(lcp), source: lcpAt.pointer.startsWith('/loading') ? 'field' : 'lab' };
    if (lcp <= 2500) return pass(value, psiEv(lcpAt));
    return failed(
      value,
      {
        severity: 'high',
        title: `Main content appears in ${secs}s, past Google's threshold`,
        evidence: `Largest Contentful Paint is ${secs}s from ${source(lcpAt.pointer)}. "Good" is 2.5s or less.`,
        why: 'You are in the band where visitors still wait but are already deciding whether to trust the site.',
        fix: ['Compress and preload the hero image, and defer non-critical scripts.'],
        effortMinutes: 30,
        impact: 4,
        confidence: 0.95,
        docs: 'https://web.dev/articles/lcp',
      },
      psiEv(lcpAt),
    );
  });

  await r.check('speed.inp-slow', () => {
    if (gap) return notMeasured(gap, ev.status(ctx.psiArtefact));
    const at = psiPointer(ctx, 'INTERACTION_TO_NEXT_PAINT_MS', '__none__');
    const inp = psi?.inp;
    if (typeof inp !== 'number' || !at) {
      return notMeasured('Google has no real-user data for this site, and a lab run cannot measure how fast taps respond.', ev.status(ctx.psiArtefact));
    }
    const ms = Math.round(inp);
    if (inp <= 200) return pass({ inpMs: ms }, psiEv(at));
    return failed(
      { inpMs: ms },
      {
        severity: inp > 500 ? 'high' : 'medium',
        title: `Taps take ${ms}ms to respond`,
        evidence: `Interaction to Next Paint is ${ms}ms from real visitors over the last 28 days. "Good" is 200ms or less.`,
        why: 'On a phone this is the difference between a page that feels instant and one that feels broken. Long tasks from third-party scripts are the usual cause.',
        fix: ['Load chat widgets, analytics and tag managers after interaction or on idle.', 'Split long JavaScript tasks and remove libraries used on one section only.'],
        effortMinutes: 60,
        impact: 4,
        confidence: 0.9,
        docs: 'https://web.dev/articles/inp',
      },
      psiEv(at),
    );
  });

  await r.check('speed.cls-shift', () => {
    if (gap) return notMeasured(gap, ev.status(ctx.psiArtefact));
    const at = psiPointer(ctx, 'CUMULATIVE_LAYOUT_SHIFT_SCORE', 'cumulative-layout-shift');
    const cls = psi?.cls;
    if (typeof cls !== 'number' || !at) return notMeasured('PageSpeed Insights answered but returned no Cumulative Layout Shift value.', ev.status(ctx.psiArtefact));
    const value = { cls: Number(cls.toFixed(3)), source: at.pointer.startsWith('/loading') ? 'field' : 'lab' };
    if (cls <= 0.1) return pass(value, psiEv(at));
    return failed(
      value,
      {
        severity: cls > 0.25 ? 'high' : 'medium',
        title: `The page jumps while it loads (CLS ${cls.toFixed(2)})`,
        evidence: `Cumulative Layout Shift is ${cls.toFixed(2)}, measured from ${source(at.pointer)}. "Good" is 0.1 or less.`,
        why: 'Layout shifts make people tap the wrong thing, and Google counts the shift in ranking signals.',
        fix: ['Set explicit width and height on every image and embed.', 'Reserve space for banners, fonts and late-loading widgets.'],
        code: { lang: 'html', body: '<img src="/photo.avif" width="1200" height="800" alt="..." />' },
        effortMinutes: 30,
        impact: 3,
        confidence: 0.9,
        docs: 'https://web.dev/articles/cls',
      },
      psiEv(at),
    );
  });

  // Judge server time on the median of every page we fetched, never on one cold request.
  await r.check('speed.slow-server', () => {
    const pages = readablePages(ctx);
    if (!pages.length) return notMeasured(homeGap ?? 'No page could be read, so there is no response time to report.', ev.status(ctx.home.artefact));
    const sorted = pages.filter(p => Number.isFinite(p.ms)).sort((a, b) => a.ms - b.ms);
    if (!sorted.length) return notMeasured('Response times were not recorded.', ev.status(ctx.home.artefact));
    const medianMs = sorted[Math.floor(sorted.length / 2)].ms;
    const evidence = sorted.slice(0, 5).map((p) => ev.derived(p.artefact, 'request start to last byte, from our server', `GET ${p.url} took ${p.ms}ms`));
    const value = { medianMs, pages: sorted.length };
    if (medianMs <= 1200) return pass(value, ...evidence);
    return failed(
      value,
      {
        severity: medianMs > 3000 ? 'high' : 'medium',
        title: `Pages take ${(medianMs / 1000).toFixed(1)}s to start arriving`,
        evidence: `Across ${sorted.length} pages the median response was ${medianMs}ms, measured from our server to yours, before a single image or script.`,
        why: 'Everything else waits behind this. Server time is the part of performance you control, though some of this number is the distance between our server and yours.',
        fix: ['Cache the HTML at the edge, and check for slow database queries or upstream calls on the homepage.'],
        effortMinutes: 60,
        impact: 3,
        confidence: 0.7,
      },
      ...evidence,
    );
  });

  const sized = ctx.assets.filter((a) => a.bytes > 0);
  const sizeEv = (a: Asset): EvidenceRef | null =>
    ev.header(a.artefact, r.store.get(a.artefact)?.responseHeaders['content-range'] ? 'content-range' : 'content-length');
  const noAssetsReason = 'None of the homepage assets we requested reported a size, so we cannot say what the page weighs.';

  await r.check('speed.page-weight', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    if (!ctx.assets.length) return notApplicable('The homepage HTML references no scripts, stylesheets or images.');
    if (!sized.length) return notMeasured(noAssetsReason, ...ctx.assets.slice(0, 3).map((a) => ev.status(a.artefact)));
    const homeBytes = ctx.home.htmlBytes;
    const weight = sized.reduce((s, a) => s + a.bytes, 0) + homeBytes;
    const heaviest = [...sized].sort((a, b) => b.bytes - a.bytes).slice(0, 3);
    const evidence = [ev.derived(ctx.home.artefact, 'bytes of the homepage HTML as received', `Homepage HTML: ${homeBytes} bytes`), ...heaviest.map(sizeEv)];
    const value = { totalBytes: weight, htmlBytes: homeBytes, assetsSized: sized.length, assetsRequested: ctx.assets.length };
    if (weight <= 2_500_000) return pass(value, ...evidence);
    return failed(
      value,
      {
        severity: weight > 5_000_000 ? 'high' : 'medium',
        title: `The homepage loads ${fmtBytes(weight)}`,
        evidence: `${sized.length} assets sized: ${fmtBytes(weight)} total, of which ${fmtBytes(homeBytes)} is HTML. Heaviest: ${heaviest.map((a) => `${shortPath(a.url)} (${fmtBytes(a.bytes)})`).join(', ')}.`,
        why: 'Page weight is paid for twice: once in download time on 4G, and again in the memory a mid-range Android has to spend parsing it.',
        fix: ['Cut the three heaviest assets first.', 'Move images to a CDN that serves WebP/AVIF at the right size.', 'Drop any library used by a single component.'],
        effortMinutes: 90,
        impact: 4,
        confidence: 0.9,
      },
      ...evidence,
    );
  });

  const images = ctx.assets.filter((a) => a.kind === 'image');
  const sizedImages = images.filter((a) => a.bytes > 0);

  await r.check('speed.heavy-images', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    if (!images.length) return notApplicable('The homepage HTML references no images.');
    if (!sizedImages.length) return notMeasured('None of the homepage images reported a size.', ...images.slice(0, 3).map((a) => ev.status(a.artefact)));
    const heavy = sizedImages.filter((a) => a.bytes > 400_000).sort((a, b) => b.bytes - a.bytes);
    const value = { images: sizedImages.length, heavy: heavy.map((a) => ({ url: a.url, bytes: a.bytes })) };
    if (!heavy.length) return pass(value, ...[...sizedImages].sort((a, b) => b.bytes - a.bytes).slice(0, 3).map(sizeEv));
    return failed(
      value,
      {
        severity: heavy[0].bytes > 1_000_000 ? 'high' : 'medium',
        title: `${heavy.length} image${heavy.length > 1 ? 's are' : ' is'} over 400 KB`,
        evidence: heavy.slice(0, 4).map((a) => `${shortPath(a.url)} is ${fmtBytes(a.bytes)} (${a.ext || 'unknown'})`).join('; ') + '.',
        why: 'A single unoptimised hero image is often the whole performance problem. Phones download it at full size no matter how small the screen.',
        fix: ['Re-export each at the displayed size in AVIF or WebP.', 'Add srcset so phones get the small version.', 'Keep product images under 150 KB.'],
        code: { lang: 'html', body: '<img src="/hero-800.avif" srcset="/hero-400.avif 400w, /hero-800.avif 800w, /hero-1600.avif 1600w" sizes="100vw" width="1600" height="900" alt="..." />' },
        effortMinutes: 40,
        impact: 4,
        confidence: 0.95,
      },
      ...heavy.slice(0, 5).map(sizeEv),
    );
  });

  await r.check('speed.legacy-image-format', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    if (!images.length) return notApplicable('The homepage HTML references no images.');
    if (!sizedImages.length) return notMeasured('None of the homepage images reported a size.', ...images.slice(0, 3).map((a) => ev.status(a.artefact)));
    const large = sizedImages.filter((a) => a.bytes > 150_000);
    if (!large.length) return notApplicable('No homepage image is over 150 KB, so format does not matter here.');
    const legacy = large.filter((a) => /^(jpe?g|png|gif)$/i.test(a.ext));
    const value = { large: large.length, legacy: legacy.map((a) => ({ url: a.url, ext: a.ext, bytes: a.bytes })) };
    if (!legacy.length) return pass(value, ...large.slice(0, 3).map((a) => ev.header(a.artefact, 'content-type')));
    return failed(
      value,
      {
        severity: 'medium',
        title: `${legacy.length} image${legacy.length > 1 ? 's use' : ' uses'} an old format`,
        evidence: `${legacy.slice(0, 3).map((a) => `${shortPath(a.url)} (.${a.ext}, ${fmtBytes(a.bytes)})`).join('; ')}.`,
        why: 'WebP is typically 25 to 35 percent smaller than JPEG at the same quality, and AVIF more. Same picture, less weight.',
        fix: ['Convert to WebP or AVIF and keep the original as the fallback only where needed.'],
        effortMinutes: 30,
        impact: 2,
        confidence: 0.85,
      },
      ...legacy.slice(0, 5).flatMap((a) => [ev.header(a.artefact, 'content-type'), sizeEv(a)]),
    );
  });

  await r.check('speed.no-compression', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    const assets = ctx.assets.filter(a => a.kind === 'script' || a.kind === 'style');
    if (!ctx.hasScriptOrStyle) return notApplicable('The homepage loads no external scripts or stylesheets.');
    if (!assets.length) return notMeasured('No scripts or stylesheets were within the asset request limit.');
    const text = assets.filter(a => a.status > 0 && a.status < 400);
    if (!text.length) return notMeasured('All script and stylesheet requests failed. Compression could not be checked.',
      ...assets.slice(0, 3).map(a => ev.status(a.artefact)));
    const big = text.filter((a) => a.bytes > 2048);
    if (!big.length) return notMeasured('No fetched script or stylesheet exceeded the 2 KB threshold for checking compression.',
      ...text.slice(0, 3).map(a => ev.status(a.artefact)));
    const plain = big.filter((a) => !a.encoding);
    const value = { checked: big.length, uncompressed: plain.map((a) => ({ url: a.url, bytes: a.bytes })) };
    if (!plain.length) return pass(value, ...big.slice(0, 4).map((a) => ev.header(a.artefact, 'content-encoding')));
    return failed(
      value,
      {
        severity: 'medium',
        title: `${plain.length} script or stylesheet file${plain.length > 1 ? 's are' : ' is'} sent uncompressed`,
        evidence: plain.slice(0, 4).map((a) => `${shortPath(a.url)} (${fmtBytes(a.bytes)}, no content-encoding)`).join('; ') + '.',
        why: 'Gzip or Brotli cuts text files by 70 percent or more. This is a server setting, not a code change.',
        fix: ['Enable Brotli (or gzip) for text/html, css, js, svg and json at the CDN or server.'],
        effortMinutes: 15,
        impact: 3,
        confidence: 0.9,
      },
      ...plain.slice(0, 5).map((a) => ev.header(a.artefact, 'content-encoding')),
    );
  });

  await r.check('speed.weak-cache', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    const candidates = ctx.assets.filter((a) => a.kind !== 'other' && a.bytes > 0);
    if (!ctx.assets.length) return notApplicable('The homepage HTML references no static files.');
    if (!candidates.length) return notMeasured(noAssetsReason, ...ctx.assets.slice(0, 3).map((a) => ev.status(a.artefact)));
    const weak = candidates.filter((a) => {
      const m = (a.cacheControl || '').match(/max-age=(\d+)/i);
      return !m || parseInt(m[1], 10) < 86400;
    });
    const value = { checked: candidates.length, weak: weak.map((a) => ({ url: a.url, cacheControl: a.cacheControl || null })) };
    if (weak.length === 0) return pass(value, ...candidates.slice(0, 4).map((a) => ev.header(a.artefact, 'cache-control')));
    return failed(
      value,
      {
        severity: weak.length < 3 ? 'low' : 'medium',
        title: weak.length === 1 ? '1 static file is not cached for long' : `${weak.length} static files are not cached for long`,
        evidence: weak.length === 1
          ? `${shortPath(weak[0].url)} has no max-age or one below a day.`
          : `These carry no max-age or less than a day: ${weak.slice(0, 4).map((a) => shortPath(a.url)).join(', ')}.`,
        why: 'Without a long cache, every repeat visit re-downloads the same files, and your CDN cannot absorb traffic spikes.',
        fix: ['Serve hashed filenames with Cache-Control: public, max-age=31536000, immutable.'],
        code: { lang: 'txt', body: 'Cache-Control: public, max-age=31536000, immutable' },
        effortMinutes: 20,
        impact: 2,
        confidence: 0.85,
      },
      ...weak.slice(0, 5).map((a) => ev.header(a.artefact, 'cache-control')),
    );
  });

  await r.check('speed.render-blocking', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    const tags = ctx.home.parsed.tags;
    const scripts = tags.filter((t) => t.name === 'script' && t.attrs.src && !('async' in t.attrs) && !('defer' in t.attrs) && !/module/.test(t.attrs.type || ''));
    const styles = tags.filter((t) => t.name === 'link' && (t.attrs.rel || '').toLowerCase().includes('stylesheet'));
    const blocking = scripts.length + styles.length;
    const evidence = [
      ev.derived(ctx.home.artefact, 'script tags without async/defer/module plus stylesheet links', `${scripts.length} blocking script tags and ${styles.length} stylesheet links in the homepage HTML`),
      ...[...scripts, ...styles].slice(0, 4).map((t) => ev.offset(ctx.home.artefact, t.index)),
    ];
    const value = { blockingScripts: scripts.length, stylesheets: styles.length };
    if (blocking <= 2) return pass(value, ...evidence);
    return failed(
      value,
      {
        severity: blocking > 6 ? 'high' : 'medium',
        title: `${blocking} files block the first paint`,
        evidence: `${scripts.length} script tags without async or defer, plus ${styles.length} stylesheets.`,
        why: 'A blocking file in the head means the browser draws nothing until it has downloaded and parsed it.',
        fix: ['Add defer to scripts that are not needed for the first paint.', 'Inline the small critical CSS and load the rest without blocking.'],
        code: { lang: 'html', body: '<script src="/app.js" defer></script>' },
        effortMinutes: 30,
        impact: 3,
        confidence: 0.85,
      },
      ...evidence,
    );
  });

  await r.check('speed.third-party', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    const hosts = new Set<string>();
    for (const a of ctx.assets) {
      if (!a.thirdParty) continue;
      try { hosts.add(new URL(a.url).hostname); } catch { /* ignore */ }
    }
    const list = [...hosts].sort();
    const evidence = [ev.derived(ctx.home.artefact, 'distinct hosts of assets referenced by the homepage HTML, other than the site itself', `${list.length} third-party hosts: ${list.join(', ') || 'none'}`)];
    if (list.length <= 8) return pass({ thirdPartyHosts: list }, ...evidence);
    return failed(
      { thirdPartyHosts: list },
      {
        severity: 'medium',
        title: `${list.length} third-party domains load with your page`,
        evidence: `Third-party hosts include ${list.slice(0, 6).join(', ')}${list.length > 6 ? ' and more' : ''}.`,
        why: 'Each domain is another DNS lookup, TLS handshake and a script you do not control. They are the most common cause of slow interaction on phones.',
        fix: ['Remove the ones nobody uses.', 'Load the rest after interaction, or through a single tag manager with a consent gate.'],
        effortMinutes: 45,
        impact: 3,
        confidence: 0.85,
      },
      ...evidence,
    );
  });

  const imgs = ctx.home.parsed.tags.filter((t) => t.name === 'img');

  await r.check('speed.images-no-dimensions', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    if (!imgs.length) return notApplicable('The homepage HTML has no img tags.');
    const noDims = imgs.filter((t) => !(t.attrs.width && t.attrs.height) && !/aspect-ratio/i.test(t.attrs.style || ''));
    const value = { images: imgs.length, withoutDimensions: noDims.length };
    if (noDims.length === 0) return pass(value, ...imgs.slice(0, 3).map((t) => ev.offset(ctx.home.artefact, t.index)));
    return failed(
      value,
      {
        severity: noDims.length < 2 ? 'low' : 'medium',
        title: noDims.length === 1 ? '1 image is missing dimensions' : `${noDims.length} images have no width and height, so the page jumps as they load`,
        evidence: noDims.length === 1
          ? `${shortPath(noDims[0].attrs.src || 'The inline image')} is missing width or height and has no inline aspect ratio.`
          : `${noDims.length} of ${imgs.length} img tags on the homepage set neither width nor height, for example ${shortPath(noDims[0].attrs.src || 'inline image')}.`,
        why: 'The browser reserves no space for an image without dimensions, so everything below it shifts down when the image arrives. That shift is what Cumulative Layout Shift measures, and it makes people tap the wrong link.',
        fix: ['Add width and height attributes matching the real aspect ratio.', 'Or set aspect-ratio in CSS on the image container.'],
        code: { lang: 'html', body: '<img src="/photo.avif" width="1200" height="800" alt="..." />' },
        effortMinutes: 30,
        impact: 3,
        confidence: 0.9,
      },
      ...noDims.slice(0, 5).map((t) => ev.offset(ctx.home.artefact, t.index)),
    );
  });

  await r.check('speed.no-lazy-loading', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    if (imgs.length < 6) return notApplicable(`The homepage has ${imgs.length} img tag${imgs.length === 1 ? '' : 's'}; lazy loading matters from about six.`);
    const eager = imgs.filter((t) => !('loading' in t.attrs) && !('fetchpriority' in t.attrs));
    const value = { images: imgs.length, withoutStrategy: eager.length };
    if (eager.length === 0) return pass(value, ...imgs.slice(0, 3).map((t) => ev.offset(ctx.home.artefact, t.index)));
    return failed(
      value,
      {
        severity: 'low',
        title: eager.length < 4 ? `${eager.length} ${eager.length === 1 ? 'image loads' : 'images load'} eagerly without a loading hint` : `${eager.length} images load immediately, including ones far below the fold`,
        evidence: `Only ${imgs.length - eager.length} of ${imgs.length} images on the homepage declare a loading strategy.`,
        why: 'Images below the fold compete with the ones the visitor can actually see, and delay the first paint on a phone.',
        fix: ['Add loading="lazy" to every image that is not in the first screen, and fetchpriority="high" to the one that is.'],
        code: { lang: 'html', body: '<img src="/photo.avif" loading="lazy" width="800" height="600" alt="..." />' },
        effortMinutes: 15,
        impact: 2,
        confidence: 0.85,
      },
      ...eager.slice(0, 5).map((t) => ev.offset(ctx.home.artefact, t.index)),
    );
  });

  await r.check('speed.large-html', () => {
    if (homeGap) return notMeasured(homeGap, ev.status(ctx.home.artefact));
    const bytes = ctx.home.htmlBytes;
    const evidence = [ev.derived(ctx.home.artefact, 'bytes of the homepage HTML as received', `Homepage HTML: ${bytes} bytes (${fmtBytes(bytes)})`), ev.status(ctx.home.artefact)];
    if (bytes <= 120_000) return pass({ htmlBytes: bytes }, ...evidence);
    return failed(
      { htmlBytes: bytes },
      {
        severity: 'medium',
        title: `The HTML itself is ${fmtBytes(bytes)}`,
        evidence: `The homepage document is ${fmtBytes(bytes)} before any asset is fetched.`,
        why: 'A large document delays the first paint and usually means content is being inlined that should be fetched or rendered on the server.',
        fix: ['Move inline data to a JSON endpoint or an island that loads after paint.', 'Check for inlined base64 images in the HTML.'],
        effortMinutes: 45,
        impact: 2,
        confidence: 0.8,
      },
      ...evidence,
    );
  });

  // Not a finding about the site: it records which source the speed checks above used.
  await r.check('speed.no-field-data', () => {
    if (gap) return notMeasured(gap, ev.status(ctx.psiArtefact));
    if (psi.source === 'field') {
      return pass({ source: 'field' }, lcpAt ? psiEv(lcpAt) : ev.status(ctx.psiArtefact));
    }
    return info({ source: 'lab' }, ev.json(ctx.psiArtefact, '/loadingExperience', null), ev.status(ctx.psiArtefact));
  });
}
