import { Hero } from "@/components/landing/orange/Hero";
import { Checks, Closing, Faq, Monitoring, Proof, Steps } from "@/components/landing/orange/Sections";
import { Lead } from "@/components/landing/orange/Lead";
import sampleJson from "@/lib/engine/sample.json";
import type { AuditResult } from "@/lib/engine/types";

const sample = sampleJson as unknown as AuditResult;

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
      <Hero sample={sample} />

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

      <Proof host={sample.host} />

      <Monitoring />

      <Faq />

      <Lead />

      <Closing />
    </div>
  );
}
