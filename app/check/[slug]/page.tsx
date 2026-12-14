import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CATALOG_BY_ID } from "@/lib/engine/catalog";
import { openGraphFor } from "@/lib/site";
import { CHECK_PAGES, checkPageFor } from "@/lib/content/check-pages";

type Props = { params: { slug: string } };

export function generateStaticParams() {
  return CHECK_PAGES.map((page) => ({ slug: page.slug }));
}

export function generateMetadata({ params }: Props): Metadata {
  const page = checkPageFor(params.slug);
  if (!page) return {};
  return {
    title: page.title,
    description: page.description,
    alternates: { canonical: `/check/${page.slug}` },
    openGraph: openGraphFor(page.title, page.description, `/check/${page.slug}`),
  };
}

export default function CheckPageRoute({ params }: Props) {
  const page = checkPageFor(params.slug);
  if (!page) notFound();

  // Only checks that are still in the catalogue. A page that describes a check
  // the engine stopped running would be a lie, so it drops the entry instead.
  const checks = page.checkIds.map((id) => CATALOG_BY_ID.get(id)).filter((c): c is NonNullable<typeof c> => Boolean(c));

  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          <p className="lbl">{page.kicker}</p>
          <h1 className="r-host">{page.h1}</h1>
          <p className="r-summary">{page.summary}</p>
          <div className="r-head-actions">
            <Link className="btn on-ink" href="/#audit">
              Check your site
            </Link>
            <Link className="btn ghost on-dark" href="/website-audit-checklist">
              The full checklist
            </Link>
          </div>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>What this means in practice</h2>
          </div>
          {page.intro.map((p) => (
            <p key={p.slice(0, 40)}>{p}</p>
          ))}
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>What the check reads, and what it proves</h2>
            <p>
              Straight from the catalogue the engine runs. If a line here and a line in a report ever disagree,
              the report is the one that came from a real response.
            </p>
          </div>
          <ul className="r-cat">
            {checks.map((check) => (
              <li className="r-cat-item" key={check.id} id={check.id}>
                <h3>{check.title}</h3>
                <dl>
                  <div>
                    <dt>What it reads</dt>
                    <dd>{check.reads}</dd>
                  </div>
                  <div>
                    <dt>What a pass proves</dt>
                    <dd>{check.proves}</dd>
                  </div>
                  <div>
                    <dt>What it does not prove</dt>
                    <dd>{check.doesNotProve}</dd>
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
            <h2>The fix</h2>
            <p>{page.fixIntro}</p>
          </div>
          <ol className="r-cat">
            {page.fixes.map((fix, i) => (
              <li className="r-cat-item" key={fix.title}>
                <h3>
                  {i + 1}. {fix.title}
                </h3>
                <p>{fix.body}</p>
                {fix.code ? (
                  <div className="r-code">
                    <div className="r-code-head">
                      <span>{fix.codeLabel ?? "example"}</span>
                    </div>
                    <pre className="r-pre r-code-body">{fix.code}</pre>
                  </div>
                ) : null}
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>Check it yourself</h2>
            <p>{page.diyIntro}</p>
          </div>
          <ul className="r-cat">
            <li className="r-cat-item">
              <h3>By hand, in a few minutes</h3>
              <ol className="r-f-steps">
                {page.diy.map((step) => (
                  <li key={step.slice(0, 40)}>{step}</li>
                ))}
              </ol>
              {page.diyCode ? (
                <div className="r-code">
                  <div className="r-code-head">
                    <span>{page.diyCodeLabel ?? "terminal"}</span>
                  </div>
                  <pre className="r-pre r-code-body">{page.diyCode}</pre>
                </div>
              ) : null}
            </li>
            <li className="r-cat-item">
              <h3>Or let the audit do it</h3>
              <p>
                The same check runs on every audit, with the response it came from stored next to the finding, so
                you can compare the before and the after instead of remembering what you changed. It is free and
                needs no account: one scan a day signed out, ten a day signed in.
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>What this does not prove</h2>
            <p>
              The limits of the measurement, not the limits of the advice. Worth reading before you tell anyone
              the site is fixed.
            </p>
          </div>
          <ul className="r-cat">
            {page.caveats.map((caveat) => (
              <li className="r-cat-item" key={caveat.slice(0, 40)}>
                <p>{caveat}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="r-band end">
        <div className="wrap r-end">
          <p>
            {page.related.map((link, i) => (
              <span key={link.href}>
                {i > 0 && " · "}
                <a href={link.href}>{link.label}</a>
              </span>
            ))}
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
