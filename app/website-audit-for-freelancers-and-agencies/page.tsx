import type { Metadata } from "next";
import Link from "next/link";
import { CATALOG } from "@/lib/engine/catalog";
import { openGraphFor } from "@/lib/site";

const TITLE = "Website audits for freelancers and agencies";
const DESCRIPTION =
  "A repeatable audit for client work: every finding carries the response it came from, a baseline kept before you change anything, and a re-scan that shows the client the fix landed.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/website-audit-for-freelancers-and-agencies" },
  openGraph: openGraphFor(TITLE, DESCRIPTION, "/website-audit-for-freelancers-and-agencies"),
};

const SPLIT = [
  {
    title: "What the checks do",
    body: "The mechanical part, the same on every site: is there a title and is it unique, is the text in the HTML, how many bytes came over the wire, which security headers were sent, what the server returned for a file it should not serve. Repeatable, boring, and exactly what you do not want to redo by hand on the third site this week.",
  },
  {
    title: "What they cannot do",
    body: "Whether the offer is worth anything. Whether the copy answers the question the visitor arrived with. Whether the design suits the audience. Which of forty findings earns the client money first. That is the judgement you are paid for, and a tool that claimed to make it would be wrong more often than right.",
  },
  {
    title: "The sentence to say to a client",
    body: "These twelve findings are measured, and here is the response each one came from. This is what I would fix first, and this is why. It is honest, it survives being questioned, and it separates your work from a PDF someone generated in a minute.",
  },
];

const COVER = [
  {
    title: "What was scanned, and when",
    body: "The URL, the time, the engine version and the region that fetched the pages. Two scans can disagree because a CDN edge answered differently, and the header of the report is what lets you say which one you are looking at.",
  },
  {
    title: "What could not be measured",
    body: "Every report says so, check by check. Leading with the gaps is what makes the rest credible, and it stops the client discovering a gap you did not mention.",
  },
  {
    title: "The three things to fix first, in the client's terms",
    body: "Enquiries, invoices, the wait on a phone. Not check ids and not headers. The report already has the technical version; the cover note is the translation.",
  },
  {
    title: "What this does not prove",
    body: "No ranking forecast, no traffic number, no promise that the site will sell. Saying that in the first message is cheaper than being asked in the third.",
  },
];

export default function FreelancersPage() {
  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          <p className="lbl">For freelancers and agencies</p>
          <h1 className="r-host">Website audits for freelancers and agencies</h1>
          <p className="r-summary">
            You are paid for the judgement, not the crawl. This page is about the part that has to be
            repeatable: the same {CATALOG.length} checks on every site, every finding carrying the response it
            came from, a baseline kept before you touch anything, and a re-scan that shows the client the fix
            landed.
          </p>
          <div className="r-head-actions">
            <Link className="btn on-ink" href="/#audit">
              Audit a client site
            </Link>
            <Link className="btn ghost on-dark" href="/website-audit-report-example">
              Read an annotated report
            </Link>
          </div>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>An audit a client can check without trusting you</h2>
            <p>
              Every finding carries the status code, the header or tag, the byte count and the time it was read.
              The client can open the same URL and see the same thing, and so can the developer who inherits the
              work from you.
            </p>
          </div>
          <p>
            This matters most in the case that goes wrong: the person paying is not technical, the person
            fixing is not you, and the two of them end up arguing about whether the problem is real. A
            screenshot proves you can crop one. A stored response proves what the server said at a named minute,
            and it is the thing that ends the argument.
          </p>
          <p>
            It protects you in the other direction too. Half of what an audit finds on an inherited site was
            there before you arrived, and a report you ran on day one is how you show that without asking anyone
            to believe you.
          </p>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>Baseline before you change anything</h2>
            <p>
              Scan the URL as it is, keep the link, then start work. It takes a minute and it settles the
              question that arrives three weeks later.
            </p>
          </div>
          <p>
            When a client says the site got slower after your change, you have the before. When a check still
            fails after the deploy, the two reports tell you which of three things happened: the change never
            reached production, a cache is serving the old page, or the fix was aimed at a different URL. All
            three are common and all three look identical from a changelog.
          </p>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>Where the tool stops and you start</h2>
            <p>The split is worth being explicit about, with clients and with yourself.</p>
          </div>
          <ul className="r-cat">
            {SPLIT.map((s) => (
              <li className="r-cat-item" key={s.title}>
                <h3>{s.title}</h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>What to send with the report</h2>
            <p>
              A link on its own gets read as a list of complaints, and a list of complaints is easy to file
              away. Four things, in this order, is a piece of work.
            </p>
          </div>
          <ol className="r-cat">
            {COVER.map((c, i) => (
              <li className="r-cat-item" key={c.title}>
                <h3>
                  {i + 1}. {c.title}
                </h3>
                <p>{c.body}</p>
              </li>
            ))}
          </ol>
          <p>
            Keep the cover note to one screen. If it is longer than the report summary, the client reads
            neither, and the audit becomes a document they mean to get back to.
          </p>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>Working on someone else&rsquo;s site</h2>
          </div>
          <ul className="r-cat">
            <li className="r-cat-item">
              <h3>Get permission before the first scan</h3>
              <p>
                An audit is a set of ordinary requests, but the requests come from your machine to their
                server. Ask the client, and keep the answer with the project. A scan of a site you have not been
                hired to look at is a different thing, even when it is technically the same request.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>One scan is one pass</h3>
              <p>
                Re-scan after a deploy, not in a loop. Nothing on a report improves by being run ten times, and
                a client host notices.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>Reports are private until you share them</h3>
              <p>
                A report opens for its owner, and for anyone holding the link once sharing is switched on.
                Report pages are marked noindex, so a client&rsquo;s URL does not end up in a search result
                because you audited it. Send the link when you are ready, not before.
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>Do not sell a score</h2>
            <p>
              This category is full of graders, and clients have learned what a number that goes up is worth.
            </p>
          </div>
          <p>
            A score hides which checks failed and how they were measured. It also turns the next audit into a
            comparison of two numbers nobody can explain, which is the fastest way to lose the third one. Show
            the finding, the response and the fix. A client who understands one finding will pay for the second
            audit; a client who was shown a 71 will ask why it is not an 85.
          </p>
        </div>
      </section>

      <section className="r-band end">
        <div className="wrap r-end">
          <p>
            Run the audit before you quote, and hand the client the{" "}
            <Link href="/website-audit-checklist">{CATALOG.length}-point checklist</Link> so they can see what
            the work covers. The five-pass version, if you want to run part of it by hand, is in{" "}
            <Link href="/how-to-audit-a-website">how to audit a website</Link>.
          </p>
          <div className="r-end-actions">
            <Link className="btn" href="/#audit">
              Run an audit
            </Link>
            <Link className="btn ghost" href="/pricing">
              See what it costs
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
