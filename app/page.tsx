import { Hero } from "@/components/landing/orange/Hero";
import { Checks, Closing, Faq, Monitoring, Proof, Steps } from "@/components/landing/orange/Sections";
import { Lead } from "@/components/landing/orange/Lead";
import sampleJson from "@/lib/engine/sample.json";
import { CATALOG } from "@/lib/engine/catalog";
import type { EvidenceReport } from "@/lib/report/load";

// The published sample is a real scan written by scripts/make-sample.ts. Only
// what the hero card shows is sent to the browser.
const sample = sampleJson as unknown as EvidenceReport;
const heroSample = {
  host: sample.audit.host,
  createdAtLabel: new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(sample.audit.createdAt)),
  pillars: sample.pillars,
  top: sample.findings.slice(0, 3).map((f) => ({ id: f.id, title: f.title, why: f.why, effortMinutes: f.effortMinutes })),
};

/**
 * The page argues in this order, and each section answers the question the one
 * before it raises:
 *   hero      what is going wrong, and what the answer looks like
 *   checks    what exactly is being measured, so the reader recognises the leaks
 *   steps     how it works, and why this is not the free tool they already ran
 *   proof     the numbers come from a real site, unedited
 *   monitoring once it is fixed, who keeps watching
 *   faq       the objections that are left
 *   lead      the next step if they want it done for them
 *   closing   one action
 */
export default function HomePage() {
  return (
    <div className="krillo-orange">
      <Hero sample={heroSample} checkCount={CATALOG.length} />

      <section className="sec" id="checks">
        <div className="wrap">
          <div className="sec-head">
            <span className="lbl">What we actually measure</span>
            <h2>Four questions decide whether the site earns.</h2>
            <p className="sub">Every check either costs you money or it is not here.</p>
          </div>
          <Checks />
        </div>
      </section>

      <section className="sec" id="how">
        <div className="wrap">
          <div className="sec-head">
            <span className="lbl">How it works</span>
            <h2>Three steps, one report.</h2>
          </div>
          <Steps />
        </div>
      </section>

      <Proof host={sample.audit.host} />

      <Monitoring />

      <Faq />

      <Lead />

      <Closing />
    </div>
  );
}
