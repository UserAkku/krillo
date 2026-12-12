import { Hero } from "@/components/landing/orange/Hero";
import { Checks, Closing, Faq, Monitoring, Steps } from "@/components/landing/orange/Sections";
import { Lead } from "@/components/landing/orange/Lead";
import sampleJson from "@/lib/engine/sample.json";
import type { AuditResult } from "@/lib/engine/types";

const sample = sampleJson as unknown as AuditResult;

export default function HomePage() {
  return (
    <div className="krillo-orange">
      <Hero sample={sample} />
      <section className="band" id="checks">
        <div className="wrap">
          <div className="lbl">How it works</div>
          <h2 className="h2" style={{ marginTop: 10 }}>
            Three steps, one report.
          </h2>
          <Steps />
          <div className="rule" />
          <div className="lbl">What we actually measure</div>
          <h2 className="h2" style={{ marginTop: 10 }}>
            Four questions decide whether the site earns.
          </h2>
          <p className="sub">Every check either costs you money or it is not here.</p>
          <Checks />
          <div className="sample-line">
            <p className="sub" style={{ margin: 0 }}>
              A real audit of {sample.host}, unedited.
            </p>
            <a className="btn" href="/sample">
              Read the sample report
            </a>
          </div>
        </div>
      </section>
      <Lead />
      <Monitoring />
      <Faq />
      <Closing />
    </div>
  );
}
