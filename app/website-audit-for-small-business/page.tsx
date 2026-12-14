import type { Metadata } from "next";
import Link from "next/link";
import { CATALOG } from "@/lib/engine/catalog";
import { openGraphFor } from "@/lib/site";

const TITLE = "Website audit for a small business";
const DESCRIPTION =
  "The checks that cost a small business enquiries: no way to get in touch, private files left readable, one title on every page, oversized images, email that fails SPF and DMARC. In the order to fix them.";

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  alternates: { canonical: "/website-audit-for-small-business" },
  openGraph: openGraphFor(TITLE, DESCRIPTION, "/website-audit-for-small-business"),
};

const FAILURES = [
  {
    title: "There is no way to ask a question from the page that sells",
    check: "trust.no-contact",
    label: "A visible way to get in touch",
    body: "A phone number, an address, an email or a form on the homepage and on the page that takes the order. When it is missing, the visitor who is almost ready has nowhere to go, and they do not come back to look for it.",
  },
  {
    title: "A file nobody meant to publish is readable",
    check: "trust.exposed-files",
    label: "Private files are not readable",
    body: "An environment file, a .git directory, a database dump, an editor backup. They sit at guessable URLs, they are how a small site gets taken over, and nothing on the page looks wrong while it is true.",
  },
  {
    title: "Every page carries the same title",
    check: "search.duplicate-titles",
    label: "Titles are unique",
    body: "The homepage title ends up on the contact page, the prices page and every service page. In a list of results they read as one page repeated, so the page that answers the question never gets the click.",
  },
  {
    title: "The words are not in the HTML",
    check: "ai.content-not-in-html",
    label: "The homepage text is in the HTML",
    body: "If the text arrives only after a script runs, a crawler and an AI fetcher get an empty body. That is the difference between being read and being invisible, and it is invisible from a browser.",
  },
  {
    title: "One photo is doing most of the damage",
    check: "speed.heavy-images",
    label: "No image is over 400 KB",
    body: "A photo straight off a phone camera is often bigger than everything else on the page combined. On a phone on mobile data that is seconds of blank screen, and the visitor blames the business, not the file.",
  },
  {
    title: "Email from your own domain fails the checks",
    check: "trust.email-auth",
    label: "Email authentication for your domain",
    body: "No SPF or DMARC record means quotes, invoices and replies land in spam, and anyone can send mail that looks like it came from you. The website looks fine while it happens.",
  },
];

const FIRST_HOUR = [
  {
    title: "Run the audit on the URL you actually advertise",
    body: "Not the one in the hosting panel. If your links, your business card and your Google listing say one address, audit that address. A site can be healthy at one hostname and broken at the other.",
  },
  {
    title: "Fix anything a visitor can lose money or data to",
    body: "Readable private files, and anything on the checkout or booking page that still loads over plain http. These come first even when the list is long, because they are the ones that become a phone call.",
  },
  {
    title: "Put a way to get in touch on the pages that sell",
    body: "One line with a phone number and an email, visible without scrolling, on the homepage and on the page where someone decides. It costs nothing and it is the finding most often missing.",
  },
  {
    title: "Shrink the biggest image, and give every page its own title",
    body: "Two changes, an afternoon, and both are visible the same day. Resize the photo to the size it is displayed at, then write a title for each page that says what the page is.",
  },
  {
    title: "Hand the rest over with the report link, not a list",
    body: "The report carries the response behind each finding, so whoever fixes it can reproduce it in a minute instead of asking you what you meant.",
  },
];

const QUESTIONS = [
  {
    q: "Which URL answered, and with what status code?",
    a: "A fix aimed at the wrong URL looks exactly like a fix that did not work. The report names the URL and the status it read, so this is a question with an answer.",
  },
  {
    q: "Can you send me the response, not a screenshot?",
    a: "A screenshot shows a page. A response shows the header, the status and the bytes, and it can be checked again after the deploy.",
  },
  {
    q: "What did you change, and when did it go live?",
    a: "Merged is not live. Ask for the date the change reached production, then run the audit again on the same URL and compare the two reports.",
  },
  {
    q: "What did you decide not to fix, and why?",
    a: "A list of what was skipped, with a reason, is more useful than a list of what was done. It is also the only way you find out that something was judged not worth it.",
  },
];

export default function SmallBusinessPage() {
  return (
    <div className="report r2">
      <section className="report-head">
        <div className="wrap">
          <p className="lbl">For small business</p>
          <h1 className="r-host">Website audit for a small business</h1>
          <p className="r-summary">
            A small business site rarely fails for an exotic reason. It fails because nobody can find the phone
            number, the text never reaches the crawler, one photo is four megabytes, or a backup file is sitting
            in public. This page is those failures, the check that catches each one, and the order to fix them
            in.
          </p>
          <div className="r-head-actions">
            <Link className="btn on-ink" href="/#audit">
              Audit your site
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
            <h2>Six things that cost a small site enquiries</h2>
            <p>
              Each one is a check the audit runs on your pages. Open the check to read what it measures, what a
              pass proves, and what it does not.
            </p>
          </div>
          <ul className="r-cat">
            {FAILURES.map((f) => (
              <li className="r-cat-item" key={f.check} id={f.check}>
                <h3>{f.title}</h3>
                <p>{f.body}</p>
                <dl>
                  <div>
                    <dt>The check</dt>
                    <dd>
                      <a href={`/checks#${f.check}`}>{f.label}</a>
                    </dd>
                  </div>
                </dl>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>The first hour, in this order</h2>
            <p>
              Everything here is either free or an afternoon of someone&rsquo;s time. Doing it in this order
              means the expensive work happens last, when you already know it matters.
            </p>
          </div>
          <ol className="r-cat">
            {FIRST_HOUR.map((s, i) => (
              <li className="r-cat-item" key={s.title}>
                <h3>
                  {i + 1}. {s.title}
                </h3>
                <p>{s.body}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <section className="r-band">
        <div className="wrap">
          <div className="r-section-head">
            <h2>What to ask whoever maintains your site</h2>
            <p>
              The report gives you something specific to ask for. These four questions get an answer instead of
              &ldquo;we will look into it&rdquo;.
            </p>
          </div>
          <ul className="r-cat">
            {QUESTIONS.map((q) => (
              <li className="r-cat-item" key={q.q}>
                <h3>{q.q}</h3>
                <p>{q.a}</p>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="r-band alt">
        <div className="wrap">
          <div className="r-section-head">
            <h2>What an audit will not do</h2>
            <p>
              Worth saying plainly, because the category is full of tools that imply more.
            </p>
          </div>
          <ul className="r-cat">
            <li className="r-cat-item">
              <h3>It will not tell you where you rank</h3>
              <p>
                An audit measures your pages. Position depends on what everyone else published and on links you
                do not control, and it changes without your site changing at all.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>It will not bring you traffic</h3>
              <p>
                It removes the reasons a page cannot be read, cannot be trusted or takes too long. That is a
                precondition for traffic, not traffic.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>It will not tell you whether anyone buys</h3>
              <p>
                Price, offer and the words on the page decide that. An audit can show you the missing phone
                number; it cannot tell you whether the offer is worth calling about.
              </p>
            </li>
            <li className="r-cat-item">
              <h3>It will not cover every page</h3>
              <p>
                Any audit reads a sample, starting at the homepage. A page nothing links to can hold a problem no
                crawl will find, which is an argument for better internal links, not for distrusting the crawl.
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section className="r-band end">
        <div className="wrap r-end">
          <p>
            The audit is free and needs no account: one scan a day signed out, ten a day signed in. All{" "}
            {CATALOG.length} checks run, and every finding carries the response it came from. If you would
            rather start with a list you can read, the{" "}
            <Link href="/website-audit-checklist">{CATALOG.length}-point website audit checklist</Link> has the
            fix written next to every item.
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
