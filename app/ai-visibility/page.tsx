import type { Metadata } from "next";
import Link from "next/link";
import { CATALOG } from "@/lib/engine/catalog";
import { openGraphFor } from "@/lib/site";

export const metadata: Metadata = {
  title: "AI visibility: what an audit can and cannot prove",
  description:
    "Assistants choose their own sources. What you can check is whether they can fetch your site, read it without JavaScript, and find something specific enough to quote. The 10 checks Krillo runs.",
  alternates: { canonical: "/ai-visibility" },
  openGraph: openGraphFor(
    "AI visibility: what an audit can and cannot prove",
    "Assistants choose their own sources. What you can check is whether they can fetch your site, read it without JavaScript, and find something specific enough to quote.",
    "/ai-visibility",
  ),
};

const AI_CHECKS = CATALOG.filter((c) => c.pillar === "ai");

const GATES = [
  {
    title: "robots.txt lets the crawler in",
    body:
      "GPTBot is OpenAI's crawler, ClaudeBot is Anthropic's, PerplexityBot is Perplexity's, and Google-Extended is the token that decides whether Gemini may use a page. A robots.txt group that disallows the site for any of them means that assistant cannot fetch the page, whatever the page says.",
  },
  {
    title: "The firewall serves it, not a challenge",
    body:
      "A bot rule that answers 403, or a JavaScript challenge, looks fine in your browser and blocks the fetch entirely. This is the one that surprises people: the site is up, the page is public, and the assistant gets a wall.",
  },
  {
    title: "The text is in the HTML",
    body:
      "If the page ships an empty body and fills it in with JavaScript, a fetcher that does not run scripts reads nothing. The same page renders perfectly for you and reads as blank to the crawler.",
  },
  {
    title: "There is something specific to quote",
    body:
      "Assistants lift short, concrete statements: a price, a delivery window, a service area, a size chart, a warranty length. A homepage of adjectives gives them nothing to cite, so they cite someone else.",
  },
];

export default function AiVisibilityPage() {
  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          <p className="lbl">AI visibility</p>
          <h1 className="r-host">AI visibility, without the promise</h1>
          <p className="r-summary">
            Every tool in this category is selling the same fear: an assistant recommends your competitor
            and never mentions you. The honest version is narrower. You cannot make an assistant cite you.
            You can make sure it can reach you, read you, and find something worth quoting.
          </p>
          <div className="r-head-actions">
            <Link className="btn on-ink" href="/#audit">Run an audit</Link>
            <Link className="btn ghost on-dark" href="/sample">Read the sample report</Link>
          </div>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>Four gates between your page and an answer</h2>
            <p>
              Each one can stop an assistant on its own. Krillo checks all four on every audit, and stores
              the response it read so you can see which one is shut.
            </p>
          </div>
          <ol className="r-cat">
            {GATES.map((g, i) => (
              <li className="r-cat-item" key={g.title}>
                <h3>{i + 1}. {g.title}</h3>
                <p>{g.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>The {AI_CHECKS.length} AI checks Krillo runs</h2>
            <p>
              Each one reads something specific and says what it does not prove. The full explanation of
              every check is on the catalogue page.
            </p>
          </div>
          <ol className="r-cat">
            {AI_CHECKS.map((c) => (
              <li className="r-cat-item" id={c.id} key={c.id}>
                <h3>{c.title}</h3>
                <p className="r-cat-id">
                  {c.id} &middot; <Link href={`/checks#${c.id}`}>reads, proves, does not prove</Link>
                </p>
                <dl>
                  <div>
                    <dt>Proves</dt>
                    <dd>{c.proves}</dd>
                  </div>
                  <div>
                    <dt>Does not prove</dt>
                    <dd>{c.doesNotProve}</dd>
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
            <h2>llms.txt, honestly</h2>
            <p>Krillo checks for this file, so it is worth being straight about what it does.</p>
          </div>
          <p>
            llms.txt is a proposal, published at llmstxt.org, for a Markdown file at the root of a site that
            lists your main pages with one line about each. The idea is that an assistant reading it gets a
            clean map instead of guessing from your navigation.
          </p>
          <p>
            What it does not do: none of the big assistants&rsquo; public documentation says it reads one.
            Publishing it is not a switch that gets you cited. What it costs is one file, and what it buys is
            a plain list of your pages in the form a model can read without rendering anything. That is worth
            having either way, and it is why the check exists rather than a promise attached to it.
          </p>
          <p>
            This site publishes one: <a href="/llms.txt">krillo.tech/llms.txt</a>.
          </p>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>What Krillo will not tell you</h2>
          </div>
          <ul className="r-cat">
            <li className="r-cat-item">
              <h3>That you are &ldquo;invisible to AI&rdquo;</h3>
              <p>
                There is no single answer. Different assistants use different indexes, fetch different
                pages, and change their answers weekly. A number that claims to measure all of that is
                measuring nothing you can check.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>That a fix will get you cited</h3>
              <p>
                Opening the gates makes you readable. Whether an assistant quotes you depends on what else
                it found, and on a question you cannot see in advance.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>An AI visibility score</h3>
              <p>
                Krillo counts named checks, each with the response behind it. A count you can open beats a
                score you have to trust.
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section className="r-band end">
        <div className="wrap r-end">
          <p>
            The rest of the list, with the fix for every item:{" "}
            <Link href="/website-audit-checklist">the {CATALOG.length}-point website audit checklist</Link>.
          </p>
          <div className="r-end-actions">
            <Link className="btn" href="/#audit">Run an audit</Link>
            <Link className="btn ghost" href="/checks">See every check</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
