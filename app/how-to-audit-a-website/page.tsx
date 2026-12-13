import type { Metadata } from "next";
import Link from "next/link";
import { CATALOG } from "@/lib/engine/catalog";
import { openGraphFor } from "@/lib/site";

const TITLE = "How to audit a website";
const DESCRIPTION =
  "A website audit in five passes: what a crawler gets, what a visitor waits for, what a cautious visitor checks, what to fix first, and how to prove the fix landed. Written for people who have to do the work.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/how-to-audit-a-website" },
  openGraph: openGraphFor(TITLE, DESCRIPTION, "/how-to-audit-a-website"),
};

const PASSES = [
  {
    n: 1,
    title: "Decide what the site is for, and pick the pages that carry it",
    body: [
      "An audit that reads every page equally is a crawl, not an audit. Start from the job: a signup, a purchase, a call, a download. Then pick the pages that carry that job, usually the homepage, one product or service page, one article, and the contact or checkout path.",
      "Write down what working means before you measure anything. If you decide after you see the results, every number becomes arguable.",
    ],
    proves: "Which pages are worth auditing at all.",
  },
  {
    n: 2,
    title: "Read what a machine actually gets",
    body: [
      "Fetch the page the way a crawler does: no browser, no JavaScript. A plain request for the HTML tells you what a search engine, an AI fetcher or a link preview sees before anything renders. If the body is empty and the text only appears after scripts run, that is the finding, and everything else on the page is decoration.",
      "In the same pass, check robots.txt, the sitemap, the status codes and the redirects. A page that answers 200 at one URL and 301 at the one you linked is two different pages to a crawler.",
    ],
    proves: "Whether the content exists without a browser, and whether crawlers are allowed and pointed at the right URLs.",
    links: [
      { href: "/checks#ai.content-not-in-html", label: "The text is in the HTML" },
      { href: "/checks#search.no-sitemap", label: "A sitemap can be read" },
      { href: "/checks#search.redirect-chain", label: "Redirect chains" },
    ],
  },
  {
    n: 3,
    title: "Measure what a person actually waits for",
    body: [
      "Speed is not a feeling. Record four things per page: when the first byte arrived, when the largest element appeared, how many bytes came over the wire, and what blocked the first paint. Those four explain almost every slow page.",
      "Use field data when it exists, because real users on real phones are the truth, and a lab test in a fast datacentre is not. When field data does not exist, say so. A made-up number is worse than a missing one.",
    ],
    proves: "Where the waiting comes from: the server, the bytes, the images, or the files that block rendering.",
    links: [
      { href: "/checks#speed.lcp-slow", label: "Main content time" },
      { href: "/checks#speed.heavy-images", label: "Oversized images" },
      { href: "/checks#speed.render-blocking", label: "Render-blocking files" },
    ],
  },
  {
    n: 4,
    title: "Check what a cautious visitor checks",
    body: [
      "Open the response headers. HSTS, a Content-Security-Policy, nosniff and frame protection are four lines that cost nothing and are missing from most sites. Then look for what should never be public: .env, .git, backups, directory listings.",
      "This pass is the one people skip because nothing looks broken. It is also the one where a single finding can matter more than every speed point on the page.",
    ],
    proves: "Whether the site is defended in the ways a browser can verify for itself, and whether it leaks files.",
    links: [
      { href: "/checks#trust.no-csp", label: "Content-Security-Policy" },
      { href: "/checks#trust.exposed-files", label: "Exposed files" },
      { href: "/checks#trust.no-hsts", label: "HSTS" },
    ],
  },
  {
    n: 5,
    title: "Re-run the same URL and prove the fix landed",
    body: [
      "A fix that was merged is not a fix that is live. Re-scan the exact URL after you publish, keep both responses, and compare them. A check that still fails is a deploy that did not reach production, a cache serving the old page, or a fix aimed at the wrong URL. All three are common and all three look identical from a changelog.",
    ],
    proves: "Whether the change you made is the change the internet is serving.",
  },
];

export default function HowToAuditPage() {
  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          <p className="lbl">Guide</p>
          <h1 className="r-host">How to audit a website</h1>
          <p className="r-summary">
            Most website audit advice is a list of tools with affiliate links. This is the version for
            someone who has to do the work: five passes, what to record in each, and how to tell a real
            problem from a number that only sounds bad.
          </p>
          <div className="r-head-actions">
            <Link className="btn on-ink" href="/#audit">Run an audit</Link>
            <Link className="btn ghost on-dark" href="/website-audit-report-example">See a real report</Link>
          </div>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>The five passes</h2>
            <p>
              They are in this order for a reason. Each one changes what you would do in the next, and
              skipping to the end is how audits turn into a list of opinions.
            </p>
          </div>
          <ol className="r-cat">
            {PASSES.map((p) => (
              <li className="r-cat-item" key={p.n} id={`pass-${p.n}`}>
                <h3>
                  {p.n}. {p.title}
                </h3>
                {p.body.map((b) => (
                  <p key={b.slice(0, 40)}>{b}</p>
                ))}
                <dl>
                  <div>
                    <dt>What this pass proves</dt>
                    <dd>{p.proves}</dd>
                  </div>
                  {p.links && (
                    <div>
                      <dt>Checks that cover it</dt>
                      <dd>
                        {p.links.map((l, i) => (
                          <span key={l.href}>
                            {i > 0 && " · "}
                            <a href={l.href}>{l.label}</a>
                          </span>
                        ))}
                      </dd>
                    </div>
                  )}
                </dl>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>Record the response, not the impression</h2>
            <p>
              The single habit that separates an audit from a vibe check: every finding carries the thing it
              came from.
            </p>
          </div>
          <p>
            For each problem, keep the URL, the status code, the header or tag, the byte count, and the time
            you saw it. With those four you can hand the finding to a developer and they can reproduce it in
            a minute. Without them you are asking someone to take your word for it, and the fix will be
            argued about before it is written.
          </p>
          <p>
            It also protects you. Half the findings that look alarming turn out to be a CDN edge, a cached
            page, or a staging host that answered once. A stored response shows which it was.
          </p>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>The order to fix in</h2>
          </div>
          <ol className="r-cat">
            <li className="r-cat-item">
              <h3>1. Anything a visitor can lose money or data to</h3>
              <p>
                Exposed files, mixed content on a checkout, a missing form of contact on the only page that
                sells. Fix these first even if the list is long.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>2. Anything that stops a machine reading the page</h3>
              <p>
                A body that needs JavaScript, a robots.txt that blocks the crawler, a firewall answering 403.
                These are cheap to fix and they invalidate everything else you do on the page.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>3. The cheap, visible wins</h3>
              <p>
                Titles, descriptions, one H1, canonical tags, compressed images. An afternoon&rsquo;s work,
                and the kind of change you can verify the same day.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>4. The ones that need a deploy</h3>
              <p>
                Headers, caching, rendering strategy, bundle weight. Real work, so batch it and verify it
                once, properly, instead of shipping it in five pieces you never check.
              </p>
            </li>
          </ol>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>What an audit cannot tell you</h2>
            <p>
              Worth saying plainly, because the category is full of tools that imply otherwise.
            </p>
          </div>
          <ul className="r-cat">
            <li className="r-cat-item">
              <h3>Whether you will rank</h3>
              <p>
                Rankings depend on what everyone else published, on links you do not control, and on a search
                engine that changes its mind. An audit measures your site, not your position.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>Whether an AI assistant will cite you</h3>
              <p>
                You can check whether it can fetch and read the page. Whether it chooses you over someone
                else is a decision made per question, per model, per day.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>Whether anyone buys</h3>
              <p>
                Conversion is about offer, price and trust, and an audit only touches the last one. A site can
                pass every technical check and still sell nothing.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>Whether the whole site is clean</h3>
              <p>
                Any audit reads a sample of pages. A page nothing links to can hold a problem no crawl will
                find, and that is a reason to fix your internal linking, not a reason to distrust the crawl.
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>By hand, or with a tool</h2>
            <p>Both are legitimate. They answer different questions.</p>
          </div>
          <p>
            By hand is right for one page and one question: a single header, a single redirect, a single image
            that is too heavy. A request, a header dump and a look at the network panel will tell you more
            about that one page than any report.
          </p>
          <p>
            A tool is right when you need the same {CATALOG.length} checks across several pages, more than
            once, with the responses kept so you can compare a before and an after. That is the case Krillo is
            built for, and it is why every finding on a report links to the response it came from. The full
            list of checks, and what each one does not prove, is on{" "}
            <Link href="/checks">the catalogue page</Link>.
          </p>
        </div>
      </section>

      <section className="r-band end">
        <div className="wrap r-end">
          <p>
            The checklist version of this guide, with the fix written next to every item:{" "}
            <Link href="/website-audit-checklist">the {CATALOG.length}-point website audit checklist</Link>.
          </p>
          <div className="r-end-actions">
            <Link className="btn" href="/#audit">Run an audit on your URL</Link>
            <Link className="btn ghost" href="/sample">Read a real report</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
