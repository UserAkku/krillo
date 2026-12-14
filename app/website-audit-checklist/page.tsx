import type { Metadata } from "next";
import Link from "next/link";
import { CATALOG, ENGINE_VERSION } from "@/lib/engine/catalog";
import { MIN_MEASURED, PILLARS, PILLAR_NAME } from "@/lib/engine/pillar";
import { FIXES } from "./fixes";
import { openGraphFor } from "@/lib/site";

export const metadata: Metadata = {
  title: `The ${CATALOG.length}-point website audit checklist`,
  description: `Every check Krillo runs, in one list, with the fix next to it: ${CATALOG.length} items across AI visibility, search, speed and trust.`,
  alternates: { canonical: "/website-audit-checklist" },
  openGraph: openGraphFor(
    `The ${CATALOG.length}-point website audit checklist`,
    `Every check Krillo runs, in one list, with the fix next to it: ${CATALOG.length} items across AI visibility, search, speed and trust.`,
    "/website-audit-checklist",
  ),
};

/**
 * The published checklist.
 *
 * It is built from /schema/check-catalog.json, the same file the engine runs
 * from, so the list cannot describe a check the product does not run. The fix
 * for each check lives in ./fixes.ts and is required: a check with no fix
 * throws here instead of disappearing from the page.
 */
function fixFor(id: string): string {
  const fix = FIXES[id];
  if (!fix) throw new Error(`No fix written for ${id}`);
  return fix;
}

const PILLAR_INTRO: Record<string, string> = {
  ai: "Whether an assistant can fetch the page at all, read it without running your JavaScript, and find something specific enough to quote.",
  search: "What a search engine reads before anything else: titles, descriptions, canonicals, headings, robots, sitemap and the links between your pages.",
  speed: "What the page costs the person waiting for it: when the main content appears, how much it weighs, and what blocks the first paint.",
  trust: "What a browser and a cautious visitor can check for themselves: response headers, https, cookies, files that should not be public, a way to reach you.",
};

export default function ChecklistPage() {
  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          <p className="lbl">Checklist, engine {ENGINE_VERSION}</p>
          <h1 className="r-host">The {CATALOG.length}-point website audit checklist</h1>
          <p className="r-summary">
            Every item below is a check Krillo actually runs, with the fix written next to it. Work top to
            bottom, or run the audit first and start with what it marked failed.
          </p>
          <nav className="r-jump" aria-label="Pillars">
            {PILLARS.map((p) => (
              <a key={p} href={`#${p}`}>{PILLAR_NAME[p]}</a>
            ))}
          </nav>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>How to work through it</h2>
            <p>
              A checklist is a list of things to look at, not a score. Run the audit on the URL, fix the
              failures that carry evidence, then run it again and compare the two responses.
            </p>
          </div>
          <ol className="r-cat">
            <li className="r-cat-item">
              <h3>1. Run the audit first</h3>
              <p>
                The audit tells you which of these {CATALOG.length} checks already pass on your site, which
                fail, and which could not be measured. Guessing at that wastes an afternoon.
              </p>
              <p><Link href="/#audit">Run an audit on your URL</Link></p>
            </li>
            <li className="r-cat-item">
              <h3>2. Fix what has evidence</h3>
              <p>
                Every finding opens the response it came from: the header, the tag, the byte count. Start
                with the failures where you can see the cause, not with the ones that only sound bad.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>3. Re-run, then compare</h3>
              <p>
                Re-check the same URL after you publish. A check that still fails is a fix that did not
                reach production, which is the most common way a fix quietly does nothing.
              </p>
              <p><Link href="/sample">See what a finished report looks like</Link></p>
            </li>
          </ol>
          <p>
            A pillar reports a count only when at least {MIN_MEASURED} of its checks were measured. Below
            that it says &ldquo;not measured&rdquo; and names the reason, rather than showing a zero it
            cannot back up.
          </p>
        </div>
      </section>

      {PILLARS.map((p, i) => {
        const checks = CATALOG.filter((c) => c.pillar === p);
        return (
          <section className={`r-band${i % 2 ? " alt" : ""}`} id={p} key={p}>
            <div className="wrap">
              <div className="r-section-head">
                <h2>{PILLAR_NAME[p]}</h2>
                <p>{checks.length} checks. {PILLAR_INTRO[p]}</p>
              </div>
              <ol className="r-cat">
                {checks.map((c, n) => (
                  <li key={c.id} id={c.id} className="r-cat-item">
                    <h3>
                      {n + 1}. {c.title}
                    </h3>
                    <p className="r-cat-id">
                      {c.id} &middot; <Link href={`/checks#${c.id}`}>what a pass proves</Link>
                    </p>
                    <dl>
                      <div>
                        <dt>Fix</dt>
                        <dd>{fixFor(c.id)}</dd>
                      </div>
                    </dl>
                  </li>
                ))}
              </ol>
            </div>
          </section>
        );
      })}

      <section className="r-band end">
        <div className="wrap r-end">
          <p>
            New to this? <Link href="/how-to-audit-a-website">How to audit a website</Link> walks the same
            ground in five passes. The same list without the fixes is on{" "}
            <Link href="/checks">the catalogue page</Link>. If you are auditing on behalf of a client,{" "}
            <Link href="/website-audit-for-freelancers-and-agencies">the freelancer page</Link> is about the
            handover; if it is your own site,{" "}
            <Link href="/website-audit-for-small-business">the small business page</Link> is the short version.
            Or run it on a site and read the evidence yourself.
          </p>
          <div className="r-end-actions">
            <Link className="btn" href="/#audit">Run an audit</Link>
            <Link className="btn ghost" href="/sample">Read the sample report</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
