# Krillo

Krillo audits a website for AI visibility, search, speed and trust, and shows the response behind every finding. 53 checks, one scan in under a minute, and a re-check on the same URL so a fix can be proven rather than assumed.

Live: **https://www.krillo.tech**

- [Every check it runs](https://www.krillo.tech/checks): what each check reads, what a pass proves, and what it does not prove.
- [A real report](https://www.krillo.tech/sample): an unedited audit of nodejs.org.
- [The checklist](https://www.krillo.tech/website-audit-checklist): the same 53 checks with the fix written next to each one.
- [How to audit a website](https://www.krillo.tech/how-to-audit-a-website): the five-pass version, for doing it by hand.

## Why the evidence is the product

Most audit tools hand you a score and a list. A score hides which check failed and how it was measured, and a list without the response behind it is an argument you cannot win with a developer.

Krillo stores the response each finding came from: the status code, the headers, the byte count, the time it was read and the region that fetched it. Anyone holding the report can request the same URL and check the same thing. The same checks run again later, so "we fixed it" becomes something you can look at.

Two rules follow from that and are enforced in code:

- A check that could not get enough evidence records **not measured**. It is not a pass and not a failure.
- The catalogue in `schema/check-catalog.json` is the single list of checks. The engine refuses to record a result for a check that is not in it, and the checklist page throws at build time if a check ships without a fix. The catalogue, the engine and the report cannot disagree about what was checked.

## How a scan works

1. Fetch the pages the way a crawler does: a plain HTTP request, no browser, no JavaScript. That is what a search engine and an AI fetcher get.
2. Read the responses: status, headers, HTML, and the assets the page pulls in.
3. Run the checks in `lib/engine/checks/`, grouped by pillar: AI visibility, search, speed, trust.
4. Store the evidence for each finding, then render the report.
5. Re-scan the same URL on request and keep both reports, so a change is visible.

Nothing here invents a number. There is no aggregate rating, no "SEO score out of 100", and no ranking forecast, because none of those can be evidenced from a response.

## Stack

- Next.js 14 (App Router), React 18, TypeScript
- Prisma with Postgres
- Auth.js (NextAuth v5) with a Google provider and an email code flow
- Google PageSpeed Insights for the speed checks, when a key is present
- Dodo Payments for the paid plans
- Tailwind CSS and Radix primitives for the UI

## Run it locally

```bash
git clone https://github.com/UserAkku/krillo.git
cd krillo
npm install
cp .env.example .env   # fill in DATABASE_URL and AUTH_SECRET at minimum
npx prisma generate
npx prisma db push
npm run dev
```

Open http://localhost:3000.

### Environment

Only two variables are needed for a local scan: `DATABASE_URL` and `AUTH_SECRET` (plus `NEXTAUTH_URL` for auth redirects). The rest are optional and each one turns a feature on:

| Variable | What it does |
| --- | --- |
| `PAGESPEED_API_KEY` | Runs the speed checks against Google PageSpeed Insights. Without it those checks record not measured. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Sign in with Google. |
| `BREVO_*` | Email codes and report emails. |
| `DODO_PAYMENTS_*` | Paid plans and webhooks. The audit itself does not need them. |
| `CRON_SECRET` | Protects the scheduled re-scan endpoint. |
| `NEXT_PUBLIC_SITE_URL` | The canonical host used in canonicals, the sitemap and structured data. Defaults to https://www.krillo.tech. |

## Tests

```bash
npm test          # engine, report and page tests
npx tsc --noEmit  # types
npm run build     # production build
```

The tests cover the engine's behaviour on recorded responses rather than live sites, so they run offline.

## Repository layout

```
app/                routes: landing, /checks, /check/<slug>, content pages, /audit/<id>, dashboard, billing
components/         report, landing, dashboard and shared chrome
lib/engine/         catalogue, checks, evidence, business layer, PageSpeed, sample report
lib/report/         loading a stored report, measurement summaries, verdicts
schema/             check-catalog.json, the single source of truth for what is checked
prisma/             schema and migrations
tests/              engine, report and page tests
```

## Licence and contact

The repository is public so the checks can be read and argued with. For anything else: akhileshkumaroffical@gmail.com.
