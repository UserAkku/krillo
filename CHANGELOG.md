# Changelog

## 2.0.0 — 2026-12-12

Reinvented as an audit that ranks problems by what they cost the owner. The Next.js app (Prisma, NextAuth, Puppeteer, Gemini) is retired; the engine is now fetch-only, so an audit is ~20 HTTP requests and finishes in about two seconds.

### Added
- Four-pillar audit: AI visibility, search, speed, trust, with 38 checks.
- AI crawler probing: the homepage is requested as GPTBot and as ClaudeBot and compared with a browser response, which catches a WAF blocking AI crawlers even when robots.txt allows them.
- Per-crawler robots.txt parsing, sitemap crawling (index or plain, up to 10 pages), asset weighing with compression-aware requests, exposed-file probes, internal link checking.
- Impact-ranked top three fixes with measured evidence, business impact, numbered steps, copy-paste code and effort estimates.
- Shareable report pages, print-to-PDF stylesheet, `/sample` built from a real audit.
- Waitlist with confirmation state and duplicate detection.
- New visual system: matte orange and matte black, Clash Display, Switzer and IBM Plex Mono, self-hosted subsets.
- SEO: canonical tags, Open Graph and Twitter cards, JSON-LD (Organization, WebSite, SoftwareApplication, FAQPage), robots.txt, sitemap.xml.
- Zero runtime dependencies; landing page is 11 KB of HTML and 9.4 KB of JS.

### Removed
- Puppeteer, Prisma, NextAuth, Gemini and the PDF pipeline. Audits no longer render a browser, store base64 screenshots in a database, or depend on a paid API.
