# Krillo

Krillo audits a website and ranks every problem by what it costs the owner. Four pillars: **AI visibility** (can ChatGPT, Claude, Perplexity and Google's AI crawlers read and cite the site), **search** (titles, canonicals, headings, links, sitemap), **speed** (page weight, heaviest files, render blocking, caching, third parties) and **trust** (https, security headers, exposed files, mixed content, contact and privacy).

The output is a score, four pillar readings, and the three fixes that move the score most, each with the measured evidence, why it costs money, numbered steps and copy-paste code.

## Run it

```bash
npm install
npm run build          # bundles engine, server, client and worker
npm start              # http://localhost:8787
```

Audit from the command line:

```bash
npm run build -- --cli-only
node dist/cli.mjs https://example.com          # human-readable
node dist/cli.mjs https://example.com --json   # full result as JSON
```

## Routes

| Route | What it does |
| --- | --- |
| `/` | landing page with a real audit in the evidence panel |
| `/r?u=example.com` | runs an audit and renders the report |
| `/r?id=<audit id>` | renders a stored report |
| `/sample` | a real audit fixture, not a mockup |
| `POST /api/audit` | `{ "url": "example.com" }` → `{ "id": "..." }` |
| `GET /api/audit/:id` | `{ status, step, pct, result? }` |
| `POST /api/waitlist` | `{ email, site, intent }` → `{ position, duplicate }` |
| `/robots.txt`, `/sitemap.xml`, `/privacy` | metadata and policy pages |

## What the engine checks

**AI visibility** — robots.txt rules per crawler (GPTBot, OAI-SearchBot, ClaudeBot, PerplexityBot, Google-Extended, CCBot, Applebot-Extended), the real response those user agents get (catches a WAF that blocks them while robots.txt allows them), Organization and page-level schema, sameAs entity links, llms.txt, content that only exists after JavaScript runs, thin content, noindex pages.

**Search** — titles (missing, long, duplicate), meta descriptions, canonicals, H1 structure, robots.txt, sitemap presence and size, broken internal links, Open Graph, redirect chains, http to https, internal link count, lang, viewport.

**Speed** — measured page weight and the heaviest files, oversized images, legacy image formats, render blocking scripts and stylesheets, compression, cache headers, images without dimensions, lazy loading, HTML size, third-party domains. Real-user field data (LCP, INP, CLS) is added when a PageSpeed Insights key is configured.

**Trust** — HSTS, CSP, nosniff, frame protection, mixed content, exposed `.env` / `.git/config` / `package.json`, cookie flags, contact route, privacy policy, a clear call to action.

## Deployment

The server is one framework-free handler (`src/server/index.ts`) that runs unchanged on Node (`dist/server.mjs`), on Vercel (`api/index.js` rewrites to it) or on a Cloudflare Worker (`dist/worker.mjs`).

Static assets live in `public/` and are served by the host. Reports and waitlist entries are held by the store in `src/server/store.ts`: a file-backed store when it runs on Node, memory otherwise. A durable store (Vercel Blob/KV or Cloudflare D1) is required for share links and waitlist entries to survive a cold start.

### Environment variables

| Name | Required | Purpose |
| --- | --- | --- |
| `PORT` | no | Node server port, default `8787` |
| `PUBLIC_DIR` | no | static asset directory, default `./public` |
| `KRILLO_DATA_DIR` | no | where the Node store writes audits and the waitlist, default `/tmp/krillo-data` |
| `PSI_KEY` | no | Google PageSpeed Insights API key; adds real-user LCP/INP/CLS |
| `BLOB_READ_WRITE_TOKEN` | no | Vercel Blob token for durable storage on serverless |

## Layout

```
src/engine/     audit engine: fetching, parsing, checks, scoring (no dependencies)
src/server/     request handler, HTML pages, store
src/assets/     client bundle and stylesheet
public/         static assets, self-hosted fonts, generated og.png
scripts/        build (esbuild)
```
