# Changelog

## 2.2.0 — 2026-12-12

### Added
- The Monday digest actually sends. `/api/cron/digest` walks the monitoring waitlist, finds each site's newest stored scan from the last seven days, and emails a score, the change since last Monday and the three worst findings through Brevo. A daily Vercel cron calls it at 04:30 UTC and the endpoint only sends on Mondays unless it is forced.
- Waitlist entries now keep the last score and the last send time, so next week's digest can report a real change.
- The social card is redrawn in the orange design at 1200x630, with its source at `scripts/og.html`.

### Fixed
- Digest lookups try the bare and `www` form of a host, because scans are stored under the host the site settled on while people type the short one.

## 2.1.0 — 2026-12-12

### Changed
- The site is rebuilt in the neubrutalist language the product already shipped: lime field, pastel cards with 2px ink borders and hard offset shadows, Anton display over Playfair body and Inter labels. One 12-column grid, one spacing scale, three type roles.
- The hero score card was rebuilt so the number, the "/100" unit and the label sit on one baseline at every width; the old card collided and overflowed on mobile.
- The landing page is now hero, how it works, four check cards, a report preview rendered from real engine output, monitoring waitlist, FAQ and footer. Copy cut to one sentence per block, three bullets per card, two lines per FAQ answer.
- The report page uses the same system: pastel pillar tiles, white finding cards, severity pills, ink code blocks. `/sample` renders from the stored sample instead of starting a fresh audit on every visit.
- Mobile hero order is headline, lede, form, then the score card, with no horizontal overflow.

### Added
- `BlobStore`: report and waitlist persistence on Vercel Blob (private store, OIDC credentials) so a report link resolves on any instance for the full six hours, with the in-memory store as the fallback when no store is configured.
- Pending-audit records in the store, so polling a job that started on another instance reports progress instead of a 404.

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
