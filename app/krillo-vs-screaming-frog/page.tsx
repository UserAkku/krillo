import type { Metadata } from "next";
import Link from "next/link";
import { CATALOG } from "@/lib/engine/catalog";
import { openGraphFor } from "@/lib/site";

const TITLE = "Krillo vs Screaming Frog: what each one is for";
const DESCRIPTION =
  "A desktop crawler and a hosted audit do different jobs. What Screaming Frog does that Krillo does not, what Krillo keeps that a crawl does not, and how to choose. Prices checked 14 Dec 2026.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/krillo-vs-screaming-frog" },
  openGraph: openGraphFor(TITLE, DESCRIPTION, "/krillo-vs-screaming-frog"),
};

const DIMENSIONS = [
  {
    title: "What it costs",
    crawler:
      "Free up to 500 URLs. The paid licence is £199 per year for one licence, which removes the limit and unlocks the advanced features. Licences run for a year and renew.",
    krillo:
      "Free: one scan a day signed out, ten a day signed in, with every check and every finding. Paid plans exist for comparing scans over time, not for unlocking findings.",
  },
  {
    title: "Where it runs",
    crawler: "A desktop application you install on Windows or macOS, and drive yourself.",
    krillo: "In a browser. Paste a URL, no install, nothing to configure.",
  },
  {
    title: "How much it reads",
    crawler:
      "As many URLs as you point it at. A licensed crawl can cover a whole site, tens of thousands of pages if you have the time.",
    krillo:
      "A sample of pages, starting at the homepage: enough to answer whether the site is readable, fast and trusted, not enough to map a large site.",
  },
  {
    title: "JavaScript",
    crawler:
      "Renders JavaScript and audits the rendered DOM, which is what you need to see a client-side app the way a browser sees it.",
    krillo:
      "Reads the HTML a crawler gets without running your scripts, because that is the question for search engines and AI fetchers. It does not render and audit your JavaScript.",
  },
  {
    title: "What you get per finding",
    crawler:
      "A row in a crawl with filters, columns and exports. The evidence is the crawl you are looking at.",
    krillo:
      "The stored response the finding came from: status, headers, byte count, the time it was read and the region that read it. Anyone with the report can check the same URL and see the same thing.",
  },
  {
    title: "Checking it again later",
    crawler:
      "Crawl comparison, on a paid licence: run it twice and diff the two crawls.",
    krillo:
      "Re-scan the same URL and keep both reports. Comparison over time is what the paid plans add.",
  },
  {
    title: "Getting it to someone else",
    crawler:
      "Exports: CSV, Excel, and reports built from the crawl. It is a professional tool and the output looks like one.",
    krillo:
      "A report page you share by link. Private by default, noindex, and anyone holding the link can open it. There is no CSV of every URL.",
  },
];

const LIMITS = [
  {
    title: "Crawl thousands of URLs",
    body: "Krillo reads a sample. If the job is a full technical audit of a 5,000-page site, that is a crawler's job, and pretending otherwise would waste your afternoon.",
  },
  {
    title: "Run your JavaScript and audit the rendered page",
    body: "It reads the HTML a crawler gets. A client-side app that renders its content in the browser will show up as exactly that, which is a finding, but the rendered version is not what Krillo measures.",
  },
  {
    title: "Do the specialist work",
    body: "Custom extraction with XPath or regex, log file analysis, hreflang matrices, sitemap generation, near-duplicate content clustering. None of that is here.",
  },
  {
    title: "Export everything",
    body: "You get a report page, not a spreadsheet of every URL with every column. If your workflow ends in Excel, that is a real difference and worth knowing before you start.",
  },
];

export default function ComparePage() {
  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          <p className="lbl">Comparison</p>
          <h1 className="r-host">Krillo vs Screaming Frog</h1>
          <p className="r-summary">
            Screaming Frog is a desktop crawler that will crawl thousands of URLs and export everything.
            Krillo audits one site in a browser in under a minute and keeps the response behind every
            finding. This page is the honest split, including the things Krillo does not do.
          </p>
          <div className="r-head-actions">
            <Link className="btn on-ink" href="/#audit">
              Try Krillo on your URL
            </Link>
            <Link className="btn ghost on-dark" href="/website-audit-report-example">
              See a real report
            </Link>
          </div>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>Two different jobs</h2>
            <p>
              Neither of these is a better version of the other. They answer different questions, and the
              question you have decides which one you want.
            </p>
          </div>
          <ul className="r-cat">
            <li className="r-cat-item">
              <h3>Screaming Frog: the deep crawl</h3>
              <p>
                You install it, point it at a site, and it walks the URLs you allow. Free up to 500 URLs, and a
                paid licence for more, with JavaScript rendering, crawl comparison, custom extraction, and
                integrations with Search Console and PageSpeed Insights.
              </p>
              <p>
                It is the right tool when you are going to spend a day on a site with thousands of pages and
                you want every URL in a table you can filter.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>Krillo: the audit and its evidence</h3>
              <p>
                Paste a URL. {CATALOG.length} checks run in under a minute, and each finding carries the
                response it came from: the status, the headers, the byte count, the time and the region.
              </p>
              <p>
                It is the right tool when the question is what is wrong with this site right now, what is the
                proof, and did the fix actually land after the deploy.
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>Side by side, on the things that decide it</h2>
            <p>
              Prices and features were read from each vendor&rsquo;s own pages on 14 December 2026. The links
              are below, because their page is right and this one can go stale.
            </p>
          </div>
          <ul className="r-cat">
            {DIMENSIONS.map((d) => (
              <li className="r-cat-item" key={d.title}>
                <h3>{d.title}</h3>
                <dl>
                  <div>
                    <dt>Screaming Frog</dt>
                    <dd>{d.crawler}</dd>
                  </div>
                  <div>
                    <dt>Krillo</dt>
                    <dd>{d.krillo}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>What Krillo does not do</h2>
            <p>
              Four things, stated plainly, because a comparison page that only lists advantages is an
              advertisement.
            </p>
          </div>
          <ul className="r-cat">
            {LIMITS.map((l) => (
              <li className="r-cat-item" key={l.title}>
                <h3>{l.title}</h3>
                <p>{l.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>How to choose</h2>
          </div>
          <p>
            If you are auditing a large site, or you need the rendered DOM, or your deliverable is a
            spreadsheet, install the crawler. It has earned its place and it will do more than Krillo does.
          </p>
          <p>
            If you want to know what is broken on a site today, show someone the response behind each finding,
            and then prove the fix landed after the deploy, Krillo is built for exactly that and takes a
            minute.
          </p>
          <p>
            Plenty of people use both: the crawler for the deep pass at the start of a project, and an audit
            with stored evidence for the before and after that a client actually reads.
          </p>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>About this page</h2>
          </div>
          <p>
            The Screaming Frog facts here come from its own pricing page and feature list, read on 14 December
            2026:{" "}
            <a href="https://www.screamingfrog.co.uk/seo-spider/pricing/">screamingfrog.co.uk/seo-spider/pricing</a>.
            The Krillo facts come from the product itself, and every check is listed with what it reads and
            what it does not prove on <Link href="/checks">the catalogue page</Link>.
          </p>
          <p>
            This is not a benchmark. Neither product was run head to head for this page, and there is no
            number here that claims one is faster or better. If a price on this page disagrees with the
            vendor&rsquo;s page, the vendor is right and this page is out of date; tell us and it gets fixed.
          </p>
        </div>
      </section>

      <section className="r-band end">
        <div className="wrap r-end">
          <p>
            Every check Krillo runs, with what each one proves and what it does not:{" "}
            <Link href="/checks">the catalogue</Link>. What an audit cannot tell you:{" "}
            <Link href="/how-to-audit-a-website">how to audit a website</Link>.
          </p>
          <div className="r-end-actions">
            <Link className="btn" href="/#audit">
              Run an audit on your URL
            </Link>
            <Link className="btn ghost" href="/sample">
              Read a real report
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
