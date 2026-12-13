import type { Metadata } from "next";
import Link from "next/link";
import sampleJson from "@/lib/engine/sample.json";
import type { EvidenceReport as Report } from "@/lib/report/load";
import { openGraphFor } from "@/lib/site";

const sample = sampleJson as unknown as Report;

const TITLE = "Website audit report example, annotated";
const DESCRIPTION =
  "A real, unedited Krillo audit of nodejs.org, walked through section by section: what each part measured, what the evidence block shows, and what the report does not prove.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/website-audit-report-example" },
  openGraph: openGraphFor(TITLE, DESCRIPTION, "/website-audit-report-example"),
};

const scannedOn = new Intl.DateTimeFormat("en-IN", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Kolkata",
}).format(new Date(sample.audit.createdAt));

const measured = sample.pillars.reduce((n, p) => n + p.measured, 0);
const speed = sample.pillars.find((p) => p.pillar === "speed");
const speedReason = speed?.unmeasured?.[0]?.reason ?? null;

/**
 * A walkthrough of the sample report.
 *
 * Every number on this page is read from lib/engine/sample.json, the same file
 * /sample renders, so the explanation cannot drift from the report it explains.
 */
export default function ReportExamplePage() {
  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          <p className="lbl">Report example</p>
          <h1 className="r-host">A real audit report, annotated</h1>
          <p className="r-summary">
            This is the unedited Krillo audit of {sample.audit.host}, scanned {scannedOn} with engine{" "}
            {sample.engineVersion}. Nothing on it is a mock-up and nothing is retyped by hand. Below is what
            each part of it means, in the order the report reads.
          </p>
          <div className="r-head-actions">
            <Link className="btn on-ink" href="/sample">Open the full report</Link>
            <Link className="btn ghost on-dark" href="/#audit">Run one on your site</Link>
          </div>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>1. The head: what was scanned, and by whom</h2>
            <p>
              The first lines give the host, the exact URL, when the scan ran, which engine version ran it,
              which region fetched the pages, and how long it took.
            </p>
          </div>
          <p>
            That block is the difference between a measurement and an opinion. Two scans of the same URL can
            disagree because a CDN served a different region, a firewall answered one of them, or the site
            changed between them. When you can see the region and the time, you can tell a real regression
            from a difference in what answered.
          </p>
          <p>
            The verdict under it is one sentence, in plain words, and it is built from the counts:{" "}
            <strong>{sample.verdict}</strong>
          </p>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>2. Four pillars, counted check by check</h2>
            <p>
              {measured} of {sample.pillars.reduce((n, p) => n + p.total, 0)} checks could be measured on
              this scan. Each pillar shows how many of its checks passed, warned or failed, and how many were
              never measured.
            </p>
          </div>
          <ol className="r-cat">
            {sample.pillars.map((p) => (
              <li className="r-cat-item" key={p.pillar}>
                <h3>{p.label}</h3>
                <p className="r-cat-id">
                  {p.state === "measured" ? `${p.measured} of ${p.total} measured` : "not measured"}
                </p>
                <dl>
                  <div>
                    <dt>Passed</dt>
                    <dd>{p.passed}</dd>
                  </div>
                  <div>
                    <dt>Warned</dt>
                    <dd>{p.warned}</dd>
                  </div>
                  <div>
                    <dt>Failed</dt>
                    <dd>{p.failed}</dd>
                  </div>
                  <div>
                    <dt>Not applicable</dt>
                    <dd>{p.notApplicable}</dd>
                  </div>
                  <div>
                    <dt>Not measured</dt>
                    <dd>{p.unmeasured?.length ?? 0}</dd>
                  </div>
                </dl>
              </li>
            ))}
          </ol>
          {speedReason && (
            <p>
              The Speed pillar is the useful one to look at. Only {speed?.measured} of its {speed?.total}{" "}
              checks produced a result on this scan, and the report says why for each of the rest:{" "}
              <em>{speedReason}</em> A pillar that cannot be measured says so instead of showing a zero, and
              the zero it refuses to show is the honest part.
            </p>
          )}
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>3. The findings: {sample.findings.length}, most serious first</h2>
            <p>
              A finding only exists when a check failed or warned and there is a stored response behind it.
              Each one has five parts, and each part answers a different question.
            </p>
          </div>
          <ol className="r-cat">
            <li className="r-cat-item">
              <h3>What we measured</h3>
              <p>
                The number or the fact, in one sentence, with no adjective attached. &ldquo;The HTML itself is
                500 KB&rdquo; is a measurement. &ldquo;Your site is slow&rdquo; is not.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>The evidence</h3>
              <p>
                The response the finding came from: the URL, the header, the tag, the byte count, and a link
                to the stored artefact. You can open it and check the claim yourself, which is the only thing
                that makes a finding worth acting on.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>Why it matters</h3>
              <p>
                What breaks for a person or a crawler because of it. Not a ranking promise, a mechanism.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>The fix</h3>
              <p>
                Numbered steps, and the code where the fix is code. Written to be handed to whoever does the
                work.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>What this does not prove</h3>
              <p>
                The limit of the check, printed on the finding itself. A missing security header does not mean
                the site was breached. A blocked AI crawler does not mean you are invisible. The report says
                so on the page instead of leaving you to assume the worst.
              </p>
            </li>
          </ol>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>4. Every finding on this scan</h2>
            <p>
              Open any one to see its evidence. These are the {sample.findings.length} findings on{" "}
              {sample.audit.host} at the time of the scan.
            </p>
          </div>
          <ol className="r-cat">
            {sample.findings.map((f) => (
              <li className="r-cat-item" key={f.id}>
                <h3>{f.title}</h3>
                <p className="r-cat-id">
                  {f.severity} &middot; {f.checkId} &middot;{" "}
                  <Link href={`/sample#f-${f.checkId}`}>open its evidence</Link>
                </p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>5. What this report does not tell you</h2>
          </div>
          <ul className="r-cat">
            <li className="r-cat-item">
              <h3>It does not grade the site</h3>
              <p>
                There is no 0-100 number, here or anywhere in the product. A count of named checks can be
                opened and verified; a grade cannot.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>It does not promise rankings or AI citations</h3>
              <p>
                It measures whether a crawler can fetch and read the page, and what it finds when it does.
                What a search engine or an assistant does with that is outside any tool&rsquo;s control.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>It is a sample of pages, not the whole site</h3>
              <p>
                The crawl reads a set of pages from the homepage outward. A page nothing links to can hold a
                problem this report never sees.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>It can only use field data Google has</h3>
              <p>
                Real-user speed data exists only for sites with enough Chrome traffic. Where it does not
                exist, the check says it could not be measured rather than inventing a number.
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section className="r-band end">
        <div className="wrap r-end">
          <p>
            The full report, with every evidence block and fix: <Link href="/sample">{sample.audit.host} on
            /sample</Link>. The checks it ran are all on <Link href="/checks">the catalogue page</Link>, and
            the fixes are collected in <Link href="/website-audit-checklist">the checklist</Link>.
          </p>
          <div className="r-end-actions">
            <Link className="btn" href="/#audit">Run an audit on your URL</Link>
            <Link className="btn ghost" href="/how-to-audit-a-website">How to audit a website</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
