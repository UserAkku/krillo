import type { Metadata } from "next";
import Link from "next/link";
import { CATALOG, ENGINE_VERSION } from "@/lib/engine/catalog";
import { MIN_MEASURED, PILLARS, PILLAR_NAME } from "@/lib/engine/pillar";
import { openGraphFor } from "@/lib/site";
import { CHECK_PAGE_BY_CHECK_ID } from "@/lib/content/check-pages";

export const metadata: Metadata = {
  title: "Every check Krillo runs",
  description: `All ${CATALOG.length} checks in a Krillo audit: what each one reads, what a result proves, and what it does not prove.`,
  alternates: { canonical: "/checks" },
  openGraph: openGraphFor(
    "Every check Krillo runs",
    `All ${CATALOG.length} checks in a Krillo audit: what each one reads, what a result proves, and what it does not prove.`,
    "/checks",
  ),
};

/**
 * The public check catalogue, rendered from schema/check-catalog.json: the same
 * file the engine runs from, so this page cannot list a check that does not run.
 */
export default function ChecksPage() {
  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          <p className="lbl">Check catalogue, engine {ENGINE_VERSION}</p>
          <h1 className="r-host">Every check, and what it does not prove</h1>
          <p className="r-summary">
            A Krillo audit runs these {CATALOG.length} checks. Each reads something specific, stores it, and points at the exact place
            in it. A pillar shows a count only when at least {MIN_MEASURED} of its checks were measured; otherwise it says
            &ldquo;not measured&rdquo; and why.
          </p>
          <nav className="r-jump" aria-label="Pillars">
            {PILLARS.map((p) => (
              <a key={p} href={`#${p}`}>{PILLAR_NAME[p]}</a>
            ))}
          </nav>
        </div>
      </section>
      {PILLARS.map((p, i) => {
        const checks = CATALOG.filter((c) => c.pillar === p);
        return (
          <section className={`r-band${i % 2 ? " alt" : ""}`} id={p} key={p}>
            <div className="wrap">
              <div className="r-section-head">
                <h2>{PILLAR_NAME[p]}</h2>
                <p>{checks.length} checks</p>
              </div>
              <ol className="r-cat">
                {checks.map((c) => (
                  <li key={c.id} id={c.id} className="r-cat-item">
                    <h3>{c.title}</h3>
                    <p className="r-cat-id">
                      {c.id} &middot; version {c.version} &middot; {c.deterministic ? "same input, same result" : "can vary between runs"}
                    </p>
                    <dl>
                      <div><dt>Reads</dt><dd>{c.reads}</dd></div>
                      <div><dt>Proves</dt><dd>{c.proves}</dd></div>
                      <div><dt>Does not prove</dt><dd>{c.doesNotProve}</dd></div>
                    </dl>
                    {CHECK_PAGE_BY_CHECK_ID[c.id] ? (
                      <p className="r-cat-id">
                        <a href={`/check/${CHECK_PAGE_BY_CHECK_ID[c.id]}`}>The full page on this check</a>
                      </p>
                    ) : null}
                  </li>
                ))}
              </ol>
            </div>
          </section>
        );
      })}
      <section className="r-band end">
        <div className="wrap r-end">
          <p>See it on a real site before you run your own.</p>
          <p>Want to know what a report looks like before you run one?{" "}<Link href="/website-audit-report-example">See a real report explained line by line</Link>.</p>
          <p>
            Want the same list as a working checklist, with the fix written next to each check?{" "}
            <Link href="/website-audit-checklist">Open the {CATALOG.length}-point checklist</Link>.
          </p>
          <p>
            Wondering how this compares to a desktop crawler?{" "}
            <Link href="/krillo-vs-screaming-frog">Krillo against Screaming Frog</Link>, including what Krillo does
            not do.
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
