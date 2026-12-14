/**
 * The fix, written next to each check in the catalogue.
 *
 * Keyed by check id and read by the checklist page, which throws at build time
 * if a check in /schema/check-catalog.json has no fix here. A new check cannot
 * ship and quietly leave the published checklist one item short.
 */
export const FIXES: Record<string, string> = {
  "ai.robots-blocks-all":
    "Remove the blanket Disallow: / from the User-agent: * and Googlebot groups in robots.txt, and list only the paths you actually want kept out.",
  "ai.robots-blocks-ai-bots":
    "Read the User-agent groups for GPTBot, ClaudeBot, PerplexityBot and Google-Extended. A group that disallows / means that assistant cannot fetch the page at all.",
  "ai.firewall-blocks-ai":
    "Serve AI crawlers the same HTML a browser gets. A Cloudflare or WAF bot rule that answers 403 is invisible in your browser and total for an assistant.",
  "ai.content-not-in-html":
    "Render the text on the server. If the body is empty in the raw HTML and only fills in after JavaScript runs, most fetchers read an empty page.",
  "ai.no-organization-schema":
    "Add Organization JSON-LD once, in the layout: name, url, logo and a contact point. It is what ties the site to a real, named entity.",
  "ai.schema-no-sameas":
    "List the profiles you control in the Organization's sameAs array: LinkedIn, GitHub, X, Crunchbase. Only ones you control.",
  "ai.no-content-schema":
    "Add page-level JSON-LD that matches what the page shows: Article for a post, Product for a product, FAQPage for questions you answer on the page.",
  "ai.thin-content":
    "Give the page the facts people ask about: what it is, who it is for, prices, sizes, timelines, locations. A page with nothing specific gets skipped for quotes.",
  "ai.no-llms-txt":
    "Publish /llms.txt: a Markdown file with an H1, a one-line summary and links to your main pages.",
  "ai.noindex-pages":
    "Remove noindex from the pages you want found, and keep it only on pages that should stay out of every index.",

  "search.missing-title":
    "Give every page a <title>. Use one template and let the page's own subject fill it in.",
  "search.title-too-long":
    "Keep titles under about 60 characters, or Google truncates or rewrites them in the result.",
  "search.duplicate-titles":
    "Give each page its own title. Two pages with one title compete with each other and search engines pick one.",
  "search.missing-description":
    "Write a meta description per page: one sentence on what the page answers. It is the pitch under the link.",
  "search.missing-canonical":
    "Add a rel=canonical to every page, pointing at the one URL you want indexed. Pick www or apex and stay there.",
  "search.h1-problem":
    "One H1 per page, carrying the page's subject. Demote the rest to H2.",
  "search.no-robots":
    "Publish robots.txt at the root, with the Sitemap line in it.",
  "search.no-sitemap":
    "Publish /sitemap.xml listing the canonical URLs, and reference it from robots.txt.",
  "search.empty-sitemap":
    "List the real pages. A urlset with nothing in it tells a crawler nothing, and an unreachable one tells it the site is broken.",
  "search.few-internal-links":
    "Link your main pages from the homepage. A page nothing links to is a page nothing crawls.",
  "search.broken-links":
    "Fix or remove links that answer 404. Every one wastes crawl budget and loses the visitor who clicked it.",
  "search.weak-open-graph":
    "Add og:title, og:description and a 1200x630 og:image, so a shared link renders as a card instead of a bare URL.",
  "search.redirect-chain":
    "Point the homepage straight at its final URL. Each hop costs time and dilutes what the link was worth.",
  "search.http-served":
    "Redirect http to https with a 301 at the edge, for every hostname you answer on.",
  "search.no-lang":
    "Set lang on the html element, so search engines, screen readers and translators know how to read the page.",
  "search.no-viewport":
    "Add the viewport meta tag, so phones render the page at device width instead of zooming out of a desktop layout.",

  "speed.lcp-poor":
    "Find what delays the largest element, usually a hero image or a blocking font, then preload it and cut its bytes.",
  "speed.lcp-slow":
    "Get the main content in under 2.5 seconds: compress the hero image, preload it, and remove what blocks first paint.",
  "speed.inp-slow":
    "Cut the JavaScript that runs when someone taps: long event handlers and hydration of things that do not need it.",
  "speed.cls-shift":
    "Reserve space for images and embeds with width and height or aspect-ratio, and stop injecting banners above the content.",
  "speed.slow-server":
    "Get the first byte under 1.2 seconds: cache the page, serve it closer to the visitor, or fix the query behind it.",
  "speed.page-weight":
    "Get the homepage under 2.5 MB: modern image formats, fewer font files, no library you use one function from.",
  "speed.heavy-images":
    "Resize and recompress anything over 400 KB. Most large images are three to five times bigger than the slot they sit in.",
  "speed.legacy-image-format":
    "Serve WebP or AVIF and keep the original as a fallback. A JPEG hero is often twice the bytes for the same picture.",
  "speed.no-compression":
    "Turn on Brotli or gzip for HTML, CSS and JavaScript at the server or the CDN.",
  "speed.weak-cache":
    "Send Cache-Control with a long max-age on static assets, and put a content hash in the filename so you can change them.",
  "speed.render-blocking":
    "Add defer or async to scripts, and inline the CSS the first screen needs. The page should paint before the JavaScript finishes.",
  "speed.third-party":
    "Remove third-party tags you no longer use. Each one is a DNS lookup, a connection and a promise you cannot keep.",
  "speed.images-no-dimensions":
    "Set width and height on every image, so the browser reserves the space before the file arrives.",
  "speed.no-lazy-loading":
    "Add loading=lazy to images below the fold, and leave the hero eager.",
  "speed.large-html":
    "Get the document under 120 KB: move inline data to a fetch, trim repeated markup, stop shipping the whole page as JSON.",
  "speed.no-field-data":
    "Nothing to fix on the page: this check needs real Chrome traffic before Google publishes field data for the URL.",

  "trust.no-hsts":
    "Send Strict-Transport-Security with a max-age of at least six months, once you are sure https is permanent.",
  "trust.no-csp":
    "Send a Content-Security-Policy, starting from default-src 'self', and widen it only where you must.",
  "trust.no-nosniff":
    "Send X-Content-Type-Options: nosniff, so browsers stop guessing at content types.",
  "trust.no-frame-protection":
    "Send frame-ancestors 'none' in the CSP, or X-Frame-Options: DENY, so other sites cannot frame yours.",
  "trust.mixed-content":
    "Load every script, stylesheet and image over https. One http asset breaks the padlock and the CSP with it.",
  "trust.exposed-files":
    "Stop serving .env, .git, backups and directory listings. Block them at the server, not inside the application.",
  "trust.cookie-flags":
    "Set Secure, HttpOnly and SameSite on session cookies.",
  "trust.no-contact":
    "Put a real way to reach you on the homepage: an email, a phone number or a form, not only a social icon.",
  "trust.no-privacy":
    "Link a privacy policy from the footer, and say what you collect and why.",
  "trust.no-cta":
    "Give the homepage one obvious next step: start the audit, book a call, see the price.",
  "trust.email-auth":
    "Publish an SPF record listing the servers that send your mail, then a DMARC record: start at p=none to collect reports, and move to p=quarantine once the reports look clean.",
};
