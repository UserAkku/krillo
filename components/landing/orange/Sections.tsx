import { UserRound, FileSearch, ListChecks, CircleHelp, Bot, RefreshCw } from "lucide-react";
import Image from "next/image";
import type { ReportFinding } from "@/lib/report/load";
import titles from "./report1.png";
import html from "./report4.png";
import headers from "./report7.png";
import { Command } from "./Hero";

const rows = [
  [
    titles,
    "Search",
    "Which pages share a title?",
    "Three pages on nodejs.org used the same title. Open the evidence to see each URL and the title tag Krillo read there.",
    "search.duplicate-titles",
  ],
  [
    html,
    "Speed",
    "How large is the homepage HTML?",
    "The homepage HTML alone weighed 500 KB. That measurement tells you how much markup the server sent before the browser fetched a single image.",
    "speed.large-html",
  ],
  [
    headers,
    "Trust",
    "Which security header is missing?",
    "The homepage sent no Content-Security-Policy header. Check the list of headers Krillo received.",
    "trust.no-csp",
  ],
] as const;

const icons = [UserRound, FileSearch, ListChecks, CircleHelp, Bot, RefreshCw];
export const questions = [
  ["Do website audits need an account?", "No. Run one free audit per IP address each day. Sign in on the same browser within seven days to save it to My audits."],
  ["Can I preview the audit report?", "Open the saved nodejs.org report above."],
  ["What makes a check pass?", "The evidence meets the check’s rule."],
  ["Why is a pillar marked “not measured”?", "Fewer than three checks returned measurements."],
  ["Can Krillo predict AI citations?", "No. Each assistant selects its sources."],
  ["How do I verify a website change?", "Audit the same URL after publishing."],
];

export function Sections({ finding }: { finding: ReportFinding }) {
  return (
    <>
      {rows.map(([image, label, title, body, id], index) => (
        <section
          className={index === 1 ? "kl-speed" : undefined}
          key={id}
          id={index === 0 ? "checks" : undefined}
        >
          <div className="wrap kl-pair">
            <div>
              <small>{label}</small>
              <h2>{title}</h2>
              <p>{body}</p>
              <a href={`/sample#f-${id}`}>Inspect the evidence ↗</a>
            </div>
            <div className="kl-shot">
              <Image
                loading="eager"
                unoptimized
                src={image}
                alt={`Node.js report showing the ${label.toLowerCase()} measurement and its source on nodejs.org`}
              />
            </div>
          </div>
        </section>
      ))}
      <section>
        <div className="wrap kl-pair">
          <div>
            <small>Worked example</small>
            <h2>Give each page its own title.</h2>
            <p>
              {finding.measured} {finding.fix[0]}
            </p>
            <p>Re-check after publishing. Each title should appear once in the new crawl.</p>
          </div>
          <figure data-ui="evidence">
            {finding.check?.evidence.map((e) => (
              <div key={e.id}>
                {e.source}
                <code>{e.excerpt}</code>
              </div>
            ))}
            <figcaption>↑ The same title appears at three different addresses.</figcaption>
          </figure>
        </div>
      </section>
      <section>
        <div className="wrap">
          <small>Reading the report</small>
          <h2>What can structured data prove?</h2>
          <p>
            Every entry in the check catalogue explains how to interpret the result. Take the organization
            check.
          </p>
          <div className="kl-catalog frame" data-ui="catalogue">
            <div>
              <strong>What Krillo reads</strong>
              <p>
                Krillo looks for an organization or local business in the JSON-LD markup on each page it
                crawls.
              </p>
            </div>
            <div>
              <strong>What it can’t prove</strong>
              <p>
                The markup tells you what the site declares. It can’t tell you whether the business name or
                address is correct.
              </p>
            </div>
          </div>
          <a href="/checks">Browse the full check catalogue ↗</a>
        </div>
      </section>
      <section>
        <div className="wrap">
          <small>Local installation</small>
          <h2>Install the website audit tools.</h2>
          <p>
            From the root of a Krillo checkout with Node.js installed, install dependencies and scan
            nodejs.org. Replace the domain to test your own site.
          </p>
          <div className="kl-terminal frame" data-ui="terminal">
            <strong>Krillo · Local scan</strong>
            <Command />
          </div>
        </div>
      </section>
      <section id="monitoring" data-scroll-moment="ground-change" className="statement">
        <div className="wrap">
          <div className="frame kl-inset">
            <small>After a deploy</small>
            <h2>Did the website fix hold?</h2>
            <a href="#audit" className="kl-big">
              Re-check
              <br />
              your site ↑
            </a>
            <p>
              Run another audit and open both reports in My audits. Check the response from the same page
              before and after the change.
            </p>
          </div>
        </div>
      </section>
      <section id="faq">
        <div className="wrap">
          <h2>Frequently asked questions</h2>
          <div className="kl-faq">
            {questions.map(([q, a], i) => {
              const Icon = icons[i];
              return (
                <article key={q}>
                  <Icon size={32} aria-hidden />
                  <h3>{q}</h3>
                  <p>{a}</p>
                </article>
              );
            })}
          </div>
          <a className="kl-cta" href="#audit">
            Run the audit
          </a>
        </div>
      </section>
      <section className="kl-footer">
        <div className="wrap">
          <h2>Krillo</h2>
          <a className="kl-cta" href="#audit">
            Run the audit
          </a>
          <div className="kl-local frame" data-ui="terminal">
            <p>Run locally from a Krillo checkout</p>
            <Command />
          </div>
          <footer className="kl-links">
            {[
              "sample",
              "checks",
              "website-audit-checklist",
              "ai-visibility",
              "dashboard",
              "legal/privacy",
              "legal/terms",
              "legal/refund",
            ].map((path, i) => (
              <a key={path} href={"/" + path}>
                {["Node.js report", "Checks", "Audit checklist", "AI visibility", "My audits", "Privacy", "Terms", "Refunds"][i]}
              </a>
            ))}
          </footer>
        </div>
      </section>
    </>
  );
}
