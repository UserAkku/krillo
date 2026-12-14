import type { Metadata } from "next";
import Link from "next/link";
import { openGraphFor } from "@/lib/site";

const TITLE = "We audited our own site";
const DESCRIPTION =
  "Krillo scanned www.krillo.tech on 14 December 2026: five findings, none critical, including two where our own checks were imprecise. The report, what we fixed, and what we left alone.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/our-own-audit" },
  openGraph: openGraphFor(TITLE, DESCRIPTION, "/our-own-audit"),
};

const VERDICTS = [
  {
    q: "Can AI read the site?",
    verdict: "Yes",
    body: "AI crawlers are allowed in, they get the full page, and the text is in the HTML without needing JavaScript.",
  },
  {
    q: "Can Google understand it?",
    verdict: "Partly",
    body: "The structured data was missing anything that says who publishes the site. That was finding one.",
  },
  {
    q: "Is it fast enough?",
    verdict: "Partly",
    body: "The page answers in 98 ms and sends 26 KB of HTML, but three files delay the first paint.",
  },
  {
    q: "Will visitors trust it?",
    verdict: "Partly",
    body: "HTTPS and most of the headers are there. There is no Content-Security-Policy, which is finding four.",
  },
];

const FINDINGS = [
  {
    n: "01",
    title: "No Organization schema, so machines had no facts about the business",
    severity: "High",
    measured:
      "None of the 9 crawled pages carried Organization or LocalBusiness structured data. The JSON-LD that was there described a person, a website, an application and an FAQ, not a publisher.",
    did: "Added an Organization node to the site-wide structured data: name, URL, logo, description, contact address, the founder, and the GitHub repository as the one profile it has. It ships with this page.",
    caveat: "It does not prove the markup passes Google's validator, or that the facts in it are right.",
  },
  {
    n: "02",
    title: "Two titles were long enough to be cut off in a search result",
    severity: "Medium",
    measured:
      "Both were 66 characters. One was the duplicate-title page and one was the meta-description page, written the same morning, which is the sort of thing an audit catches and a writer does not.",
    did: "Shortened both. Google cuts by pixel width rather than characters, so 60 is a rule of thumb, not a limit, and these two are now inside it.",
    caveat: "No check can promise where a snippet will be cut on a phone.",
  },
  {
    n: "03",
    title: "Three files block the first paint",
    severity: "Medium",
    measured:
      "One script tag without async or defer, plus two stylesheets, all in the head of the homepage.",
    did: "Nothing, on purpose. The stylesheets are the framework's per-route CSS and the script is its runtime; removing either means rewriting how the site renders to win a number the audit itself says is unproven. A small cached stylesheet costs almost nothing on a second visit.",
    caveat:
      "The check says which files block. It does not say how much they cost, and that is the number that would decide this.",
  },
  {
    n: "04",
    title: "No Content-Security-Policy",
    severity: "Medium",
    measured:
      "The response sends 19 headers including HSTS, nosniff and frame protection. content-security-policy is not among them.",
    did: "Not fixed yet, and this is the one we owe. A policy written blind breaks working pages, so the plan is to ship it in report-only mode first, watch what it would have blocked, then enforce it. Publishing that it is missing is more useful than pretending it is not.",
    caveat: "A present CSP is not a strict CSP. Presence is all the check claims.",
  },
  {
    n: "05",
    title: "No clear next step on the homepage",
    severity: "Medium",
    measured:
      "The check looks for a link or button whose label contains buy, book, order, get started, contact or a quote. It found none.",
    did: "Nothing, because the finding is wrong. The homepage has a URL field and a button that says Run the audit, which is the next step, and the check's list of action words does not include it. That is a false positive in our own product, found by running our own product, and it is more useful to say so than to rename the button to satisfy the matcher.",
    caveat:
      "The fix is a better matcher, not a better button. That is on the list, and until it ships this check will keep flagging a homepage whose call to action it does not recognise.",
  },
];

export default function OwnAuditPage() {
  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          <p className="lbl">Self-audit</p>
          <h1 className="r-host">We audited our own site</h1>
          <p className="r-summary">
            On 14 December 2026 we pointed Krillo at www.krillo.tech. 43 of 53 checks could be measured, it
            finished in 7.8 seconds, and it found five problems, none critical. Here they are with the report,
            what we fixed, and the one we decided not to fix.
          </p>
          <div className="r-head-actions">
            <a className="btn on-ink" href="/audit/f37424b3adc94f88a9205a1aa">
              Open the report
            </a>
            <Link className="btn ghost on-dark" href="/#audit">
              Run one on your site
            </Link>
          </div>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>What it said, in four questions</h2>
            <p>
              The same four questions every report opens with. Two yes, two partly, and the partlys are the
              findings below.
            </p>
          </div>
          <ul className="r-cat">
            {VERDICTS.map((v) => (
              <li className="r-cat-item" key={v.q}>
                <h3>
                  {v.q} {v.verdict}
                </h3>
                <p>{v.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>The five findings, and what we did</h2>
            <p>
              Including the two where our own check was imprecise. A self-audit that only lists flattering
              findings is a brochure.
            </p>
          </div>
          <ol className="r-cat">
            {FINDINGS.map((f) => (
              <li className="r-cat-item" key={f.n}>
                <h3>
                  {f.n}. {f.title}
                </h3>
                <p className="r-cat-id">{f.severity}</p>
                <dl>
                  <div>
                    <dt>What it measured</dt>
                    <dd>{f.measured}</dd>
                  </div>
                  <div>
                    <dt>What we did</dt>
                    <dd>{f.did}</dd>
                  </div>
                  <div>
                    <dt>What it does not prove</dt>
                    <dd>{f.caveat}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>What the audit could not measure</h2>
            <p>
              Ten of the 53 checks had no result on this scan. That is not a pass and not a failure, and the
              report says so next to each one instead of quietly counting them as fine.
            </p>
          </div>
          <p>
            The business layer also read the site as likely being an online store, because it found a page with
            prices and a checkout path. Krillo is a tool with a pricing page, not a store, and the inference is
            wrong in a way the report labels as an inference rather than a fact. We are leaving it up because it
            is a fair example of where reading a site and understanding a business are different things.
          </p>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>Why publish this at all</h2>
          </div>
          <p>
            Because the product&rsquo;s whole claim is that a finding comes with the response it came from, and
            that claim is worth nothing if the first thing we publish is a perfect score. Two of the five
            findings are our own checks being imprecise, and one of those is a false positive. That is the most
            useful thing on this page for anyone deciding whether to trust the other four.
          </p>
          <p>
            If you want the same view of your own site,{" "}
            <Link href="/#audit">run the audit</Link>. It is free and needs no account, and every finding
            carries the response behind it.
          </p>
        </div>
      </section>

      <section className="r-band end">
        <div className="wrap r-end">
          <p>
            The full report, unedited:{" "}
            <a href="/audit/f37424b3adc94f88a9205a1aa">www.krillo.tech, scanned 14 Dec 2026</a>. Every check it
            ran is on <Link href="/checks">the catalogue page</Link>, with what each one proves and what it does
            not.
          </p>
          <div className="r-end-actions">
            <Link className="btn" href="/#audit">
              Run an audit on your URL
            </Link>
            <Link className="btn ghost" href="/website-audit-report-example">
              Read an annotated report
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
